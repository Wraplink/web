"use client";

import {
    Activity,
    CheckCircle2,
    Clipboard,
    ChevronDown,
    Globe2,
    Loader2,
    Network,
    RefreshCw,
    Route,
    ShieldCheck,
    XCircle,
} from "lucide-react";
import {
    useCallback,
    useEffect,
    useState,
} from "react";
import {useTranslations} from "next-intl";
import {z} from "zod";

import {useConnection} from "./ConnectionPanel";
import {ErrorBanner} from "./ErrorBanner";
import ActiveSessions from "./ActiveSessions";
import SessionTimeline from "./SessionTimeline";
import {
    getConnectionEvents,
    runDiagnostic,
    type ConnectionEvent,
    type ConnectionStatus,
    type DiagnosticResult,
    type DiagnosticType,
} from "@/lib/api/connection";


type ServerDiagnosticType = Exclude<DiagnosticType, "dns">;

const dnsAddress = z.union([z.ipv4(), z.ipv6()]);
const dnsTestDomain = "www.playstation.com";

type Props = {
    locale: string;
};

export default function ConnectionContent({
    locale,
}: Props) {
    const t = useTranslations("ConnectionPage");
    const {connection: liveConnection, onlineSessions, revision} = useConnection();
    const [events, setEvents] =
        useState<ConnectionEvent[]>([]);
    const [eventsCursor, setEventsCursor] =
        useState<string | null>(null);
    const [eventsLoading, setEventsLoading] = useState(true);
    const [eventsLoadingMore, setEventsLoadingMore] = useState(false);
    const [eventsError, setEventsError] = useState(false);

    const refreshEvents = useCallback(async () => {
        setEventsLoading(true);
        try {
            const page = await getConnectionEvents();
            setEvents(page.events);
            setEventsCursor(page.nextCursor ?? null);
            setEventsError(false);
        } catch (err) {
            console.error("Failed to load connection events:", err);
            setEventsError(true);
        } finally {
            setEventsLoading(false);
        }
    }, []);

    const loadMoreEvents = async () => {
        if (!eventsCursor || eventsLoading || eventsLoadingMore) return;
        setEventsLoadingMore(true);
        try {
            const page = await getConnectionEvents(eventsCursor);
            setEvents((current) => {
                const existing = new Set(current.map((event) => event.id));
                return [...current, ...page.events.filter((event) => !existing.has(event.id))];
            });
            setEventsCursor(page.nextCursor ?? null);
            setEventsError(false);
        } catch (err) {
            console.error("Failed to load more connection events:", err);
            setEventsError(true);
        } finally {
            setEventsLoadingMore(false);
        }
    };

    useEffect(() => {
        const timer = window.setTimeout(() => void refreshEvents(), 0);
        return () => window.clearTimeout(timer);
    }, [refreshEvents, revision]);

    return (
        <>
                <SessionTimeline locale={locale} current={onlineSessions}/>
                <ActiveSessions locale={locale} count={onlineSessions}/>

                {liveConnection && (
                    <>
                        {/* Connection details sourced from the account's network access. */}
                        <section className="mt-6">
                            <SectionHeader
                                icon={<Globe2 className="h-5 w-5"/>}
                                title={t("connectionDetails.title")}
                            />
                            <div className="mt-4 grid gap-4 sm:grid-cols-3">
                                <InfoCard
                                    icon={<ShieldCheck className="h-5 w-5"/>}
                                    label={t("connectionDetails.plan")}
                                    value={liveConnection.planCode}
                                />
                                <InfoCard
                                    icon={<Activity className="h-5 w-5"/>}
                                    label={t("connectionDetails.remainingData")}
                                    value={liveConnection.unlimitedBandwidth ? t("overview.unlimited") : formatConnectionBytes(liveConnection.remainingBytes, locale)}
                                />
                                <InfoCard
                                    icon={<RefreshCw className="h-5 w-5"/>}
                                    label={t("connectionDetails.expiresAt")}
                                    value={formatConnectionExpiry(liveConnection.expiresAt, locale)}
                                />
                            </div>
                        </section>
                                {liveConnection.connected && liveConnection.mode !== "proxy" && (
                                    <div className="mt-4 flex flex-wrap justify-center gap-2 lg:justify-start">
                                        {(["dnsReady", "agentReady", "sniReady", "routeReady"] as const).map((field) => (
                                            <span key={field} className={`rounded-lg px-2 py-1 text-xs ${liveConnection[field]
                                                ? "bg-emerald-500/10 text-(--connection-success)"
                                                : "bg-amber-500/10 text-(--connection-warning)"}`}>
                                                {t(`overview.readiness.${field}`)} · {t(liveConnection[field] ? "readiness.available" : "readiness.unavailable")}
                                            </span>
                                        ))}
                                    </div>
                                )}
                        <Diagnostics key={JSON.stringify([revision, liveConnection.mode, liveConnection.clientIp])} liveConnection={liveConnection}/>
                    </>
                )}

                {/* Events */}
                <section className="mt-8">
                    <SectionHeader
                        icon={
                            <RefreshCw className="h-5 w-5"/>
                        }
                        title={t(
                            "events.title"
                        )}
                    />

                    {eventsLoading && events.length === 0 ? (
                        <div className="mt-4 rounded-2xl border border-border bg-card p-8 text-center text-sm text-muted-foreground">
                            {t("events.loading")}
                        </div>
                    ) : events.length === 0 && !eventsError ? (
                        <div className="mt-4 rounded-2xl border border-border bg-card p-8 text-center text-sm text-muted-foreground">
                            {t(
                                "events.empty"
                            )}
                        </div>
                    ) : (
                        <ol className="mt-4 space-y-3 border-s border-border ms-3 ps-5">
                            {events.map(
                                (event) => (
                                    <EventCard
                                        key={
                                            event.id
                                        }
                                        event={
                                            event
                                        }
                                        locale={locale}
                                    />
                                )
                            )}
                        </ol>
                    )}
                    {eventsError && (
                        <div className="mt-3 flex items-center justify-between gap-3 rounded-2xl border border-yellow-400/20 bg-yellow-400/5 px-5 py-3 text-sm text-(--connection-warning)">
                            <span>{t("events.loadError")}</span>
                            <button type="button" onClick={() => void refreshEvents()} className="rounded-lg border border-yellow-400/30 px-3 py-1 hover:bg-yellow-400/10">
                                {t("events.retry")}
                            </button>
                        </div>
                    )}
                    {eventsCursor && !eventsLoading && (
                        <div className="mt-4 flex justify-center">
                            <button type="button" onClick={() => void loadMoreEvents()} disabled={eventsLoadingMore} className="rounded-xl border border-border bg-muted px-5 py-2 text-sm text-foreground hover:bg-white/10 disabled:opacity-50">
                                {eventsLoadingMore ? t("events.loading") : t("events.loadMore")}
                            </button>
                        </div>
                    )}
                </section>
        </>
    );
}

