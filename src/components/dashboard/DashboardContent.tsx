"use client";

import {
    Wallet,
    Wifi,
    Server,
    Activity,
    ShoppingCart,
    LifeBuoy,
    CreditCard,
    ArrowRight,
} from "lucide-react";

import {useTranslations} from "next-intl";
import {useEffect, useRef, useState} from "react";
import {getDashboardSummary, getUserSessionStatus, streamUserSessionStatus, type UserSessionStatus, type DashboardSummary} from "@/lib/api/dashboard";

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
    const lastDisconnect = useRef<string | null | undefined>(undefined);
    const fa = locale === "fa";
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

    useEffect(() => {
        let active = true;
        let timer: ReturnType<typeof setTimeout>;
        let controller: AbortController | undefined;
        let retryStreamAt = 0;
        const accept = (status: UserSessionStatus) => {
            if (!active) return;
            if (lastDisconnect.current !== undefined && status.lastAdminDisconnectAt &&
                status.lastAdminDisconnectAt !== lastDisconnect.current) {
                setDisconnectNotice(true);
                setReloadKey(key => key + 1);
            }
            lastDisconnect.current = status.lastAdminDisconnectAt;
            setSessionStatus(status);
        };
        const refresh = async () => {
            if (!active) return;
            if (Date.now() >= retryStreamAt) {
                controller = new AbortController();
                const timeout = setTimeout(() => controller?.abort(), 25000);
                let received = false;
                try {
                    await streamUserSessionStatus(controller.signal, status => {received = true; accept(status);});
                    if (received && active) {
                        timer = setTimeout(refresh, 250);
                        return;
                    }
                } catch {
                    // The authenticated Axios fallback handles expired tokens.
                } finally { clearTimeout(timeout); }
                retryStreamAt = Date.now() + 30000;
            }
            if (!active) return;
            try { accept(await getUserSessionStatus()); }
            catch { if (active) setSessionStatus(null); }
            finally { if (active) timer = setTimeout(refresh, 3000); }
        };
        void refresh();
        return () => {active = false; controller?.abort(); clearTimeout(timer);};
    }, []);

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
            ? `${formatBytes(data.access.usedBytes, locale)} / ${data.access.unlimitedBandwidth ? (fa ? "نامحدود" : "Unlimited") : formatBytes(data.access.dataLimitBytes, locale)}`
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

            {error && <p role="status" className="mb-4 text-amber-300">{fa ? "به‌روزرسانی اطلاعات ناموفق بود؛ اطلاعات قبلی نمایش داده می‌شود." : "Refresh failed; showing previous account information."}</p>}
            {ipOpen && <ConnectionIpDialog locale={locale} connecting={connecting} error={ipError} approval={approval} onCheckApproval={checkApproval} onClearError={() => {setIpError(null);setApproval(null);}} onClose={() => setIpOpen(false)} onConnect={activate}/>}
            {disconnectNotice && (
                <div role="alert" className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-red-400/40 bg-red-500/10 p-4 text-red-200">
                    <span>{fa ? "یک نشست شما توسط سرور قطع شد." : "One of your sessions was disconnected by the server."}</span>
                    <button type="button" className="min-h-11 px-3 underline" onClick={() => setDisconnectNotice(false)}>
                        {fa ? "بستن" : "Dismiss"}
                    </button>
                </div>
            )}
            <div className="mb-5 rounded-3xl border border-violet-400/30 bg-violet-500/10 p-5 sm:p-8">
                <div className="flex flex-col gap-5 sm:flex-row sm:items-center sm:justify-between">
                    <div className="flex items-center gap-4">
                        <Wifi className={sessionStatus && sessionStatus.onlineSessions > 0 && connected ? "size-10 text-green-400" : "size-10 text-gray-400"}/>
                        <div role="status" aria-live="polite">
                            <h2 className="text-xl font-bold">{!sessionStatus ? (fa ? "وضعیت نشست نامشخص" : "Session status unknown") : !connected ? (fa ? "سرویس غیرفعال" : "Service inactive") : sessionStatus.onlineSessions > 0 ? (fa ? "نشست فعال" : "Active session") : (fa ? "سرویس فعال؛ بدون نشست آنلاین" : "Service enabled; no online sessions")}</h2>
                            <p className="mt-1 text-sm text-gray-300">{sessionStatus ? (fa ? "نشست‌های آنلاین: " : "Online sessions: ") + new Intl.NumberFormat(locale).format(sessionStatus.onlineSessions) : (fa ? "در انتظار دریافت وضعیت" : "Waiting for status")}</p>
                        </div>
                    </div>
                    {connected ? <Link href="/connection" locale={locale} className="flex min-h-12 items-center justify-center rounded-xl bg-violet-600 px-6 font-bold text-white hover:bg-violet-500">{fa ? "مدیریت اتصال" : "Manage connection"}</Link> : <button type="button" disabled={error} onClick={() => {setIpError(null);setApproval(null);setIpOpen(true);}} className="min-h-12 rounded-xl bg-violet-600 px-6 font-bold text-white hover:bg-violet-500">{t("actions.connectNow")}</button>}
                </div>
            </div>

            {actionError && <p role="alert" className="mb-4 text-red-300">{fa ? "قطع اتصال ناموفق بود. دوباره تلاش کنید." : "Disconnect failed. Please try again."}</p>}
            {connected && <button type="button" disabled={disconnecting || error} onClick={() => void deactivate()} className="mb-4 min-h-12 w-full rounded-xl border border-red-400/40 px-4 font-semibold text-red-300 disabled:opacity-50 sm:w-auto">{disconnecting ? (fa ? "در حال قطع اتصال…" : "Disconnecting…") : (fa ? "قطع اتصال سرویس" : "Disconnect service")}</button>}
            <div className="mb-5 rounded-3xl border border-white/10 bg-white/5 p-5">
                <div className="flex flex-wrap items-center justify-between gap-3">
                    <div><p className="text-sm text-gray-300">{t("currentPlan")}</p><h2 className="mt-1 text-xl font-bold">{summary.plan}</h2></div>
                    <Link href="/user/market" locale={locale} className="rounded-xl border border-violet-400/40 px-4 py-3 text-violet-200">{fa ? "مشاهده پلن‌ها" : "View plans"}</Link>
                </div>
                {data.access && <div className="mt-4 space-y-2">
                    <p className="text-sm">{fa ? "تاریخ انقضا: " : "Expires: "}{data.access.expiresAt ? new Date(data.access.expiresAt).toLocaleDateString(locale) : "—"}</p>
                    <p className="text-sm">{fa ? "ترافیک باقی‌مانده: " : "Remaining traffic: "}{data.access.unlimitedBandwidth ? (fa ? "نامحدود" : "Unlimited") : formatBytes(data.access.remainingBytes, locale)}</p>
                    {!data.access.unlimitedBandwidth && data.access.dataLimitBytes > 0 && <progress className="h-2 w-full accent-violet-500" aria-label={t("bandwidth")} max={data.access.dataLimitBytes} value={Math.min(data.access.dataLimitBytes, Math.max(0,data.access.usedBytes))}/>}
                </div>}
            </div>

            <StarterTrialCard locale={locale}/>
            <div className="mt-5 grid gap-3 sm:grid-cols-2">
                <SummaryCard icon={<Wallet className="text-cyan-400"/>} title={t("wallet")} value={summary.wallet}/>
                <SummaryCard icon={<Activity className="text-cyan-400"/>} title={t("bandwidth")} value={summary.bandwidth}/>
            </div>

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
                        buttonText={t("actions.connectNow")}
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

            {/* Connection */}

            <div className="mt-6 grid gap-4 lg:grid-cols-2">

                <div className="rounded-3xl border border-white/10 bg-white/5 p-8 backdrop-blur-xl">

                    <div className="flex items-center justify-between">

                        <h2 className="text-2xl font-bold">
                            {t("connectionInfo.title")}
                        </h2>

                        <Link
                            href="/connection"
                            className="flex items-center gap-2 text-sm font-semibold text-cyan-400 transition hover:text-cyan-300"
                        >
                            {t("actions.connect")}
                            <ArrowRight size={16}/>
                        </Link>

                    </div>

                    <div className="mt-6 space-y-5">

                        <InfoRow
                            label={t("connectionInfo.userIp")}
                            value={connection.ip}
                        />

                        <InfoRow
                            label={t("connectionInfo.primaryDns")}
                            value={connection.dns1}
                        />

                        <InfoRow
                            label={t("connectionInfo.secondaryDns")}
                            value={connection.dns2}
                        />

                        <InfoRow
                            label={t("connectionInfo.edgeServer")}
                            value={connection.edge}
                        />

                    </div>

                </div>

                <div className="rounded-3xl border border-white/10 bg-white/5 p-8 backdrop-blur-xl">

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

function SummaryCard({
                         icon,
                         title,
                         value
                     }: {
    icon: React.ReactNode;
    title: string;
    value: string;
}) {
    return (
        <div className="rounded-3xl border border-white/10 bg-white/5 p-6 backdrop-blur-xl">

            <div className="flex items-center justify-between">

                <div className="text-gray-300">
                    {title}
                </div>

                {icon}

            </div>

            <div className="mt-3 break-words text-xl font-bold text-cyan-400 sm:text-2xl">
                {value}
            </div>

        </div>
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
                group relative overflow-hidden rounded-3xl border p-6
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
                    className="text-gray-500 transition group-hover:translate-x-1 group-hover:text-cyan-400"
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
                <div className="relative mt-5 flex items-center justify-center gap-2 rounded-xl bg-cyan-400 px-4 py-3 text-sm font-bold text-black transition group-hover:bg-cyan-300">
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
        <div className="flex items-center justify-between border-b border-white/10 pb-3">

            <span className="text-gray-400">
                {label}
            </span>

            <span className="font-semibold text-white">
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
