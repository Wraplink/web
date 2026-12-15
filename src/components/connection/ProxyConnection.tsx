import {useEffect, useRef, useState} from "react";
import {useTranslations} from "next-intl";

import {formatBytes} from "@/lib/bandwidth";
import {Button} from "@/components/ui/button";
import {apiClient} from "@/lib/api/client";
import type {ConnectionStatus} from "@/lib/api/connection";
import {useSessionResource} from "./useSessionResource";

import {BookOpen, Copy, Settings2, X} from "lucide-react";
import {Dialog, DialogClose, DialogContent, DialogTitle, DialogTrigger} from "@/components/ui/dialog";
import {v2rayConfig} from "./v2ray";
import {endpoint, protocols, regionName, type Protocol, type ProxyNode} from "./proxy-endpoints";

type Credential = {username: string; password: string};

const credentialsPath = "/api/v1/me/proxy/credentials";
async function getNodes(signal: AbortSignal) {
    const {data} = await apiClient.get<ProxyNode[]>("/api/v1/me/proxy/nodes", {signal});
    return Array.isArray(data) ? data : [];
}

export default function ProxyConnection({locale, data, refresh}: {locale: string; data: ConnectionStatus["access"]; refresh: () => void}) {
    const t = useTranslations("ConnectionPage.proxy");
    const error = !data;
    const nodes = useSessionResource(getNodes, 15_000);
    const [credential, setCredential] = useState<Credential>();
    const [custom, setCustom] = useState(false);
    const [busy, setBusy] = useState(false);
    const [feedback, setFeedback] = useState<"saved" | "revoked" | "failed" | "copied" | "invalidCustom" | "nameTaken" | "savedRetry">();
    const [endpointCopy, setEndpointCopy] = useState<"copied" | "failed">();
    const [protocol, setProtocol] = useState<Protocol>(() => {
        try {
            const saved = localStorage.getItem("wraplink.proxy.protocol");
            return protocols.find(value => value === saved) ?? "http";
        } catch { return "http"; }
    });
    const [preferred, setPreferred] = useState(() => {
        try { return localStorage.getItem("wraplink.proxy.node") ?? ""; }
        catch { return ""; }
    });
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

    async function saveAndCopy(pair: Credential, profile: string) {
        if (request.current) return;
        if (!/^[a-zA-Z0-9._-]{3,32}$/.test(pair.username) || /^[a-fA-F0-9]{32}$/.test(pair.username) ||
            !pair.password.trim() || Array.from(pair.password).length < 12 ||
            new TextEncoder().encode(pair.password).length > 72) {
            setFeedback("invalidCustom");
            return;
        }
        const controller = new AbortController();
        request.current = controller;
        setBusy(true);
        setFeedback(undefined);
        try {
            const response = await apiClient.put<{username: string}>(credentialsPath, pair, {signal: controller.signal});
            if (response.data.username !== pair.username) throw new Error("Unconfirmed proxy credential");
            if (controller.signal.aborted) return;
            setCredential(pair);
            setCustom(false);
            setVisible(false);
            try {
                await navigator.clipboard.writeText(profile);
                setFeedback("copied");
            } catch {
                // Some browsers require a fresh click after the network request.
                setFeedback("savedRetry");
            }
        } catch (error) {
            if (!controller.signal.aborted) {
                const status = (error as {response?: {status?: number}})?.response?.status;
                setFeedback(status === 409 ? "nameTaken" : status === 400 ? "invalidCustom" : "failed");
            }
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

    useEffect(() => {
        if (!endpointCopy) return;
        const timer = setTimeout(() => setEndpointCopy(undefined), 2500);
        return () => clearTimeout(timer);
    }, [endpointCopy]);

    async function copyEndpoint(value: string) {
        try {
            await navigator.clipboard.writeText(value);
            setEndpointCopy("copied");
        } catch {
            setEndpointCopy("failed");
        }
    }

    const server = data?.connection?.proxy;
    const active = data?.status === "active";
    const names = new Intl.DisplayNames(locale, {type: "region", fallback: "none"});
    const options = (nodes.error ? [] : nodes.data ?? []).map(node => ({
        node, value: endpoint(node, protocol), name: regionName(node.region || "", names) || node.id,
    }));
    const current = options.find(item => item.node.id === preferred && item.value) ?? options.find(item => item.value);
    const field = "mt-1 flex min-h-11 w-full min-w-0 items-center justify-between gap-1 rounded-lg bg-muted px-2 text-sm text-foreground";
    const action = "flex min-h-11 items-center justify-center gap-2 rounded-lg px-2 font-medium hover:bg-muted";
    const popup = "wraplink-user-dialog font-[system-ui] rtl:font-[family-name:var(--font-persian)] max-h-[85dvh] overflow-y-auto motion-reduce:animate-none sm:max-w-md";
    const closeLabel = useTranslations("ConnectionPage.ipDialog")("close");
    const dir = locale === "fa" ? "rtl" : "ltr";

    const closeButton = (
        <DialogClose aria-label={closeLabel} className="absolute end-1 top-1 grid size-11 place-items-center rounded-lg hover:bg-muted">
            <X className="size-5"/>
        </DialogClose>
    );

    function select(next: Protocol, id: string) {
        setProtocol(next);
        setPreferred(id);
        setEndpointCopy(undefined);
        try {
            localStorage.setItem("wraplink.proxy.protocol", next);
            localStorage.setItem("wraplink.proxy.node", id);
        } catch { /* Preferences still work in memory when storage is disabled. */ }
    }

    const selected = current?.value;
    const profileName = `WrapLink · ${current?.name} · ${t(protocol)}`;
    const secure = protocol === "tls" || protocol === "https";
    const panel = (
        <div className="space-y-3 text-sm">
            <div className="grid grid-cols-2 gap-3">
                <label className="min-w-0 text-muted-foreground">{t("location")}
                    <select className={field} value={current?.node.id ?? ""} disabled={!options.length}
                        onChange={event => select(protocol, event.target.value)}>
                        {!current && <option value="" disabled>—</option>}
                        {options.map(({node, value, name}) => (
                            <option key={node.id} value={node.id} disabled={!value}>
                                {name}{options.some(other => other.name === name && other.node.id !== node.id) ? " · " + node.id : ""} · {t(!node.online ? "offline" : value ? "online" : "notReady")}
                            </option>
                        ))}
                    </select>
                </label>
                <label className="min-w-0 text-muted-foreground">{t("protocol")}
                    <select className={field} value={protocol} onChange={event => select(event.target.value as Protocol, preferred)}>
                        {protocols.map(key => <option key={key} value={key}>{t(key)}</option>)}
                    </select>
                </label>
            </div>
            {nodes.error ? <p role="alert">{t("failed")} <Button variant="outline" onClick={nodes.refresh}>{t("retry")}</Button></p> :
                !nodes.data ? <p role="status">{t("loading")}</p> :
                !selected ? <p role="status">{t("none")}</p> :
                <dl className="grid grid-cols-[minmax(0,1fr)_6.5rem] gap-3">
                    {(["address", "port"] as const).map(key => {
                        const value = selected[key];
                        return <div key={key}>
                            <dt className="text-muted-foreground">{t(key === "address" ? "ps5Address" : "ps5Port")}</dt>
                            <dd>
                                <button type="button" className={field + " hover:bg-secondary"} aria-label={t(key === "address" ? "copyServerIp" : "copyPort")} onClick={() => void copyEndpoint(value)}>
                                    <bdi dir="ltr" className="break-all font-mono">{value}</bdi>
                                    <Copy className="size-4 shrink-0" aria-hidden/>
                                </button>
                            </dd>
                        </div>;
                    })}
                </dl>}
            {endpointCopy && <p role="status">{t(endpointCopy)}</p>}
            <p className="text-muted-foreground">{t(`${protocol}Hint`)}</p>
            <div className="flex flex-wrap items-center justify-between gap-x-1">
                <Dialog onOpenChange={() => {setFeedback(undefined); setCustom(false);}}>
                    <DialogTrigger className={action + " bg-secondary text-secondary-foreground disabled:opacity-50 max-sm:w-full"} disabled={!selected || busy}>
                        <Copy className="size-4"/>{t("copyConfig")}
                    </DialogTrigger>
                    <DialogContent dir={dir} showCloseButton={false} className={popup}>
                        {closeButton}
                        <DialogTitle className="pe-9">{t("copyConfig")} · {t(protocol)}</DialogTitle>
                        {selected ? <>
                            <bdi dir="ltr" className="break-all font-mono">{selected.address}:{selected.port}</bdi>
                            <Button type="button" disabled={busy} onClick={() => void copy(v2rayConfig(protocol, selected, profileName))}>
                                {t("copyIp")}
                            </Button>
                            <p>{t("ipGuide")}</p>
                            {!secure && <p className="font-medium">{t("plainWarning")}</p>}
                            <form key={custom ? "custom" : credential ? "saved" : "manual"} className="grid gap-3" autoComplete="off"
                                onSubmit={event => {
                                    event.preventDefault();
                                    if (busy) return;
                                    const values = new FormData(event.currentTarget);
                                    const pair = !custom && credential ? credential : {
                                        username: String(values.get("username")),
                                        password: String(values.get("password")),
                                    };
                                    const profile = v2rayConfig(protocol, selected, profileName, pair);
                                    if (custom) void saveAndCopy(pair, profile);
                                    else void copy(profile);
                                }}>
                                <label className="flex items-center gap-2">
                                    <input type="checkbox" checked={custom} disabled={busy || !active}
                                        onChange={event => {setCustom(event.target.checked); setFeedback(undefined);}}/>
                                    {t("setCustom")}
                                </label>
                                {!custom && credential && <p>{t("username")} · <bdi>{credential.username}</bdi></p>}
                                {(custom || !credential) && <>
                                    <p>{t(custom ? "customGuide" : "existingGuide")}</p>
                                    <label>{t("username")}<input className={field} dir="ltr" name="username" required pattern=".*\S.*" autoCapitalize="none" spellCheck={false}/></label>
                                    <label>{t("password")}<input className={field} dir="ltr" name="password" type="password" required/></label>
                                </>}
                                <p className="text-muted-foreground">{t("secretWarning")}</p>
                                <Button type="submit" className="min-h-11 whitespace-normal" disabled={busy || (custom && !active)}>{t(custom ? "saveAndCopy" : "copyAuthenticated")}</Button>
                            </form>
                            {!custom && !credential && <>
                                <p className="text-muted-foreground">{t("rotateWarning")}</p>
                                <Button type="button" variant="outline" className="min-h-11 whitespace-normal" disabled={busy || !active} onClick={() => void changeCredential(false)}>{t("rotate")}</Button>
                            </>}
                            {(busy || feedback) && <p role="status">{t(busy ? "loading" : feedback!)}</p>}
                        </> : <p role="alert">{t("none")}</p>}
                    </DialogContent>
                </Dialog>
                <Dialog>
                    <DialogTrigger className={action}><BookOpen className="size-4"/>{t("guide")}</DialogTrigger>
                    <DialogContent dir={dir} showCloseButton={false} className={popup}>
                        {closeButton}
                        <DialogTitle className="pe-9">{t("guide")} · {t(protocol)}</DialogTitle>
                        <p>{t("authorize")}</p>
                        <p>{t("importConfig")}</p>
                        <p>{t("credentialGuide")}</p>
                        {protocol === "http" ? <>
                            <h3 className="font-semibold">{t("ps5Title")}</h3>
                            <p>{t("ps5Instructions")}</p>
                            <p>{t("ps5Steps")}</p>
                            <p>{t("httpHint")}</p>
                        </> : protocol === "plain" ? <p>{t(current?.node.socks5UdpReady ? "socks5UdpInstructions" : "socks5Instructions")}</p> :
                            <p>{t("tlsSteps", {protocol: t(protocol)})}</p>}
                    </DialogContent>
                </Dialog>
                <Dialog onOpenChange={open => {if (!open) setVisible(false);}}>
                    <DialogTrigger className={action}><Settings2 className="size-4"/>{t("settings")}</DialogTrigger>
                    <DialogContent dir={dir} showCloseButton={false} className={popup}>
                        {closeButton}
                        <DialogTitle className="pe-9">{t("settings")}</DialogTitle>
                        {error ? <p role="alert">{t("failed")} <Button variant="outline" onClick={refresh}>{t("retry")}</Button></p> :
                            !data ? <p role="status">{t("loading")}</p> :
                            !active ? <p>{t("inactive")}</p> :
                            <p><bdi>{data.planCode}</bdi> · {data.unlimitedBandwidth ? t("unlimited") : t("remaining", {amount: formatBytes(data.remainingBytes, locale)})}
                                {typeof data.usedBytes === "number" && <> · {t("used", {amount: formatBytes(data.usedBytes, locale)})}</>}</p>}
                        {server && !nodes.data?.length && <p>{server.protocol} · <bdi className="break-all">{server.host}:{server.port}</bdi></p>}
                        <h3 className="font-semibold">{t("advanced")}</h3>
                        {(server || Boolean(nodes.data?.length)) && (
                            <div className="flex flex-wrap gap-2">
                                <Button type="button" className="min-h-11" disabled={busy || !active} onClick={() => void changeCredential(false)}>{t("rotate")}</Button>
                                <Button type="button" size="sm" variant="outline" className="min-h-11" disabled={busy} onClick={() => void changeCredential(true)}>{t("revoke")}</Button>
                            </div>
                        )}
                        {credential && (
                            <dl className="space-y-2 break-all">
                                <dt>{t("username")}</dt>
                                <dd className="flex flex-wrap items-center gap-2">
                                    <bdi className="font-mono">{credential.username}</bdi>
                                    <Button size="sm" variant="outline" className="min-h-11" onClick={() => void copy(credential.username)}>{t("copy")}</Button>
                                </dd>
                                <dt>{t("password")}</dt>
                                <dd className="flex flex-wrap items-center gap-2">
                                    <bdi className="font-mono">{visible ? credential.password : "••••••••"}</bdi>
                                    <Button size="sm" variant="outline" className="min-h-11" onClick={() => setVisible(!visible)}>{t(visible ? "hide" : "show")}</Button>
                                    <Button size="sm" variant="outline" className="min-h-11" onClick={() => void copy(credential.password)}>{t("copy")}</Button>
                                </dd>
                            </dl>
                        )}
                        {(busy || feedback) && <p role="status">{t(busy ? "loading" : feedback!)}</p>}
                    </DialogContent>
                </Dialog>
            </div>
            {error && <p role="alert">{t("failed")} <Button variant="outline" onClick={refresh}>{t("retry")}</Button></p>}
            {data && !active && <p role="status">{t("inactive")}</p>}
        </div>
    );
    return <div id="proxy">{panel}</div>;
}