/* -------------------------------------------------------------------------- */
/* Section header                                                              */
/* -------------------------------------------------------------------------- */

function SectionHeader({
    icon,
    title,
}: {
    icon: React.ReactNode;
    title: string;
}) {
    return (
        <div className="flex items-center gap-3">
            <div className="rounded-lg border border-cyan-400/20 bg-cyan-400/10 p-2 text-cyan-400">
                {icon}
            </div>

            <h2 className="text-lg font-semibold">
                {title}
            </h2>
        </div>
    );
}

/* -------------------------------------------------------------------------- */
/* Diagnostic card                                                            */
/* -------------------------------------------------------------------------- */

function Diagnostics({liveConnection}: {liveConnection: ConnectionStatus}) {
    const t = useTranslations("ConnectionPage");
    const [error, setError] = useState<string | null>(null);
    const [diagnosticLoading, setDiagnosticLoading] =
        useState<ServerDiagnosticType | null>(null);

    const [diagnosticResults, setDiagnosticResults] =
        useState<
            Partial<Record<ServerDiagnosticType, DiagnosticResult>>
        >({});

    const [dnsTestServer, secondaryDnsTestServer] = liveConnection.connected
        ? [liveConnection.primaryDns, liveConnection.secondaryDns]
            .map((address) => address.trim())
            .filter((address, index, addresses) =>
                addresses.indexOf(address) === index && dnsAddress.safeParse(address).success)
        : [];

    const handleDiagnostic = async (
        type: ServerDiagnosticType
    ) => {
        try {
            setDiagnosticLoading(type);
            setError(null);

            const result =
                await runDiagnostic(type);

            setDiagnosticResults(
                (current) => ({
                    ...current,
                    [type]: result,
                })
            );
        } catch (err) {
            console.error(
                `Diagnostic failed: ${type}`,
                err
            );

            setError(
                t("errors.diagnosticFailed")
            );
        } finally {
            setDiagnosticLoading(null);
        }
    };

    return (
        <>
            {error && <ErrorBanner message={error} onClose={() => setError(null)}/>}
            {/* Diagnostics */}
            <details id="connection-diagnostics" className="group mt-8 scroll-mt-24 rounded-2xl border border-border bg-card p-4 sm:p-5">
                <summary className="flex min-h-11 cursor-pointer list-none items-center gap-3 rounded-lg font-semibold focus-visible:outline-2 focus-visible:outline-violet-500">
                    <ShieldCheck className="size-5 text-(--connection-cyan)" aria-hidden="true"/>
                    {t("diagnostics.title")}
                    <ChevronDown className="ms-auto size-5 motion-safe:transition-transform group-open:rotate-180" aria-hidden="true"/>
                </summary>
                <p className="mt-3 text-sm text-muted-foreground">
                    {t("diagnostics.scopeNote")}
                </p>

                <div className={liveConnection.mode === "proxy" ? "mt-4 grid gap-4 md:grid-cols-2" : "mt-4 grid gap-4 md:grid-cols-3"}>
                    <DiagnosticCard
                        type="ping"
                        icon={
                            <Activity className="h-5 w-5"/>
                        }
                        title={t(
                            "diagnostics.ping.title"
                        )}
                        description={t(
                            "diagnostics.ping.description"
                        )}
                        result={
                            diagnosticResults
                                .ping
                        }
                        loading={
                            diagnosticLoading ===
                            "ping"
                        }
                        onRun={
                            handleDiagnostic
                        }
                        runLabel={t("diagnostics.run")}
                        runningLabel={t("diagnostics.running")}
                    />

                    {liveConnection.mode !== "proxy" && <DnsTestCard
                        key={dnsTestServer}
                        server={dnsTestServer}
                        secondaryServer={secondaryDnsTestServer}
                    />}

                    <DiagnosticCard
                        type="route"
                        icon={
                            <Route className="h-5 w-5"/>
                        }
                        title={t(
                            "diagnostics.route.title"
                        )}
                        description={t(
                            "diagnostics.route.description"
                        )}
                        result={
                            diagnosticResults
                                .route
                        }
                        loading={
                            diagnosticLoading ===
                            "route"
                        }
                        onRun={
                            handleDiagnostic
                        }
                        runLabel={t("diagnostics.run")}
                        runningLabel={t("diagnostics.running")}
                    />
                </div>
            </details>
        </>
    );
}

