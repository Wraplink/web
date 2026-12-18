import {useAdminCapabilities} from "./adminCapabilities";
import {useEffect, useState} from "react";
import {useLocale, useTranslations} from "next-intl";

import {Button} from "@/components/ui/button";
import {apiClient} from "@/lib/api/client";
import {Link} from "@/i18n/navigation";

export type ProxyNode = {
    id: string;
    host: string;
    publicIpv4: string;
    region: string;
    httpPort: number;
    httpReportedPort?: number;
    httpReady?: boolean;
    httpsPort: number;
    socksPort: number;
    socks5Port?: number;
    socks5Ready?: boolean;
    socks5UdpReady?: boolean;
    online: boolean;
    disabled: boolean;
    capacity: number;
    sessions: number;
    uploadBytes: number;
    downloadBytes: number;
};
type Authorization = {id: string; ip: string; userId: string; subscriptionId: string; usedBytes: number};
type Page = {items: Authorization[]; next: string};

const path = "/api/v1/admin/network/proxy";

export default function AdminProxyNodes({canManage}: {canManage: boolean}) {
 const caps=useAdminCapabilities();

    const t = useTranslations("AdminProxyNodes");
    const locale = useLocale();
    const [nodes, setNodes] = useState<ProxyNode[]>();
    const [authorizations, setAuthorizations] = useState<Page>();
    const [after, setAfter] = useState("");
    const [editing, setEditing] = useState<ProxyNode>();
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState(false);
    const [revision, setRevision] = useState(0);
    const bytes = new Intl.NumberFormat(locale, {style: "unit", unit: "megabyte", maximumFractionDigits: 2});

    useEffect(() => {
        const controller = new AbortController();
        const options = {signal: controller.signal};
        let pending=false;
        async function refresh() {
            if(pending)return;
            pending=true;
            try {
                const [nodeResponse, ipResponse] = await Promise.all([
                    apiClient.get<ProxyNode[]>(path + "/nodes", options),
                    apiClient.get<Page>(path + "/authorizations", {...options, params: {after: after || undefined}}),
                ]);
                if (controller.signal.aborted) return;
                setNodes(nodeResponse.data);
                setAuthorizations(ipResponse.data);
                setError(false);
            } catch {
                if (controller.signal.aborted) return;
                setError(true);
            } finally {pending=false}
        }
        void refresh();
        const timer = window.setInterval(() => {if(!document.hidden)void refresh()}, 15_000);
        return () => {
            window.clearInterval(timer);
            controller.abort();
        };
    }, [after, revision]);

    async function mutate(action: () => Promise<unknown>) {
        setBusy(true);
        setError(false);
        try {
            await action();
            setEditing(undefined);
            setRevision((value) => value + 1);
        } catch {
            setError(true);
        } finally {
            setBusy(false);
        }
    }

    return <section className="rounded-2xl border border-white/10 p-4">
        <h2 className="font-semibold">{t("title")}</h2>
        {error && <p role="alert" className="mt-2 text-red-300">{t("error")}</p>}
        {!error && nodes?.length === 0 && <p className="mt-2 text-sm">{t("noNodes")}</p>}
        {!error && nodes && <ul className="mt-3 grid gap-3 md:grid-cols-2">
            {nodes.map((node) => <li key={node.id} className="min-w-0 space-y-2 rounded-lg border border-white/10 p-3 text-sm">
                <p><bdi>{node.id}</bdi> · <bdi>{node.region || "—"}</bdi> · {t(node.disabled ? "disabled" : node.online ? "online" : "offline")}</p>
                {node.publicIpv4 && <p>{t("publicIpv4")} <bdi>{node.publicIpv4}</bdi></p>}
                {node.host && <p className="break-all"><bdi>{node.host}</bdi></p>}
                <p>{t("httpListener", {configured: node.httpPort || "—", reported: node.httpReportedPort || "—"})} · {t(node.httpReady ? "reportedReady" : "notReady")}</p>
                <p>{t("configuredTls")} <bdi>HTTPS {node.httpsPort || "—"} · TLS SOCKS5 {node.socksPort || "—"}</bdi></p>
                {node.socks5Port ? <p>{t("plainSocks5")} <bdi>{node.socks5Port}</bdi> · {t(node.socks5Ready ? "reportedReady" : "notReady")} · {t(node.socks5UdpReady ? "udpReportedReady" : "udpUnavailable")}</p> : null}
                <p>{t("sessions", {active: node.sessions, capacity: node.capacity})} · {t("traffic", {up: bytes.format(node.uploadBytes / 1e6), down: bytes.format(node.downloadBytes / 1e6)})}</p>
                {canManage && <Button size="sm" variant="outline" className="border-slate-600 bg-slate-900 text-slate-100 hover:bg-slate-800 hover:text-white" type="button" disabled={busy} onClick={() => setEditing(node)}>{t("configure")}</Button>}
            </li>)}
        </ul>}
        {editing && <form className="mt-4 grid gap-3 rounded-lg border border-white/10 p-3 sm:grid-cols-2 [&>label]:min-w-0"
            onSubmit={(event) => {
                event.preventDefault();
                const data = new FormData(event.currentTarget);
                void mutate(() => apiClient.put(path + "/nodes/" + encodeURIComponent(editing.id), {
                    host: String(data.get("host")).trim(),
                    publicIpv4: String(data.get("publicIpv4")).trim(),
                    httpPort: Number(data.get("httpPort")),
                    httpsPort: Number(data.get("httpsPort")),
                    socksPort: Number(data.get("socksPort")),
                    disabled: data.get("disabled") === "on",
                }));
            }} key={editing.id}>
            <p className="sm:col-span-2"><bdi>{editing.id}</bdi> · {t("advertised")}</p>
            <label>{t("host")} <input required name="host" className="block w-full min-w-0 rounded-lg border border-slate-600 bg-slate-950 p-2 text-slate-100 placeholder:text-slate-400 focus-visible:border-cyan-400 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400/40 [color-scheme:dark]" defaultValue={editing.host}/></label>
            <label>{t("publicIpv4")} <input name="publicIpv4" inputMode="decimal" maxLength={15}
                className="block w-full min-w-0 rounded-lg border border-slate-600 bg-slate-950 p-2 text-slate-100 placeholder:text-slate-400 focus-visible:border-cyan-400 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400/40 [color-scheme:dark]" dir="ltr" defaultValue={editing.publicIpv4}/></label>
            {(["httpPort", "httpsPort", "socksPort"] as const).map((field) => <label key={field}>{t(field)}
                <input required name={field} type="number" min={field === "httpPort" ? 0 : 1} max={65535}
                    className="block w-full min-w-0 rounded-lg border border-slate-600 bg-slate-950 p-2 text-slate-100 placeholder:text-slate-400 focus-visible:border-cyan-400 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400/40 [color-scheme:dark]"
                    defaultValue={editing[field] || {httpPort: 0, httpsPort: 8443, socksPort: 1080}[field]}/>
            </label>)}
            <label className="flex items-center gap-2"><input name="disabled" type="checkbox" defaultChecked={editing.disabled}/> {t("disable")}</label>
            <div className="flex gap-2">
                <Button type="submit" className="bg-cyan-400 text-slate-950 hover:bg-cyan-300" disabled={busy}>{t("save")}</Button>
                <Button type="button" variant="outline" className="border-slate-600 bg-slate-900 text-slate-100 hover:bg-slate-800 hover:text-white" disabled={busy} onClick={() => setEditing(undefined)}>{t("cancel")}</Button>
            </div>
        </form>}
        <h3 className="mt-5 font-semibold">{t("authorizations")}</h3>
        {caps.includes("sessions_view")&&<Link className="text-sm text-cyan-300 underline" href="/admin/network/online-users">{t("manageSessions")}</Link>}
        {!error && authorizations?.items.length === 0 && <p className="mt-2 text-sm">{t("noAuthorizations")}</p>}
        {authorizations && authorizations.items.length > 0 && <div className="mt-3 overflow-x-auto">
            <table className="w-full text-start text-sm">
                <thead><tr>{(["ip", "user", "subscription", "used"] as const).map((field) => <th key={field} className="p-2 text-start">{t(field)}</th>)}{caps.includes("proxy_revoke") && <th className="p-2 text-start">{t("actions")}</th>}</tr></thead>
                <tbody>{authorizations.items.map((row) => <tr key={row.id} className="border-t border-white/10">
                    <td className="p-2"><bdi>{row.ip}</bdi></td>
                    <td className="p-2"><bdi>{row.userId}</bdi></td>
                    <td className="p-2"><bdi>{row.subscriptionId}</bdi></td>
                    <td className="p-2">{bytes.format(row.usedBytes / 1e6)}</td>
                    {caps.includes("proxy_revoke") && <td className="p-2"><Button size="sm" type="button" variant="outline" className="border-slate-600 bg-slate-900 text-slate-100 hover:bg-slate-800 hover:text-white" disabled={busy}
                        onClick={() => {
                            if (window.confirm(t("confirmRevoke", {ip: row.ip}))) {
                                void mutate(() => apiClient.delete(path + "/authorizations/" + row.id));
                            }
                        }}>{t("revoke")}</Button></td>}
                </tr>)}</tbody>
            </table>
        </div>}
        <div className="mt-2 flex gap-2">
            {after && <Button size="sm" variant="outline" className="border-slate-600 bg-slate-900 text-slate-100 hover:bg-slate-800 hover:text-white" onClick={() => setAfter("")}>{t("first")}</Button>}
            {authorizations?.next && <Button size="sm" variant="outline" className="border-slate-600 bg-slate-900 text-slate-100 hover:bg-slate-800 hover:text-white" onClick={() => setAfter(authorizations.next)}>{t("next")}</Button>}
        </div>
    </section>;
}
