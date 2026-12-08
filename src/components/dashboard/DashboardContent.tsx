"use client";

import {
    Power,
    Copy,
    Wallet,
    Wifi,
    Server,
    CalendarDays,
    Infinity as InfinityIcon,
    ShoppingCart,
    LifeBuoy,
    CreditCard,
    ArrowRight,
} from "lucide-react";

import {useTranslations} from "next-intl";
import {useEffect, useState} from "react";
import {getDashboardSummary, getUserSessionStatus, streamUserSessionStatus, type UserSessionStatus, type DashboardSummary} from "@/lib/api/dashboard";

import {startSessionLifecycle} from "@/lib/api/session-lifecycle";
import {Link} from "@/i18n/navigation";
import {disconnect, connect, createConnectionIpApproval, getConnectionStatus, ConnectionActivationError, type ConnectionIpApproval} from "@/lib/api/connection";
import ConnectionIpDialog from "@/components/connection/ConnectionIpDialog";
import StarterTrialCard from "@/components/dashboard/StarterTrialCard";

type Props = {
    locale: string;
};

export default function DashboardContent({locale}: Props) {
    const t = useTranslations("DashboardPage");
    const [data, setData] = useState<DashboardSummary | null>(null);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState(false);
    const [reloadKey, setReloadKey] = useState(0);
    const [sessionStatus, setSessionStatus] = useState<UserSessionStatus | null>(null);
    const [disconnectNotice, setDisconnectNotice] = useState(false);
    const fa = locale === "fa";
    const [copied, setCopied] = useState<string | null>(null);
    const ct = useTranslations("ConnectionPage");
    const [ipOpen, setIpOpen] = useState(false);
    const [connecting, setConnecting] = useState(false);
    const [ipError, setIpError] = useState<string | null>(null);
    const [approval, setApproval] = useState<ConnectionIpApproval | null>(null);
    const activate = async (ip?: string) => {
        if (connecting) return;
        setConnecting(true);
        setIpError(null);
        setApproval(null);
        try {
            await connect(ip);
            setIpOpen(false);
            setReloadKey(key => key + 1);
        } catch (error) {
            const code = error instanceof ConnectionActivationError ? error.code : "";
            if (["CLIENT_IP_MISMATCH","PUBLIC_IP_REQUIRED","PUBLIC_IPV4_REQUIRED"].includes(code)) {
                if (ip) {
                    try { setApproval(await createConnectionIpApproval(ip)); }
                    catch { setIpError(ct("ipDialog.approvalFailed")); }
                } else setIpError(ct("ipDialog.publicIpRequired"));
            } else {
                setIpError(ct(code === "INVALID_CLIENT_IP" ? "ipDialog.invalidIp" : code === "CLIENT_IP_IN_USE" ? "errors.ipInUse" : code === "NO_USABLE_SUBSCRIPTION" ? "errors.noUsableSubscription" : "errors.connectionFailedDetailed"));
            }
        } finally { setConnecting(false); }
    };
    const checkApproval = async () => {
        if (!approval || connecting) return;
        setConnecting(true);
        setIpError(null);
        try {
            const status = await getConnectionStatus();
            if (status.connected && status.clientIp === approval.clientIp) {
                setIpOpen(false);
                setApproval(null);
                setReloadKey(key => key + 1);
            } else setIpError(ct(Date.parse(approval.expiresAt) <= Date.now() ? "ipDialog.approvalExpired" : "ipDialog.approvalPending"));
        } catch { setIpError(ct("ipDialog.approvalCheckFailed")); }
        finally { setConnecting(false); }
    };
    const [disconnecting, setDisconnecting] = useState(false);
    const [actionError, setActionError] = useState(false);
    const deactivate = async () => {
        if (disconnecting) return;
        setDisconnecting(true);
        setActionError(false);
        try {
            await disconnect();
            setData(null);
            setLoading(true);
            setReloadKey(key => key + 1);
        } catch { setActionError(true); }
        finally { setDisconnecting(false); }
    };

    useEffect(() => startSessionLifecycle({
        stream: streamUserSessionStatus,
        poll: getUserSessionStatus,
        onStatus: setSessionStatus,
        onDisconnect: () => {
            setDisconnectNotice(true);
            setReloadKey(key => key + 1);
        },
    }), []);

    useEffect(() => {
        let active = true;
        let pending = false;
        let timer: ReturnType<typeof setTimeout>;
        const refresh = async () => {
            if (!active || pending) return;
            pending = true;
            try {
                const response = await getDashboardSummary();
                if (active) {
                    setData(response);
                    setError(false);
                }
            } catch {
                if (active) setError(true);
            } finally {
                pending = false;
                if (active) {
                    setLoading(false);
                    clearTimeout(timer);
                    timer = setTimeout(refresh, 30000);
                }
            }
        };
        const onVisible = () => {
            if (document.visibilityState === "visible") void refresh();
        };
        void refresh();
        window.addEventListener("focus", onVisible);
        document.addEventListener("visibilitychange", onVisible);
        return () => {
            active = false;
            clearTimeout(timer);
            window.removeEventListener("focus", onVisible);
            document.removeEventListener("visibilitychange", onVisible);
        };
    }, [reloadKey]);

    if (loading) {
        return <section className="mx-auto max-w-7xl px-6 py-12 text-white/60">{t("loading")}</section>;
    }
    if (!data) {
        return (
            <section className="mx-auto max-w-7xl px-4 pb-8 pt-20 sm:px-6 lg:pt-8">
                <p className="text-red-300">{t("loadError")}</p>
                <button type="button" onClick={() => setReloadKey((value) => value + 1)} className="mt-4 rounded-xl bg-cyan-400 px-5 py-2 font-semibold text-black">
                    {t("retry")}
                </button>
            </section>
        );
    }

    const connected = data.entitlement?.status === "active" && data.access?.status === "active";
    const summary = {
        wallet: formatMoney(data.wallet.balanceMinor, data.wallet.currency, locale),
        plan: data.access?.planCode ?? t("noPlan"),
        bandwidth: data.access
            ? `${formatBytes(data.access.usedBytes, locale)} / ${data.access.unlimitedBandwidth ? (t("live.unlimited")) : formatBytes(data.access.dataLimitBytes, locale)}`
            : "-",
    };
    const connection = {
        ip: connected ? (data.entitlement?.clientIp ?? "-") : "-",
        dns1: connected ? (data.access?.connection?.dnsServers?.[0] ?? "-") : "-",
        dns2: connected ? (data.access?.connection?.dnsServers?.[1] ?? "-") : "-",
        edge: connected
            ? (data.access?.connection?.proxy?.host || t("connectionInfo.perDomainEdge"))
            : t("connectionInfo.noEdge"),
    };
    const payments = data.recentPayments;

    return (
        <section className="mx-auto max-w-7xl px-4 pb-8 pt-20 sm:px-6 lg:pt-8">

            {error && <p role="status" className="mb-4 text-amber-300">{t("live.refreshFailed")}</p>}
            {ipOpen && <ConnectionIpDialog locale={locale} connecting={connecting} error={ipError} approval={approval} onCheckApproval={checkApproval} onClearError={() => {setIpError(null);setApproval(null);}} onClose={() => setIpOpen(false)} onConnect={activate}/>}
            {disconnectNotice && (
                <div role="alert" className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-red-400/40 bg-red-500/10 p-4 text-red-200">
                    <span>{t("live.adminDisconnected")}</span>
                    <button type="button" className="min-h-11 px-3 underline" onClick={() => setDisconnectNotice(false)}>
                        {t("live.dismiss")}
                    </button>
                </div>
            )}
            <div className="mb-5 rounded-3xl border border-violet-400/30 bg-violet-500/10 p-5 sm:p-8">
                <div className="grid items-center gap-8 md:grid-cols-2">
                    <div className="flex flex-col items-center gap-4 text-center">
                        <div className="relative grid size-40 place-items-center">
                            <span aria-hidden="true" className={`pointer-events-none absolute inset-0 rounded-full border-2 ${connecting || disconnecting ? "border-violet-400/20 border-t-violet-400 motion-safe:animate-spin" : connected ? sessionStatus && sessionStatus.onlineSessions > 0 ? "border-green-400/50 motion-safe:animate-pulse" : "border-violet-400/50 motion-safe:animate-pulse" : "border-gray-400/20"}`}/>
                            <button type="button" disabled={connecting || disconnecting || error || ipOpen}
                                aria-label={connected ? t("live.disconnectService") : t("actions.connectNow")}
                                onClick={() => {setCopied(null);setActionError(false);if (connected) void deactivate();else {setIpError(null);setApproval(null);setIpOpen(true);}}}
                                className={`relative grid size-32 place-items-center rounded-full border-2 text-white transition duration-300 motion-safe:hover:scale-105 motion-safe:active:scale-95 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-violet-400 disabled:cursor-not-allowed disabled:opacity-70 ${actionError ? "border-red-400 bg-red-700" : connected ? sessionStatus && sessionStatus.onlineSessions > 0 ? "border-green-300 bg-green-700 shadow-[0_0_35px_rgba(34,197,94,0.35)]" : "border-violet-300 bg-violet-700 shadow-[0_0_35px_rgba(139,92,246,0.35)]" : "border-gray-400 bg-slate-700"}`}>
                                <Power className="size-12" aria-hidden="true"/>
                            </button>
                        </div>
                        <div role="status" aria-live="polite">
                            <h2 className="text-xl font-bold">{disconnecting ? t("live.disconnecting") : connecting ? (fa ? "در حال اتصال" : "Connecting") : !connected ? t("live.serviceInactive") : !sessionStatus ? t("live.sessionUnknown") : sessionStatus.onlineSessions > 0 ? t("live.activeSession") : t("live.noOnlineSessions")}</h2>
                            <p className="mt-1 text-sm text-gray-400">{sessionStatus ? t("live.onlineSessions") + new Intl.NumberFormat(locale).format(sessionStatus.onlineSessions) : t("live.waitingStatus")}</p>
                        </div>
                        <span className="text-sm font-semibold">{connected ? t("live.disconnectService") : t("actions.connectNow")}</span>
                        {actionError && <p role="alert" className="text-red-400">{t("live.disconnectFailed")}</p>}
                    </div>
                    <div className="min-w-0 rounded-2xl border border-white/10 bg-white/5 p-4 sm:p-6">
                        <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
                            <h2 className="text-xl font-bold">{t("connectionInfo.title")}</h2>
                            <Link href="/connection" locale={locale} className="text-sm font-semibold text-cyan-500 hover:underline">{t("live.manageConnection")}</Link>
                        </div>
                        <div className="space-y-4">
                            <InfoRow label={t("connectionInfo.userIp")} value={connection.ip}/>
                            {([["primaryDns", connection.dns1], ["secondaryDns", connection.dns2]] as const).map(([key, value]) => (
                                <div key={key} className="flex items-center gap-2">
                                    <div className="min-w-0 flex-1"><InfoRow label={t(`connectionInfo.${key}`)} value={value}/></div>
                                    <button type="button" disabled={value === "-"} aria-label={(fa ? "کپی " : "Copy ") + t(`connectionInfo.${key}`)} onClick={async () => {try {await navigator.clipboard.writeText(value);setCopied(key);} catch {setCopied("error");}}} className="grid size-11 shrink-0 place-items-center rounded-xl border border-white/10 text-cyan-500 hover:bg-cyan-500/10 disabled:opacity-40"><Copy className="size-4"/></button>
                                </div>
                            ))}
                            <InfoRow label={t("connectionInfo.edgeServer")} value={connection.edge}/>
                            <p role="status" className="text-sm text-gray-400">{copied === "error" ? (fa ? "کپی انجام نشد" : "Copy failed") : copied ? (fa ? "کپی شد" : "Copied") : ""}</p>
                        </div>
                    </div>
                </div>
            </div>
            <div className="mb-5 grid overflow-hidden rounded-3xl border border-white/10 bg-white/5 divide-y divide-white/10 md:grid-cols-3 md:divide-y-0 md:divide-x rtl:md:divide-x-reverse">
                <section className="relative min-w-0 overflow-hidden p-5 sm:p-6">
                    <div aria-hidden="true" className="pointer-events-none absolute -top-10 end-0 size-36 rounded-full bg-violet-500/10 blur-2xl"/>
                    <div className="relative flex items-center justify-between gap-3">
                        <h2 className="text-sm font-medium">{t("currentPlan")}</h2>
                        <span className="grid size-12 place-items-center rounded-2xl bg-violet-500/15 text-violet-400"><CalendarDays className="size-6" aria-hidden="true"/></span>
                    </div>
                    <p className="mt-4 break-words text-2xl font-bold">{summary.plan}</p>
                    <p className="mt-2 text-sm opacity-80">{t("live.expires")}{data.access?.expiresAt ? new Date(data.access.expiresAt).toLocaleDateString(locale) : "—"}</p>
                    <Link href="/user/market" locale={locale} className="mt-5 inline-flex min-h-11 items-center gap-2 rounded-xl border border-violet-400/40 px-4 text-sm font-semibold text-violet-500 hover:bg-violet-500/10">{t("live.viewPlans")}<ArrowRight className="size-4 rtl:rotate-180"/></Link>
                </section>
                <section className="relative min-w-0 overflow-hidden p-5 sm:p-6">
                    <div aria-hidden="true" className="pointer-events-none absolute -top-10 end-0 size-36 rounded-full bg-cyan-500/10 blur-2xl"/>
                    <div className="relative flex items-center justify-between gap-3">
                        <h2 className="text-sm font-medium">{t("wallet")}</h2>
                        <span className="grid size-12 place-items-center rounded-2xl bg-cyan-500/15 text-cyan-500"><Wallet className="size-6" aria-hidden="true"/></span>
                    </div>
                    <p className="mt-4 break-words text-2xl font-bold text-cyan-500">{summary.wallet}</p>
                    <Link href="/wallet" locale={locale} className="mt-5 inline-flex min-h-11 items-center gap-2 rounded-xl border border-cyan-500/30 px-4 text-sm font-semibold text-cyan-500 hover:bg-cyan-500/10">{t("actions.wallet")}<ArrowRight className="size-4 rtl:rotate-180"/></Link>
                </section>
                <section className="min-w-0 p-5 sm:p-6">
                    <h2 className="text-sm font-medium">{t("bandwidth")}</h2>
                    <div className="mt-4 flex flex-wrap items-center gap-4">
                        <div className="relative grid size-24 shrink-0 place-items-center">
                            <svg viewBox="0 0 100 100" className="absolute inset-0 size-full -rotate-90" aria-hidden="true">
                                <circle cx="50" cy="50" r="42" fill="none" stroke="currentColor" strokeWidth="8" className="opacity-10"/>
                                {data.access && !data.access.unlimitedBandwidth && data.access.dataLimitBytes > 0 && <circle cx="50" cy="50" r="42" fill="none" stroke="currentColor" strokeWidth="8" strokeLinecap="round" pathLength="100" strokeDasharray={Math.min(100, Math.max(0, data.access.usedBytes / data.access.dataLimitBytes * 100)) + " 100"} className="text-cyan-500 motion-safe:transition-all motion-safe:duration-700"/>}
                            </svg>
                            {data.access?.unlimitedBandwidth ? <InfinityIcon className="size-9 text-cyan-500" aria-hidden="true"/> : <span className="text-sm font-bold">{data.access && data.access.dataLimitBytes > 0 ? new Intl.NumberFormat(locale, {style:"percent", maximumFractionDigits:0}).format(Math.min(1, Math.max(0, data.access.usedBytes / data.access.dataLimitBytes))) : "—"}</span>}
                        </div>
                        <div className="min-w-0 flex-1">
                            <p className="break-words text-lg font-bold text-cyan-500">{summary.bandwidth}</p>
                            {data.access && <p className="mt-2 text-sm opacity-80">{t("live.remainingTraffic")}{data.access.unlimitedBandwidth ? t("live.unlimited") : formatBytes(data.access.remainingBytes, locale)}</p>}
                        </div>
                    </div>
                </section>
            </div>

            <StarterTrialCard locale={locale}/>

            {/* Quick Actions */}

            <div className="mt-10">

                <h2 className="mb-5 text-2xl font-bold">
                    {t("quickActions")}
                </h2>

                <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">

                    {/* Connect */}

                    <ActionCard
                        icon={<Server/>}
                        title={t("actions.connect")}
                        href="/connection"
                        locale={locale}
                        primary
                        badge={connected ? t("active") : undefined}
                        buttonText={connected ? t("live.manageConnection") : t("actions.connectNow")}
                    />

                    {/* Buy */}

                    <ActionCard
                        icon={<ShoppingCart/>}
                        title={t("actions.buy")}
                        locale={locale}
                        href="/user/market"
                    />

                    {/* Wallet */}

                    <ActionCard
                        icon={<CreditCard/>}
                        title={t("actions.wallet")}
                        locale={locale}
                        href="/wallet"
                    />

                    {/* Support */}

                    <ActionCard
                        icon={<LifeBuoy/>}
                        title={t("actions.ticket")}
                        locale={locale}
                        href="/support"
                    />

                </div>

            </div>

            {/* Recent payments */}

            <div className="mt-6">

                <div className="rounded-3xl border border-white/10 bg-white/5 p-4 backdrop-blur-xl sm:p-8">

                    <h2 className="text-2xl font-bold">
                        {t("recentPayments")}
                    </h2>

                    <div className="mt-6 space-y-4">

                        {payments.length === 0 ? (
                            <p className="text-sm text-white/40">{t("noPayments")}</p>
                        ) : payments.map((payment) => (
                            <div
                                key={payment.id}
                                className="flex items-center justify-between gap-4 rounded-xl border border-white/10 bg-black/20 px-4 py-3"
                            >
                                <div className="min-w-0">
                                    <p className="truncate text-sm font-medium">{payment.id.slice(0, 8)}</p>
                                    <p className="text-xs text-white/40">{formatMoney(payment.amountMinor, payment.currency, locale)}</p>
                                </div>
                                <span className={payment.status === "succeeded" ? "rounded-full bg-green-400/10 px-3 py-1 text-sm text-green-400" : "rounded-full bg-yellow-400/10 px-3 py-1 text-sm text-yellow-300"}>
                                    {payment.status}
                                </span>
                            </div>
                        ))}

                    </div>

                </div>

            </div>

        </section>
    );
}