function DnsTestCard({
    server,
    secondaryServer,
}: {
    server?: string;
    secondaryServer?: string;
}) {
    const t = useTranslations("ConnectionPage.diagnostics.dns");
    const [copyStatus, setCopyStatus] = useState<{command: string; result: "copied" | "copyFailed"} | null>(null);
    const commands = server ? [
        {label: "Windows PowerShell", command: `Resolve-DnsName ${dnsTestDomain}. -Server ${server} -Type A -DnsOnly`},
        {label: "macOS / Linux", command: `dig @${server} ${dnsTestDomain}. A`},
    ] : [];

    const copyCommand = async (command: string) => {
        try {
            await navigator.clipboard.writeText(command);
            setCopyStatus({command, result: "copied"});
        } catch {
            setCopyStatus({command, result: "copyFailed"});
        }
    };

    return (
        <div className="rounded-2xl border border-border bg-card p-4 sm:p-5">
            <div className="flex items-start gap-3">
                <div className="rounded-xl border border-cyan-400/20 bg-cyan-400/10 p-3 text-cyan-400">
                    <Network aria-hidden="true" className="h-5 w-5"/>
                </div>
                <div className="min-w-0 flex-1">
                    <h3 className="font-semibold">{t("title")}</h3>
                    <p className="mt-1 text-sm leading-6 text-foreground">
                        {t("description", {domain: dnsTestDomain})}
                    </p>
                </div>
            </div>

            {server ? (
                <>
                    <div className="mt-4 space-y-3">
                        {commands.map(({label, command}) => (
                            <div key={label} className="min-w-0 rounded-xl border border-border bg-muted p-3">
                                <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
                                    <p className="text-sm font-medium"><bdi dir="ltr">{label}</bdi></p>
                                    <button
                                        type="button"
                                        onClick={() => void copyCommand(command)}
                                        aria-label={t("copyFor", {platform: label})}
                                        className="inline-flex min-h-11 items-center gap-2 rounded-lg border border-white/20 px-3 text-sm hover:border-cyan-400/60 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-cyan-400"
                                    >
                                        <Clipboard aria-hidden="true" className="h-4 w-4"/>
                                        {t("copy")}
                                    </button>
                                </div>
                                <code dir="ltr" className="mt-2 block select-all rounded-lg bg-black/25 p-3 text-left text-xs leading-relaxed text-foreground wrap-anywhere">
                                    {command}
                                </code>
                                <div role="status" aria-atomic="true" className="text-sm text-foreground">
                                    {copyStatus?.command === command && <p className="mt-2">{t(copyStatus.result)}</p>}
                                </div>
                            </div>
                        ))}
                    </div>
                    <p className="mt-4 text-sm leading-6 text-foreground">{t("mobile")}</p>
                    <details className="mt-3 text-sm text-muted-foreground">
                        <summary className="min-h-11 cursor-pointer rounded-lg border border-border px-3 py-3 font-medium text-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-cyan-400">{t("console.title")}</summary>
                        <dl className="mt-2 space-y-1">
                            <div className="flex flex-wrap gap-x-2">
                                <dt>{t("console.primary")}</dt>
                                <dd><bdi dir="ltr">{server}</bdi></dd>
                            </div>
                            {secondaryServer && (
                                <div className="flex flex-wrap gap-x-2">
                                    <dt>{t("console.secondary")}</dt>
                                    <dd><bdi dir="ltr">{secondaryServer}</bdi></dd>
                                </div>
                            )}
                        </dl>
                        <h4 className="mt-3 font-medium text-foreground">PS4</h4>
                        <p className="mt-1">{t("console.ps4")}</p>
                        <h4 className="mt-3 font-medium text-foreground">PS5</h4>
                        <p className="mt-1">{t("console.ps5")}</p>
                        <p className="mt-2">{t("console.test")}</p>
                    </details>
                </>
            ) : (
                <p className="mt-4 text-sm text-muted-foreground">{t("unavailable")}</p>
            )}
        </div>
    );
}

