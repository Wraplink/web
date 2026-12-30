import {useEffect, useState} from "react";
import {useTranslations} from "next-intl";
import {QRCodeSVG} from "qrcode.react";

import {Button} from "@/components/ui/button";
import {apiClient} from "@/lib/api/client";
import type {ConnectionStatus} from "@/lib/api/connection";
import {useSessionResource} from "./useSessionResource";

import {BookOpen, Copy, X} from "lucide-react";
import {Dialog, DialogClose, DialogContent, DialogTitle, DialogTrigger} from "@/components/ui/dialog";
import {v2rayConfig} from "./v2ray";
import {endpoint, protocols, regionName, type Protocol, type ProxyNode} from "./proxy-endpoints";

async function getNodes(signal: AbortSignal) {
    const {data} = await apiClient.get<ProxyNode[]>("/api/v1/me/proxy/nodes", {signal});
    return Array.isArray(data) ? data : [];
}

export default function ProxyConnection({locale, data, refresh, boundProtocol, boundNode, onNode}: {boundProtocol?: string; boundNode?: string; onNode: (selection?: {id: string; protocol: Protocol}) => void; locale: string; data: ConnectionStatus["access"]; refresh: () => void}) {
    const t = useTranslations("ConnectionPage.proxy");
    const [core, setCore] = useState<"v2ray" | "xray">("v2ray");
    const error = !data;
    const nodes = useSessionResource(getNodes, 15_000);
    const [endpointCopy, setEndpointCopy] = useState<"copied" | "failed">();
    const [preferredProtocol, setProtocol] = useState<Protocol>(() => {
        try {
            const saved = localStorage.getItem("wraplink.proxy.protocol");
            return protocols.find(value => value === saved) ?? "http";
        } catch { return "http"; }
    });
    const [preferred, setPreferred] = useState(() => {
        try { return localStorage.getItem("wraplink.proxy.node") ?? ""; }
        catch { return ""; }
    });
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

    const active = data?.status === "active";
    const names = new Intl.DisplayNames(locale, {type: "region", fallback: "none"});
    const servers = nodes.error ? [] : nodes.data ?? [];
    const candidates = servers.filter(node => node.id?.trim() && (!boundNode || node.id === boundNode));
    const supported = (node: ProxyNode) => protocols.filter(key => endpoint(node, key));
    const saved = candidates.find(node => node.id === preferred && supported(node).length);
    const chosen = saved ?? candidates.find(node => endpoint(node, preferredProtocol))
        ?? candidates.find(node => supported(node).length);
    const protocol = protocols.find(value => value === boundProtocol) ??
        (chosen && !endpoint(chosen, preferredProtocol) ? supported(chosen)[0] : preferredProtocol);
    const options = candidates.map(node => ({
        node, value: endpoint(node, protocol), name: regionName(node.region || "", names) || node.id,
    })).sort((a, b) => Number(!!b.value) - Number(!!a.value));
    const current = options.find(item => item.node.id === chosen?.id && item.value);
    const nodeId = current?.node.id;
    useEffect(() => {
        onNode(nodeId ? {id: nodeId, protocol} : undefined);
        return () => onNode(undefined);
    }, [nodeId, protocol, onNode]);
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
        const node = candidates.find(item => item.id === id);
        if (!node || !endpoint(node, next)) return;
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
    const panel = (
        <div className="space-y-3 text-sm">
            <div className="grid grid-cols-2 gap-3">
                <label className="min-w-0 text-muted-foreground">{t("location")}
                    <select className={field} value={current?.node.id ?? ""} disabled={!!boundNode || !options.length}
                        onChange={event => {
                            const server = candidates.find(node => node.id === event.target.value);
                            if (server) select(endpoint(server, protocol) ? protocol : supported(server)[0], server.id);
                        }}>
                        {!current && <option value="" disabled>—</option>}
                        {options.map(({node, name}) => (
                            <option key={node.id} value={node.id} disabled={!supported(node).length}>
                                {name}{!endpoint(node, protocol) && supported(node).length > 0 ? " · " + t(supported(node)[0]) : ""}{options.some(other => other.name === name && other.node.id !== node.id) ? " · " + node.id : ""} · {t(!node.online ? "offline" : supported(node).length ? "online" : "notReady")}
                            </option>
                        ))}
                    </select>
                </label>
                <label className="min-w-0 text-muted-foreground">{t("protocol")}
                    <select className={field} value={current ? protocol : ""} disabled={!!boundNode || !current} onChange={event => select(event.target.value as Protocol, nodeId ?? "")}>
                        {!current && <option value="">—</option>}
                        {protocols.map(key => <option key={key} value={key} disabled={!current || !endpoint(current.node, key)}>{t(key)}</option>)}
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
            <p>{t("authorize")}</p>
            <div className="flex flex-wrap gap-2">
                <Button variant="outline" aria-pressed={core === "xray"} onClick={() => {
                    setCore(core === "v2ray" ? "xray" : "v2ray");
                    setEndpointCopy(undefined);
                }}>Xray 26.12.22+</Button>
                <Button disabled={!selected} onClick={() => selected && void copyEndpoint(v2rayConfig(protocol, selected, profileName, core))}>
                    <Copy className="size-4"/>{t(core === "xray" ? "copyXray" : "copyConfig")}
                </Button>
                <Dialog>
                    <DialogTrigger className={action}><BookOpen className="size-4"/>{t("guide")}</DialogTrigger>
                    <DialogContent dir={dir} showCloseButton={false} className={popup}>
                        {closeButton}
                        <DialogTitle className="pe-9">{t("guide")} · {t(protocol)} · {core === "xray" ? "Xray" : "V2Ray"}</DialogTitle>
                        <p>{t("authorize")}</p>
                        <p>{t("importConfig")}</p>
                        {selected && <QRCodeSVG className="mx-auto max-w-full" marginSize={4} size={224}
                            title={profileName} value={v2rayConfig(protocol, selected, profileName, core)}/> }
                        {protocol === "http" ? <>
                            <h3 className="font-semibold">{t("ps5Title")}</h3>
                            <p>{t("ps5Instructions")}</p>
                            <p>{t("ps5Steps")}</p>
                            <p>{t("httpHint")}</p>
                        </> : protocol === "plain" ? <p>{t(current?.node.socks5UdpReady ? "socks5UdpInstructions" : "socks5Instructions")}</p> :
                            <p>{t("tlsSteps", {protocol: t(protocol)})}</p>}
                    </DialogContent>
                </Dialog>
            </div>
            {error && <p role="alert">{t("failed")} <Button variant="outline" onClick={refresh}>{t("retry")}</Button></p>}
            {data && !active && <p role="status">{t("inactive")}</p>}
        </div>
    );
    return <div id="proxy">{panel}</div>;
}