function ActionCard({
                        icon,
                        title,
                        href,
                        locale,
                        primary = false,
                        badge,
                        buttonText
                    }: {
    icon: React.ReactNode;
    title: string;
    href: string;
    locale: string;
    primary?: boolean;
    badge?: string;
    buttonText?: string;
}) {

    return (
        <Link
            href={href}
            locale={locale}
            className={`
                group relative min-w-0 overflow-hidden rounded-3xl border p-3 sm:p-6
                backdrop-blur-xl transition duration-300
                hover:-translate-y-1
                ${
                primary
                    ? "border-cyan-400/40 bg-cyan-400/10 shadow-[0_0_30px_rgba(0,229,255,0.08)] hover:border-cyan-400/70 hover:bg-cyan-400/15"
                    : "border-white/10 bg-white/5 hover:border-cyan-400/30"
            }
            `}
        >

            {primary && (
                <div
                    className="
                        absolute -right-10 -top-10
                        h-28 w-28 rounded-full
                        bg-cyan-400/10 blur-3xl
                        transition group-hover:bg-cyan-400/20
                    "
                />
            )}

            <div className="relative flex items-center justify-between">

                <div
                    className={`
                        rounded-2xl border p-3
                        ${
                        primary
                            ? "border-cyan-400/40 bg-cyan-400/15 text-cyan-400 shadow-[0_0_20px_rgba(0,229,255,0.15)]"
                            : "border-cyan-400/20 bg-cyan-400/10 text-cyan-400"
                    }
                    `}
                >
                    {icon}
                </div>

                <ArrowRight
                    size={18}
                    className="shrink-0 text-gray-500 transition ltr:group-hover:translate-x-1 rtl:rotate-180 rtl:group-hover:-translate-x-1 group-hover:text-cyan-400"
                />

            </div>

            <div className="relative mt-5 font-bold text-white">
                {title}
            </div>

            {primary && badge && (
                <div className="relative mt-2 flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-cyan-400">
                    <span className="h-2 w-2 animate-pulse rounded-full bg-cyan-400"/>
                    {badge}
                </div>
            )}

            {primary && buttonText && (
                <div className="relative mt-5 flex items-center justify-center gap-2 rounded-xl bg-cyan-400 px-2 py-3 sm:px-4 text-sm font-bold text-black transition group-hover:bg-cyan-300">
                    <Wifi size={17}/>
                    {buttonText}
                </div>
            )}

        </Link>
    );
}

function InfoRow({
                     label,
                     value
                 }: {
    label: string;
    value: string;
}) {
    return (
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/10 pb-3">

            <span className="text-gray-400">
                {label}
            </span>

            <span dir="ltr" className="min-w-0 break-all font-semibold">
                {value}
            </span>

        </div>
    );
}
function formatMoney(minor: number, currency: string, locale: string): string {
    if (!Number.isFinite(minor)) return "-";
    try {
        return new Intl.NumberFormat(locale === "fa" ? "fa-IR" : "en-US", {
            style: "currency", currency, maximumFractionDigits: 0,
        }).format(minor);
    } catch {
        return `${minor} ${currency}`;
    }
}
function formatBytes(value: number, locale: string): string {
    if (!Number.isFinite(value) || value < 0) return "-";
    if (value === 0) return "0 B";
    const unit = Math.min(Math.floor(Math.log(value) / Math.log(1024)), 4);
    return `${new Intl.NumberFormat(locale === "fa" ? "fa-IR" : "en-US", {maximumFractionDigits: 1}).format(value / 1024 ** unit)} ${["B", "KB", "MB", "GB", "TB"][unit]}`;
}
