"use client";

import {
    Wallet,
    CalendarDays,
    Infinity as InfinityIcon,
    LifeBuoy,
    ReceiptText,
    Activity,
    ArrowRight,
} from "lucide-react";

import {useTranslations} from "next-intl";
import {useEffect, useEffectEvent, useState} from "react";
import {getDashboardSummary, type DashboardSummary} from "@/lib/api/dashboard";
import {useConnection} from "@/components/connection/ConnectionPanel";
import {Link} from "@/i18n/navigation";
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
    const fa = locale === "fa";
    const {revision, connection} = useConnection();
    const refreshDelay = useEffectEvent(() => connection?.mode === "proxy" ? 5000 : 30_000);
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
                    timer = setTimeout(refresh, refreshDelay());
                }
            }
        };
        const onVisible = () => {
            if (document.visibilityState === "visible") void refresh();
        };
        timer = setTimeout(refresh, 0);
        window.addEventListener("focus", onVisible);
        document.addEventListener("visibilitychange", onVisible);
        return () => {
            active = false;
            clearTimeout(timer);
            window.removeEventListener("focus", onVisible);
            document.removeEventListener("visibilitychange", onVisible);
        };
    }, [reloadKey, revision]);

    if (loading) {
        return <section className="mx-auto max-w-7xl px-6 py-12 text-white/60">{t("loading")}</section>;
    }
    if (!data) {
        return (
            <section className="min-w-0">
                <p className="text-red-300">{t("loadError")}</p>
                <button type="button" onClick={() => setReloadKey((value) => value + 1)} className="mt-4 rounded-xl bg-cyan-400 px-5 py-2 font-semibold text-black">
                    {t("retry")}
                </button>
            </section>
        );
    }

    const summary = {
        wallet: formatMoney(data.wallet.balanceMinor, data.wallet.currency, locale),
        plan: data.access?.planCode ?? t("noPlan"),
        bandwidth: data.access
            ? `${formatBytes(data.access.usedBytes, locale)} / ${data.access.unlimitedBandwidth ? (t("live.unlimited")) : formatBytes(data.access.dataLimitBytes, locale)}`
            : "-",
    };
    const payments = data.recentPayments;

    return (
        <section className="min-w-0">

            {error && <p role="status" className="mb-4 text-amber-300">{t("live.refreshFailed")}</p>}
            <div className="mb-5 grid gap-3 md:grid-cols-3">
                <section className="flex min-w-0 flex-col rounded-3xl border border-violet-400/25 bg-gradient-to-br from-violet-500/15 to-transparent p-5">
                    <h2 className="flex items-center gap-2 font-semibold"><CalendarDays className="size-5 text-violet-400"/>{t("currentPlan")}</h2>
                    <div className="my-5 flex flex-1 flex-wrap items-center gap-3">
                        <svg viewBox="0 0 120 120" className="size-24 shrink-0 drop-shadow-lg" aria-hidden="true">
                            <rect x="15" y="24" width="85" height="80" rx="14" fill="#ddd6fe"/>
                            <path d="M15 42V38Q15 24 29 24H86Q100 24 100 38V42Z" fill="#8b5cf6"/>
                            <path d="M36 15V33M78 15V33" stroke="#c4b5fd" strokeWidth="9" strokeLinecap="round"/>
                            {[0,1,2,3,4,5].map(i=><rect key={i} x={29+i%3*21} y={53+Math.floor(i/3)*18} width="14" height="11" rx="3" fill="#a78bfa"/>)}
                            <circle cx="92" cy="91" r="21" fill="#7c3aed"/><path d="M81 91L89 99L103 82" fill="none" stroke="white" strokeWidth="5" strokeLinecap="round" strokeLinejoin="round"/>
                        </svg>
                        <div className="min-w-0 flex-1"><p className="break-words text-2xl font-bold">{summary.plan}</p><p className="mt-2 text-sm opacity-80">{t("live.expires")}{data.access?.expiresAt ? new Date(data.access.expiresAt).toLocaleDateString(locale) : "—"}</p>{data.access?.unlimitedBandwidth && <p className="mt-2 text-sm font-semibold text-emerald-500">{t("live.unlimited")}</p>}</div>
                    </div>
                    <Link href="/user/market" locale={locale} className="mt-auto flex min-h-11 items-center justify-center gap-2 rounded-xl border border-violet-400/50 bg-violet-500/10 px-3 text-sm font-semibold text-violet-500 hover:bg-violet-500/20">{t("live.viewPlans")}<ArrowRight className="size-4 rtl:rotate-180"/></Link>
                </section>
                <section className="flex min-w-0 flex-col rounded-3xl border border-cyan-400/25 bg-gradient-to-br from-cyan-500/15 to-transparent p-5">
                    <h2 className="flex items-center gap-2 font-semibold"><Wallet className="size-5 text-cyan-500"/>{t("wallet")}</h2>
                    <div className="my-5 flex flex-1 flex-wrap items-center gap-3">
                        <svg viewBox="0 0 120 120" className="size-24 shrink-0 drop-shadow-lg" aria-hidden="true">
                            <rect x="25" y="17" width="70" height="47" rx="8" fill="#22d3ee" transform="rotate(-15 60 40)"/>
                            <rect x="10" y="38" width="95" height="65" rx="15" fill="#0369a1" stroke="#22d3ee" strokeWidth="2"/>
                            <rect x="74" y="57" width="36" height="25" rx="7" fill="#0891b2"/><circle cx="85" cy="69" r="4" fill="#cffafe"/>
                            <ellipse cx="92" cy="105" rx="22" ry="9" fill="#d97706"/><ellipse cx="92" cy="99" rx="22" ry="9" fill="#fbbf24"/><ellipse cx="92" cy="93" rx="22" ry="9" fill="#fde68a"/>
                        </svg>
                        <p className="min-w-0 flex-1 break-words text-2xl font-bold text-cyan-500">{summary.wallet}</p>
                    </div>
                    <Link href="/wallet" locale={locale} className="mt-auto flex min-h-11 items-center justify-center gap-2 rounded-xl border border-cyan-500/40 bg-cyan-500/10 px-3 text-sm font-semibold text-cyan-500 hover:bg-cyan-500/20">{t("actions.wallet")}<ArrowRight className="size-4 rtl:rotate-180"/></Link>
                </section>
                <section className="min-w-0 rounded-3xl border border-emerald-400/25 bg-gradient-to-br from-emerald-500/10 to-transparent p-5">
                    <h2 className="flex items-center gap-2 font-semibold"><Activity className="size-5 text-emerald-500" aria-hidden="true"/>{t("bandwidth")}</h2>
                    <div className="relative mx-auto mt-4 w-full max-w-56">
                        <svg viewBox="0 0 200 112" className="w-full" aria-hidden="true">
                            <defs><linearGradient id="dashboard-bandwidth-gradient"><stop offset="0" stopColor="#34d399"/><stop offset="1" stopColor="#06b6d4"/></linearGradient></defs>
                            <path d="M16 100 A84 84 0 0 1 184 100" fill="none" stroke="currentColor" strokeOpacity=".12" strokeWidth="13" strokeLinecap="round"/>
                            {data.access?.unlimitedBandwidth ? <path d="M16 100 A84 84 0 0 1 184 100" fill="none" stroke="url(#dashboard-bandwidth-gradient)" strokeWidth="13" strokeLinecap="round" strokeOpacity=".65"/> : data.access && data.access.dataLimitBytes > 0 && data.access.usedBytes > 0 ? <path d="M16 100 A84 84 0 0 1 184 100" fill="none" stroke="url(#dashboard-bandwidth-gradient)" strokeWidth="13" strokeLinecap="round" pathLength="100" strokeDasharray={Math.min(100, Math.max(0, data.access.usedBytes / data.access.dataLimitBytes * 100)) + " 100"} className="motion-safe:transition-all motion-safe:duration-700"/> : null}
                        </svg>
                        <div className="absolute inset-x-0 bottom-0 flex flex-col items-center">
                            {data.access?.unlimitedBandwidth ? <InfinityIcon className="size-9 text-cyan-500" aria-hidden="true"/> : <span className="text-xl font-bold">{data.access && data.access.dataLimitBytes > 0 ? new Intl.NumberFormat(locale,{style:"percent",maximumFractionDigits:0}).format(Math.min(1,Math.max(0,data.access.usedBytes/data.access.dataLimitBytes))) : "—"}</span>}
                            <p className="text-lg font-bold" dir="ltr">{data.access ? formatBytes(data.access.usedBytes,locale) : "—"}</p>
                        </div>
                    </div>
                    <div className="mt-3 text-center">
                        {data.access?.unlimitedBandwidth ? <span className="inline-block rounded-full bg-emerald-500/10 px-3 py-1 text-sm font-semibold text-emerald-500">{t("live.unlimited")}</span> : <p className="text-sm opacity-80">{summary.bandwidth}</p>}
                        {data.access && <p className="mt-2 text-sm opacity-80">{t("live.remainingTraffic")}{data.access.unlimitedBandwidth ? t("live.unlimited") : formatBytes(data.access.remainingBytes,locale)}</p>}
                    </div>
                </section>
            </div>

            <StarterTrialCard locale={locale}/>

            <section className="mt-6 rounded-3xl border border-white/10 bg-white/5 p-4 sm:p-5" aria-labelledby="quick-actions-heading">
                <h2 id="quick-actions-heading" className="mb-3 text-lg font-bold">{t("quickActions")}</h2>
                <div className="grid gap-3 sm:grid-cols-2">
                    <ActionCard icon={<LifeBuoy className="size-5"/>} title={t("actions.ticket")} description={fa ? "دریافت راهنمایی و پیگیری درخواست‌ها" : "Get help and follow your requests"} href="/support" locale={locale}/>
                    <a href="#recent-payments" className={shortcutClass}>
                        <span className="grid size-11 shrink-0 place-items-center rounded-xl bg-violet-500/10 text-violet-500"><ReceiptText className="size-5" aria-hidden="true"/></span>
                        <span className="min-w-0 flex-1"><span className="block font-semibold">{t("recentPayments")}</span><span className="mt-1 block text-xs opacity-70">{fa ? "مشاهده آخرین پرداخت‌ها" : "Review your latest payments"}</span></span>
                        <ArrowRight className="size-4 shrink-0 opacity-60 rtl:rotate-180" aria-hidden="true"/>
                    </a>
                </div>
            </section>

            {/* Recent payments */}

            <div id="recent-payments" className="mt-6 scroll-mt-24">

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

const shortcutClass = "group flex min-h-20 min-w-0 items-center gap-3 rounded-2xl border border-white/10 bg-white/5 p-3 transition-colors hover:border-cyan-400/40 hover:bg-cyan-500/10 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-cyan-500";

function ActionCard({icon, title, description, href, locale}: {
    icon: React.ReactNode;
    title: string;
    description: string;
    href: string;
    locale: string;
}) {
    return (
        <Link href={href} locale={locale} className={shortcutClass}>
            <span className="grid size-11 shrink-0 place-items-center rounded-xl bg-cyan-500/10 text-cyan-500" aria-hidden="true">{icon}</span>
            <span className="min-w-0 flex-1"><span className="block font-semibold">{title}</span><span className="mt-1 block text-xs opacity-70">{description}</span></span>
            <ArrowRight className="size-4 shrink-0 opacity-60 rtl:rotate-180" aria-hidden="true"/>
        </Link>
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
