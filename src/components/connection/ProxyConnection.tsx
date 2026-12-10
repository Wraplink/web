import {useEffect, useRef, useState} from "react";
import {useTranslations} from "next-intl";

import {Button} from "@/components/ui/button";
import {apiClient} from "@/lib/api/client";
import {useSessionResource} from "./useSessionResource";

type Node = {id: string; host: string; socksPort: number; httpsPort: number; region: string; online: boolean};
type Credential = {username: string; password: string};
type Access = {
    status: string;
    planCode: string;
    unlimitedBandwidth?: boolean;
    remainingBytes: number;
    connection?: {proxy?: {host: string; port: number; protocol: string}};
};

const credentialsPath = "/api/v1/me/proxy/credentials";
async function getAccess(signal: AbortSignal) {
    return (await apiClient.get<Access>("/api/v1/me/network/access", {signal})).data;
}

async function getNodes(signal: AbortSignal) {
    return (await apiClient.get<Node[]>("/api/v1/me/proxy/nodes", {signal})).data;
}

export default function ProxyConnection({locale}: {locale: string}) {
    const t = useTranslations("ConnectionPage.proxy");
    const {data, error, refresh} = useSessionResource(getAccess, 15_000);
    const nodes = useSessionResource(getNodes, 15_000);
    const [credential, setCredential] = useState<Credential>();
    const [busy, setBusy] = useState(false);
    const [feedback, setFeedback] = useState<"saved" | "revoked" | "failed" | "copied">();
    const [visible, setVisible] = useState(false);
    const request = useRef<AbortController | null>(null);
    useEffect(() => () => request.current?.abort(), []);

    async function changeCredential(revoke: boolean) {
        if (request.current) return;
        const controller = new AbortController();
        request.current = controller;
        setBusy(true);
        setFeedback(undefined);
        try {
            if (revoke) {
                await apiClient.delete(credentialsPath, {signal: controller.signal});
                setCredential(undefined);
            } else {
                const response = await apiClient.post<Credential>(credentialsPath, null, {signal: controller.signal});
                setCredential(response.data);
            }
            setVisible(false);
            setFeedback(revoke ? "revoked" : "saved");
        } catch {
            if (!controller.signal.aborted) setFeedback("failed");
        } finally {
            request.current = null;
            if (!controller.signal.aborted) setBusy(false);
        }
    }

    async function copy(value: string) {
        try {
            await navigator.clipboard.writeText(value);
            setFeedback("copied");
        } catch {
            setFeedback("failed");
        }
    }

    const server = data?.connection?.proxy;
    const active = data?.status === "active";
    const bandwidth = new Intl.NumberFormat(locale, {style: "unit", unit: "megabyte", maximumFractionDigits: 2});
    return (
        <details id="proxy" className="scroll-mt-24 rounded-xl border border-border bg-card p-4">
            <summary className="cursor-pointer font-semibold">{t("title")}</summary>
            <p className="mt-2 text-sm text-muted-foreground">{t("description")}</p>
            <div className="mt-3 space-y-3 text-sm">
                {error ? <p role="alert">{t("failed")} <Button variant="outline" size="sm" onClick={refresh}>{t("retry")}</Button></p> :
                    !data ? <p role="status">{t("loading")}</p> :
                    !active ? <p>{t("inactive")}</p> :
                    <p><bdi>{data.planCode}</bdi> · {data.unlimitedBandwidth ? t("unlimited") : t("remaining", {amount: bandwidth.format(data.remainingBytes / 1_000_000)})}</p>}
                {nodes.data && nodes.data.length > 0 ? <>
                    <p>{t("instructions", {protocol: "SOCKS5 / HTTPS CONNECT"})}</p>
                    <ul className="space-y-2">
                        {nodes.data.map((node) => <li key={node.id} className="rounded-lg border border-border p-2">
                            <p><bdi>{node.id}</bdi> {node.region && <bdi>· {node.region}</bdi>} · {t(node.online ? "online" : "offline")}</p>
                            <p>SOCKS5 <bdi className="break-all font-mono">{node.host}:{node.socksPort}</bdi></p>
                            <p>HTTPS CONNECT <bdi className="break-all font-mono">{node.host}:{node.httpsPort}</bdi></p>
                        </li>)}
                    </ul>
                </> : server ? <>
                    <p>{t("server")} <bdi className="break-all font-mono">{server.host}:{server.port}</bdi></p>
                    <p>{t("instructions", {protocol: server.protocol})}</p>
                </> : data && !error && <p>{t("unavailable")}</p>}
                {(server || Boolean(nodes.data?.length)) && (
                    <div className="flex flex-wrap gap-2">
                        <Button type="button" size="sm" disabled={busy || !active} onClick={() => void changeCredential(false)}>{t("rotate")}</Button>
                        <Button type="button" size="sm" variant="outline" disabled={busy} onClick={() => void changeCredential(true)}>{t("revoke")}</Button>
                    </div>
                )}
                {credential && (
                    <dl className="space-y-2 break-all">
                        <dt>{t("username")}</dt>
                        <dd className="flex flex-wrap items-center gap-2">
                            <bdi className="font-mono">{credential.username}</bdi>
                            <Button size="sm" variant="outline" onClick={() => void copy(credential.username)}>{t("copy")}</Button>
                        </dd>
                        <dt>{t("password")}</dt>
                        <dd className="flex flex-wrap items-center gap-2">
                            <bdi className="font-mono">{visible ? credential.password : "••••••••"}</bdi>
                            <Button size="sm" variant="outline" onClick={() => setVisible(!visible)}>{t(visible ? "hide" : "show")}</Button>
                            <Button size="sm" variant="outline" onClick={() => void copy(credential.password)}>{t("copy")}</Button>
                        </dd>
                    </dl>
                )}
                {(busy || feedback) && <p role="status">{t(busy ? "loading" : feedback!)}</p>}
            </div>
        </details>
    );
}