function DiagnosticCard({
    type,
    icon,
    title,
    description,
    result,
    loading,
    onRun,
    runLabel,
    runningLabel,
}: {
    type: ServerDiagnosticType;
    icon: React.ReactNode;
    title: string;
    description: string;
    result?: DiagnosticResult;
    loading: boolean;
    onRun: (
        type: ServerDiagnosticType
    ) => void;
    runLabel: string;
    runningLabel: string;
}) {
    return (
        <div className="rounded-2xl border border-border bg-card p-5">
            <div className="flex items-start gap-4">
                <div className="rounded-xl border border-cyan-400/20 bg-cyan-400/10 p-3 text-cyan-400">
                    {icon}
                </div>

                <div className="min-w-0 flex-1">
                    <h3 className="font-semibold">
                        {title}
                    </h3>

                    <p className="mt-1 text-sm leading-6 text-muted-foreground">
                        {description}
                    </p>
                </div>
            </div>

            {result && (
                <div className="mt-4 flex items-center gap-2 rounded-xl border border-border bg-muted/40 px-3 py-2">
                    {result.success ? (
                        <CheckCircle2 className="h-4 w-4 text-cyan-400"/>
                    ) : (
                        <XCircle className="h-4 w-4 text-red-400"/>
                    )}

                    <div className="min-w-0 text-sm text-muted-foreground">
                        <p className="break-words">{result.value}</p>
                        {typeof result.latency === "number" && result.success && (
                            <p className="mt-1 text-xs text-muted-foreground">
                                {result.latency.toFixed(1)} ms
                            </p>
                        )}
                    </div>
                </div>
            )}

            <button
                type="button"
                disabled={loading}
                onClick={() => onRun(type)}
                className="mt-4 flex w-full items-center justify-center gap-2 rounded-xl border border-border bg-muted px-4 py-2.5 text-sm font-medium transition hover:border-cyan-400/30 hover:bg-cyan-400/5 disabled:cursor-not-allowed disabled:opacity-50"
            >
                {loading ? (
                    <>
                        <Loader2 className="h-4 w-4 motion-safe:animate-spin"/>
                        {runningLabel}
                    </>
                ) : (
                    <>
                        <RefreshCw className="h-4 w-4"/>
                        {runLabel}
                    </>
                )}
            </button>
        </div>
    );
}

