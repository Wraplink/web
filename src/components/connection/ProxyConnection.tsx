import {useEffect, useRef, useState} from "react";
import {useTranslations} from "next-intl";

import {Button} from "@/components/ui/button";
import {apiClient} from "@/lib/api/client";
import {useSessionResource} from "./useSessionResource";

type Node = {id: string; host: string; publicIpv4?: string; socksPort: number; socks5Port?: number; socks5Ready?: boolean; socks5UdpReady?: boolean; httpsPort: number; httpPort?: number; httpReady?: boolean; region: string; online: boolean};
type Credential = {username: string; password: string};
type Access = {
    status: string;
    planCode: string;
    unlimitedBandwidth?: boolean;
    remainingBytes: number;
    usedBytes?: number;
    connection?: {proxy?: {host: string; port: number; protocol: string}};
};

const credentialsPath = "/api/v1/me/proxy/credentials";
async function getAccess(signal: AbortSignal) {
    return (await apiClient.get<Access>("/api/v1/me/network/access", {signal})).data;
}

async function getNodes(signal: AbortSignal) {
    const {data} = await apiClient.get<Node[]>("/api/v1/me/proxy/nodes", {signal});
    return Array.isArray(data) ? data : [];
}

export default function ProxyConnection({locale, selectedMode}: {locale: string; selectedMode: boolean}) {
    const t = useTranslations("ConnectionPage.proxy");
    const {data, error, refresh} = useSessionResource(getAccess, selectedMode ? 5_000 : 15_000);
    const nodes = useSessionResource(getNodes, 15_000);
    const [credential, setCredential] = useState<Credential>();
    const [busy, setBusy] = useState(false);
    const [feedback, setFeedback] = useState<"saved" | "revoked" | "failed" | "copied">();
    const [endpointCopy, setEndpointCopy] = useState<"copied" | "failed">();
    const [selectedNode, setSelectedNode] = useState("");
    const [selectedSocksNode, setSelectedSocksNode] = useState("");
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

    async function copyEndpoint(value: string) {
        try {
            await navigator.clipboard.writeText(value);
            setEndpointCopy("copied");
        } catch {
            setEndpointCopy("failed");
        }
    }

    const ps5Nodes = nodes.data?.filter((node): node is Node & {publicIpv4: string; httpPort: number} => Boolean(node.httpReady && node.httpPort && node.publicIpv4)) ?? [];
    const ps5Node = ps5Nodes.find((node) => node.id === selectedNode) ?? ps5Nodes[0];
    const socksNodes = nodes.data?.filter((node): node is Node & {publicIpv4: string; socks5Port: number} => Boolean(node.online && node.socks5Ready && node.socks5Port && node.publicIpv4)) ?? [];
    const socksNode = socksNodes.find((node) => node.id === selectedSocksNode) ?? socksNodes[0];
    const server = data?.connection?.proxy;
    const active = data?.status === "active";
    const bandwidth = new Intl.NumberFormat(locale, {style: "unit", unit: "megabyte", maximumFractionDigits: 2});
    return (
        <details id="proxy" open={selectedMode || undefined} className="scroll-mt-24 rounded-xl border border-slate-600 bg-slate-950 text-slate-100 p-4">
            <summary className="cursor-pointer font-semibold">{t("title")}</summary>

            <div className="mt-3 space-y-3 text-sm">
                {error ? <p role="alert">{t("failed")} <Button variant="outline" className="border-slate-600 bg-slate-900 text-slate-100 hover:bg-slate-800 hover:text-white" size="sm" onClick={refresh}>{t("retry")}</Button></p> :
                    !data ? <p role="status">{t("loading")}</p> :
                    !active ? <p>{t("inactive")}</p> :
                    <p><bdi>{data.planCode}</bdi> · {data.unlimitedBandwidth ? t("unlimited") : t("remaining", {amount: bandwidth.format(data.remainingBytes / 1_000_000)})}
                        {typeof data.usedBytes === "number" && <> · {t("used", {amount: bandwidth.format(data.usedBytes / 1_000_000)})}</>}</p>}
                {ps5Node && (
                    <section className="space-y-2 rounded-lg border border-slate-600 p-3">
                        <h3 className="font-semibold">{t("ps5Title")}</h3>
                        <label className="block">
                            {t("server")}
                            <select className="ms-2 rounded-md border border-slate-600 bg-slate-900 text-slate-100 p-1 [color-scheme:dark]" value={ps5Node.id}
                                onChange={(event) => {setSelectedNode(event.target.value); setEndpointCopy(undefined);}}>
                                {ps5Nodes.map((node) => <option value={node.id} key={node.id}>{node.publicIpv4} · {node.region}</option>)}
                            </select>
                        </label>
                        <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1">
                            <dt>{t("ps5ProxyServer")}</dt><dd>{t("ps5Use")}</dd>
                            <dt className="self-center">{t("ps5Address")}</dt>
                            <dd className="flex flex-wrap items-center gap-2">
                                <bdi className="font-mono text-lg font-semibold">{ps5Node.publicIpv4}</bdi>
                                <Button type="button" size="sm" variant="outline" className="border-slate-600 bg-slate-900 text-slate-100 hover:bg-slate-800 hover:text-white" aria-label={t("copyServerIp")}
                                    onClick={() => void copyEndpoint(ps5Node.publicIpv4)}>{t("copy")}</Button>
                            </dd>
                            <dt className="self-center">{t("ps5Port")}</dt>
                            <dd className="flex flex-wrap items-center gap-2">
                                <bdi className="font-mono">{ps5Node.httpPort}</bdi>
                                <Button type="button" size="sm" variant="outline" className="border-slate-600 bg-slate-900 text-slate-100 hover:bg-slate-800 hover:text-white" aria-label={t("copyPort")}
                                    onClick={() => void copyEndpoint(String(ps5Node.httpPort))}>{t("copy")}</Button>
                            </dd>
                        </dl>
                        {endpointCopy && <p role="status">{t(endpointCopy)}</p>}
                        <p>{t("ps5Instructions")}</p>
                        <p className="text-slate-400">{t("ps5Limitations")}</p>
                    </section>
                )}
                {socksNode && (
                    <section className="space-y-2 rounded-lg border border-slate-600 p-3">
                        <h3 className="font-semibold">{t("plainSocks5")}</h3>
                        <label className="block">
                            {t("socks5Endpoint")}
                            <select className="ms-2 max-w-full rounded-md border border-slate-600 bg-slate-900 p-1 text-slate-100 [color-scheme:dark]"
                                value={socksNode.id} onChange={(event) => setSelectedSocksNode(event.target.value)}>
                                {socksNodes.map((node) => <option value={node.id} key={node.id}>{node.publicIpv4} · {node.region}</option>)}
                            </select>
                        </label>
                        <p><bdi className="break-all font-mono">{socksNode.publicIpv4}:{socksNode.socks5Port}</bdi></p>
                        <p className="text-slate-400">{t(socksNode.socks5UdpReady ? "socks5UdpInstructions" : "socks5Instructions")}</p>
                    </section>
                )}
                {selectedMode && nodes.error && <p role="alert">{t("failed")}</p>}
                {selectedMode && nodes.data && !ps5Node && nodes.data.length > 0 && <p role="status" className="text-amber-300">{t(nodes.data.some(node => node.online) ? "httpNotReady" : "nodesOffline")}</p>}
                {nodes.data && nodes.data.length > 0 ? <>
                    <p>{t("instructions", {protocol: "SOCKS5 / HTTPS CONNECT"})}</p>
                    <ul className="space-y-2">
                        {nodes.data.map((node) => <li key={node.id} className="rounded-lg border border-slate-600 p-2">
                            <p><bdi>{node.id}</bdi> {node.region && <bdi>· {node.region}</bdi>} · {t(node.online ? "online" : "offline")}</p>
                            <p>TLS SOCKS5 <bdi className="break-all font-mono">{node.host}:{node.socksPort}</bdi></p>
                            {node.httpPort && node.publicIpv4 ? <p>HTTP <bdi className="break-all font-mono">{node.publicIpv4}:{node.httpPort}</bdi> · {t(node.httpReady ? "httpReady" : "httpNotReady")}</p> : null}
                            <p>HTTPS CONNECT <bdi className="break-all font-mono">{node.host}:{node.httpsPort}</bdi></p>
                        </li>)}
                    </ul>
                </> : server ? <>
                    <p>{t("server")} <bdi className="break-all font-mono">{server.host}:{server.port}</bdi></p>
                    <p>{t("instructions", {protocol: server.protocol})}</p>
                </> : data && !error && <p>{t("unavailable")}</p>}
                <details>
                <summary className="cursor-pointer font-semibold">{t("advanced")}</summary>
                {(server || Boolean(nodes.data?.length)) && (
                    <div className="flex flex-wrap gap-2">
                        <Button type="button" size="sm" disabled={busy || !active} onClick={() => void changeCredential(false)}>{t("rotate")}</Button>
                        <Button type="button" size="sm" variant="outline" className="border-slate-600 bg-slate-900 text-slate-100 hover:bg-slate-800 hover:text-white" disabled={busy} onClick={() => void changeCredential(true)}>{t("revoke")}</Button>
                    </div>
                )}
                {credential && (
                    <dl className="space-y-2 break-all">
                        <dt>{t("username")}</dt>
                        <dd className="flex flex-wrap items-center gap-2">
                            <bdi className="font-mono">{credential.username}</bdi>
                            <Button size="sm" variant="outline" className="border-slate-600 bg-slate-900 text-slate-100 hover:bg-slate-800 hover:text-white" onClick={() => void copy(credential.username)}>{t("copy")}</Button>
                        </dd>
                        <dt>{t("password")}</dt>
                        <dd className="flex flex-wrap items-center gap-2">
                            <bdi className="font-mono">{visible ? credential.password : "••••••••"}</bdi>
                            <Button size="sm" variant="outline" className="border-slate-600 bg-slate-900 text-slate-100 hover:bg-slate-800 hover:text-white" onClick={() => setVisible(!visible)}>{t(visible ? "hide" : "show")}</Button>
                            <Button size="sm" variant="outline" className="border-slate-600 bg-slate-900 text-slate-100 hover:bg-slate-800 hover:text-white" onClick={() => void copy(credential.password)}>{t("copy")}</Button>
                        </dd>
                    </dl>
                )}
                {(busy || feedback) && <p role="status">{t(busy ? "loading" : feedback!)}</p>}
                </details>
            </div>
        </details>
    );
}