/* -------------------------------------------------------------------------- */
/* Info card                                                                   */
/* -------------------------------------------------------------------------- */

function InfoCard({
    icon,
    label,
    value,
}: {
    icon: React.ReactNode;
    label: string;
    value: string;
}) {
    return (
        <div className="rounded-2xl border border-border bg-card p-5">
            <div className="mb-4 flex items-center gap-3">
                <div className="rounded-lg bg-muted p-2 text-cyan-400">
                    {icon}
                </div>

                <span className="text-sm text-muted-foreground">
                    {label}
                </span>
            </div>

            <p className="truncate text-lg font-semibold">
                {value}
            </p>
        </div>
    );
}

/* -------------------------------------------------------------------------- */
/* Event card                                                                  */
/* -------------------------------------------------------------------------- */

function EventCard({
    event,
    locale,
}: {
    event: ConnectionEvent;
    locale: string;
}) {
    const t = useTranslations("ConnectionPage.events");
    const titleKey = {
        "Connection activated": "activated",
        "Connection disconnected": "disconnected",
        "Connection mode changed to gaming": "gaming",
        "Connection mode changed to developer": "developer",
    } as const;
    const eventTitle = Object.hasOwn(titleKey, event.title) ? t(`titles.${titleKey[event.title as keyof typeof titleKey]}`) : event.title;
    const Icon = event.type === "success" ? CheckCircle2 : event.type === "warning" ? XCircle : Activity;
    const color = event.type === "success" ? "text-(--connection-success)"
        : event.type === "warning" ? "text-(--connection-warning)" : "text-muted-foreground";

    return (
        <li className="relative rounded-2xl border border-border bg-card px-4 py-3">
            <span className={`absolute -start-9 top-3 grid size-7 place-items-center rounded-full border border-border bg-card ${color}`}>
                <Icon className="size-4" aria-hidden="true"/>
            </span>
            <div className="flex flex-wrap items-baseline justify-between gap-2">
                <p className="break-words text-sm font-medium">{eventTitle}</p>
                <span className={`text-xs ${color}`}>{t(`states.${event.type}`)}</span>
            </div>
            <time className="mt-1 block text-xs text-muted-foreground" dateTime={event.time}>
                {formatConnectionEventTime(event.time, locale)}
            </time>
        </li>
    );
}

function formatConnectionEventTime(value: string, locale: string): string {
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) return "-";
    return new Intl.DateTimeFormat(locale === "fa" ? "fa-IR" : "en-US", {
        dateStyle: "medium",
        timeStyle: "short",
    }).format(date);
}

function formatConnectionBytes(value: number | null, locale: string): string {
    if (value === null || !Number.isFinite(value) || value < 0) return "-";
    if (value === 0) return "0 B";
    const unit = Math.min(Math.floor(Math.log(value) / Math.log(1024)), 4);
    const units = ["B", "KB", "MB", "GB", "TB"];
    return new Intl.NumberFormat(locale === "fa" ? "fa-IR" : "en-US", {
        maximumFractionDigits: unit === 0 ? 0 : 2,
    }).format(value / 1024 ** unit) + " " + units[unit];
}

function formatConnectionExpiry(value: string | null, locale: string): string {
    if (!value) return "-";
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) return "-";
    return new Intl.DateTimeFormat(locale === "fa" ? "fa-IR" : "en-US", {
        dateStyle: "medium",
        timeStyle: "short",
    }).format(date);
}
