"use client";

import {
    Activity,
    CheckCircle2,
    Clipboard,
    ChevronDown,
    Cloud,
    Globe2,
    Loader2,
    Network,
    Power,
    RefreshCw,
    Route,
    ShieldCheck,
    Wifi,
    XCircle,
    Zap,
} from "lucide-react";
import {
    useCallback,
    useEffect,
    useState,
} from "react";
import {useTranslations} from "next-intl";
import {z} from "zod";

import {getUserSessionStatus, streamUserSessionStatus, type UserSessionStatus} from "@/lib/api/dashboard";
import {startSessionLifecycle} from "@/lib/api/session-lifecycle";
import ConnectionIpDialog from "./ConnectionIpDialog";
import ConfirmConnectionIpDialog from "./ConfirmConnectionIpDialog";
import ActiveSessions from "./ActiveSessions";
import ProxyConnection from "./ProxyConnection";
import SessionTimeline from "./SessionTimeline";
import {getConnectionState} from "./session-presentation";

import {
    connect,
    ConnectionActivationError,
    createConnectionIpApproval,
    type ConnectionIpApproval,
    disconnect,
    getConnectionEvents,
    getConnectionStatus,
    runDiagnostic,
    updateConnectionMode,
    type ConnectionEvent,
    type ConnectionMode,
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
    const [sessionStatus, setSessionStatus] = useState<UserSessionStatus | null>(null);
    useEffect(() => startSessionLifecycle({
        stream: streamUserSessionStatus,
        poll: getUserSessionStatus,
        onStatus: setSessionStatus,
        onDisconnect: () => { setSessionStatus(null); },
    }), []);


    const [connection, setConnection] =
        useState<ConnectionStatus | null>(null);

    const [events, setEvents] =
        useState<ConnectionEvent[]>([]);
    const [eventsCursor, setEventsCursor] =
        useState<string | null>(null);
    const [eventsLoading, setEventsLoading] = useState(true);
    const [eventsLoadingMore, setEventsLoadingMore] = useState(false);
    const [eventsError, setEventsError] = useState(false);

    const [loading, setLoading] =
        useState(true);

    const [connectionLoading, setConnectionLoading] =
        useState(false);

    const [transition, setTransition] = useState<"connecting" | "disconnecting" | null>(null);

    const [error, setError] =
        useState<string | null>(null);
    const [connectErrorCode, setConnectErrorCode] = useState<string | null>(null);
    const [ipDialogOpen, setIpDialogOpen] = useState(false);
    const [ipApproval, setIpApproval] = useState<ConnectionIpApproval | null>(null);
    const [ipDialogError, setIpDialogError] = useState<string | null>(null);

    const [diagnosticLoading, setDiagnosticLoading] =
        useState<ServerDiagnosticType | null>(null);

    const [diagnosticResults, setDiagnosticResults] =
        useState<
            Partial<Record<ServerDiagnosticType, DiagnosticResult>>
        >({});

    const [modeLoading, setModeLoading] =
        useState(false);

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

    const loadConnection = useCallback(async () => {
        try {
            setLoading(true);
            setError(null);
            setConnectErrorCode(null);

            // Fetch independently; event history must not delay connection status.
            void refreshEvents();
            const connectionStatus = await getConnectionStatus();
            setConnection(connectionStatus);
        } catch (err) {
            console.error(
                "Failed to load connection:",
                err
            );

            // Do not retain a previously successful state after a failed refresh.
            setConnection(null);
            setDiagnosticResults({});
            setError(
                t("errors.loadFailed")
            );
        } finally {
            setLoading(false);
        }
    }, [refreshEvents, t]);

    useEffect(() => {
        const timer = window.setTimeout(() => void loadConnection(), 0);
        return () => window.clearTimeout(timer);
    }, [loadConnection]);

    useEffect(() => {
        if (connection?.mode !== "proxy" || transition || modeLoading) return;
        let current = true;
        const timer = window.setInterval(() => {
            void getConnectionStatus().then((status) => {
                if (current) setConnection(status);
            }).catch(() => undefined);
        }, 5000);
        return () => {
            current = false;
            window.clearInterval(timer);
        };
    }, [connection?.mode, transition, modeLoading]);

    const liveConnection = connection;
    const onlineSessions = sessionStatus?.onlineSessions ?? null;
    const overviewState = getConnectionState(connection, onlineSessions, transition);
    const [dnsTestServer, secondaryDnsTestServer] = liveConnection?.connected
        ? [liveConnection.primaryDns, liveConnection.secondaryDns]
            .map((address) => address.trim())
            .filter((address, index, addresses) =>
                addresses.indexOf(address) === index && dnsAddress.safeParse(address).success)
        : [];

    const handlePowerClick = () => {
        if (!connection || connectionLoading) return;
        if (connection.connected || connection.mode === "proxy") {
            void changeConnection();
        } else {
            setError(null);
            setConnectErrorCode(null);
            setIpDialogError(null);
            setIpApproval(null);
            setIpDialogOpen(true);
        }
    };

    const changeConnection = async (clientIp?: string) => {
        if (!connection || connectionLoading) return;

        try {
            setConnectionLoading(true);
            setTransition(connection.connected ? "disconnecting" : "connecting");
            setError(null);
            setConnectErrorCode(null);
            setIpDialogError(null);
            setIpApproval(null);

            if (connection.connected) {
                await disconnect();
                // Never retain assigned DNS addresses after disconnection,
                // including while the follow-up status request is in flight.
                setConnection((current) =>
                    current
                        ? {
                            ...current,
                            connected: false,
                            dnsReady: false,
                            agentReady: false,
                            sniReady: false,
                            routeReady: false,
                            readinessReason: "ACCESS_NOT_ACTIVE",
                            primaryDns: "-",
                            secondaryDns: "-",
                            edge: "-",
                        }
                        : current
                );
                setDiagnosticResults({});
            } else {
                await connect(clientIp);
                setIpDialogOpen(false);
            }

            // Fresh backend selection on each connect and disconnect.
            const updated = await getConnectionStatus();
            setConnection(updated);
            void refreshEvents();
        } catch (err) {
            if (err instanceof ConnectionActivationError) {
                switch (err.code) {
                    case "INVALID_CLIENT_IP":
                        setIpDialogError(t("ipDialog.invalidIp"));
                        return;
                    case "CLIENT_IP_MISMATCH":
                    case "PUBLIC_IP_REQUIRED":
                    case "PUBLIC_IPV4_REQUIRED":
                        if (!clientIp) {
                            if (connection.mode === "proxy") setError(t("ipDialog.publicIpRequired"));
                            else setIpDialogError(t("ipDialog.publicIpRequired"));
                            return;
                        }
                        try {
                            setIpApproval(await createConnectionIpApproval(clientIp));
                        } catch (approvalError) {
                            setIpDialogError(t(approvalError instanceof ConnectionActivationError && approvalError.code === "INVALID_CLIENT_IP"
                                ? "ipDialog.invalidIp"
                                : "ipDialog.approvalFailed"));
                        }
                        return;
                    case "CLIENT_IP_IN_USE":
                        if (connection.mode === "proxy") {
                            setError(t("errors.ipInUse"));
                        } else {
                            setIpDialogError(t("errors.ipInUse"));
                        }
                        return;
                    case "PROXY_UNAVAILABLE":
                        setError(t("proxy.unavailable"));
                        return;
                    case "NO_USABLE_SUBSCRIPTION":
                        setIpDialogOpen(false);
                        setConnectErrorCode(err.code);
                        setError(t("errors.noUsableSubscription"));
                        return;
                }
            }

            console.error("Failed to change connection state:", err);
            // A failed status refresh can follow a successful mutation.
            setIpDialogOpen(false);
            setConnection(null);
            setDiagnosticResults({});
            setConnectErrorCode("CONNECTION_FAILED");
            setError(t("errors.connectionFailedDetailed"));
        } finally {
            setConnectionLoading(false);
            setTransition(null);
        }
    };

    const checkIpApproval = async () => {
        if (!ipApproval || connectionLoading) return;
        setConnectionLoading(true);
        setIpDialogError(null);
        try {
            const updated = await getConnectionStatus();
            if (updated.connected && updated.clientIp === ipApproval.clientIp) {
                setConnection(updated);
                setIpDialogOpen(false);
                void refreshEvents();
            } else {
                setIpDialogError(t(Date.parse(ipApproval.expiresAt) <= Date.now()
                    ? "ipDialog.approvalExpired"
                    : "ipDialog.approvalPending"));
            }
        } catch {
            setIpDialogError(t("ipDialog.approvalCheckFailed"));
        } finally {
            setConnectionLoading(false);
        }
    };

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

    const handleModeChange = async (
        mode: ConnectionMode
    ) => {
        if (!connection) {
            return;
        }

        const previousMode =
            connection.mode;

        try {
            setModeLoading(true);
            setError(null);

            // Optimistic update.
            setConnection(
                (current) =>
                    current
                        ? {
                            ...current,
                            mode,
                        }
                        : current
            );

            await updateConnectionMode(mode);
            if (mode === "proxy" || previousMode === "proxy") {
                setConnection(await getConnectionStatus());
            }
            void refreshEvents();
        } catch (err) {
            console.error(
                "Failed to update connection mode:",
                err
            );

            // Rollback.
            setConnection(
                (current) =>
                    current
                        ? {
                            ...current,
                            mode: previousMode,
                        }
                        : current
            );

            setError(
                t("errors.modeUpdateFailed")
            );
        } finally {
            setModeLoading(false);
        }
    };

    const copyValue = async (
        value: string
    ) => {
        try {
            await navigator.clipboard.writeText(
                value
            );
        } catch (err) {
            console.error(
                "Clipboard error:",
                err
            );

            setError(
                t("errors.copyFailed")
            );
        }
    };

    if (loading) {
        return (
            <ConnectionLoading locale={locale}/>
        );
    }

    return (
        <main dir={locale === "fa" ? "rtl" : "ltr"} className="wraplink-connection min-h-screen text-foreground px-4 py-8 sm:px-6 lg:px-8">
            <ConfirmConnectionIpDialog locale={locale} onApproved={async () => {
                setIpDialogOpen(false);
                setIpApproval(null);
                await loadConnection();
            }}/>
            {ipDialogOpen && (
                <ConnectionIpDialog
                    locale={locale}
                    connecting={connectionLoading}
                    error={ipDialogError}
                    approval={ipApproval}
                    onCheckApproval={checkIpApproval}
                    onClearError={() => { setIpDialogError(null); setIpApproval(null); }}
                    onClose={() => setIpDialogOpen(false)}
                    onConnect={changeConnection}
                />
            )}
            <div className="mx-auto max-w-7xl">
                <header className="mb-8 text-start">
                    <div className="mb-2 flex items-center gap-3 ps-14 lg:ps-0">
                        <div className="hidden rounded-xl border border-cyan-400/20 bg-cyan-400/10 p-2 lg:block">
                            <Wifi className="h-6 w-6 text-cyan-400" aria-hidden="true"/>
                        </div>
                        <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">{t("title")}</h1>
                    </div>

                    <p className="text-sm text-muted-foreground">
                        {t("subtitle")}
                    </p>
                </header>

                {/* Error */}
                {error && (
                    <div className="space-y-3" role="alert">
                        <ErrorBanner message={error} onClose={() => { setError(null); setConnectErrorCode(null); }}/>
                        {connectErrorCode && (
                            <div className="flex flex-wrap gap-3">
                                {connectErrorCode === "NO_USABLE_SUBSCRIPTION" ? (
                                    <a href={`/${locale}/user/market`} className="rounded-lg bg-cyan-500 px-4 py-2 font-semibold text-slate-950">{t("errors.buyPlan")}</a>
                                ) : (
                                    <>
                                        <button type="button" onClick={() => void loadConnection()} disabled={connectionLoading} className="rounded-lg bg-cyan-500 px-4 py-2 font-semibold text-slate-950 disabled:opacity-50">{t("errors.tryAgain")}</button>
                                        <a href={`/${locale}/support`} className="rounded-lg border border-border px-4 py-2">{t("errors.supportTicket")}</a>
                                    </>
                                )}
                            </div>
                        )}
                    </div>
                )}

                <div className="grid gap-4 lg:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)]">
                    <ConnectionPowerCard state={overviewState} connected={liveConnection?.connected ?? false}
                                         disabled={connectionLoading || !liveConnection} onToggle={handlePowerClick}
                                         count={onlineSessions} locale={locale}>
                        {liveConnection ? (
                            <>
                                <p className="text-sm text-muted-foreground">{t("modes.title")} · {t(`modes.${liveConnection.mode}.title`)}</p>
                                {liveConnection.clientIp !== "-" && (
                                    <p className="mt-1 text-sm text-muted-foreground">
                                        {t(liveConnection.mode === "proxy" ? "proxy.authorizedIp" : "connectionDetails.clientIp")} · <bdi className="break-all font-mono text-foreground">{liveConnection.clientIp}</bdi>
                                    </p>
                                )}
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
                            </>
                        ) : (
                            <button type="button" onClick={() => void loadConnection()} className="mt-3 rounded-lg bg-cyan-500 px-4 py-2 text-sm font-semibold text-slate-950">
                                {t("errors.tryAgain")}
                            </button>
                        )}
                    </ConnectionPowerCard>
                    <DnsCard primaryDns={liveConnection?.primaryDns ?? "-"} secondaryDns={liveConnection?.secondaryDns ?? "-"} onCopy={copyValue}/>
                </div>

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

                        {/* Connection mode */}
                        <section className="mt-8">
                            <SectionHeader
                                icon={
                                    <Zap className="h-5 w-5"/>
                                }
                                title={t(
                                    "modes.title"
                                )}
                            />

                            <div className="mt-4 grid gap-4 md:grid-cols-3">
                                <ModeButton
                                    mode="gaming"
                                    currentMode={
                                        liveConnection.mode
                                    }
                                    loading={
                                        modeLoading
                                    }
                                    icon={
                                        <Zap className="h-5 w-5"/>
                                    }
                                    title={t(
                                        "modes.gaming.title"
                                    )}
                                    description={t(
                                        "modes.gaming.description"
                                    )}
                                    onClick={
                                        handleModeChange
                                    }
                                />

                                <ModeButton
                                    mode="developer"
                                    currentMode={
                                        liveConnection.mode
                                    }
                                    loading={
                                        modeLoading
                                    }
                                    icon={
                                        <Cloud className="h-5 w-5"/>
                                    }
                                    title={t(
                                        "modes.developer.title"
                                    )}
                                    description={t(
                                        "modes.developer.description"
                                    )}
                                    onClick={
                                        handleModeChange
                                    }
                                />
                                <ModeButton mode="proxy" currentMode={liveConnection.mode} loading={modeLoading} icon={<Network className="h-5 w-5"/>} title={t("modes.proxy.title")} description={t("modes.proxy.description")} onClick={handleModeChange}/>
                            </div>
                            <div className="mt-4">
                                <ProxyConnection locale={locale} selectedMode={liveConnection.mode === "proxy"}/>
                            </div>
                        </section>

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

                            <div className="mt-4 grid gap-4 md:grid-cols-3">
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

                                <DnsTestCard
                                    key={dnsTestServer}
                                    server={dnsTestServer}
                                    secondaryServer={secondaryDnsTestServer}
                                />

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
            </div>
        </main>
    );
}

/* -------------------------------------------------------------------------- */
/* Loading                                                                     */
/* -------------------------------------------------------------------------- */

function ConnectionLoading({locale}: {locale: string}) {
    const t = useTranslations("ConnectionPage.overview");
    return (
        <main dir={locale === "fa" ? "rtl" : "ltr"} className="wraplink-connection min-h-screen text-foreground px-4 py-8 sm:px-6 lg:px-8">
            <div className="mx-auto max-w-7xl">
                <div className="flex min-h-[60vh] items-center justify-center">
                    <div className="flex items-center gap-3 text-muted-foreground">
                        <Loader2 className="h-6 w-6 motion-safe:animate-spin text-cyan-400"/>
                        <span>
                            {t("loading")}
                        </span>
                    </div>
                </div>
            </div>
        </main>
    );
}

/* -------------------------------------------------------------------------- */
/* Error banner                                                                */
/* -------------------------------------------------------------------------- */

function ErrorBanner({
    message,
    onClose,
}: {
    message: string;
    onClose: () => void;
}) {
    return (
        <div className="mb-6 flex items-center justify-between gap-4 rounded-2xl border border-red-400/20 bg-red-400/5 px-4 py-3">
            <div className="flex items-center gap-3">
                <XCircle className="h-5 w-5 shrink-0 text-red-400"/>

                <p className="text-sm text-destructive">
                    {message}
                </p>
            </div>

            <button
                type="button"
                onClick={onClose}
                className="text-xs text-muted-foreground transition hover:text-foreground"
            >
                ×
            </button>
        </div>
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
/* Power card                                                                  */
/* -------------------------------------------------------------------------- */

function ConnectionPowerCard({
    state, connected, disabled, count, locale, onToggle, children,
}: {
    state: ReturnType<typeof getConnectionState>;
    connected: boolean;
    disabled: boolean;
    count: number | null;
    locale: string;
    onToggle: () => void;
    children: React.ReactNode;
}) {
    const t = useTranslations("ConnectionPage");
    const busy = state === "connecting" || state === "disconnecting";
    const active = state === "active";
    const accent = active ? "text-(--connection-success)" : state === "degraded"
        ? "text-(--connection-warning)" : "text-(--connection-accent)";

    return (
        <section className="grid items-center gap-6 rounded-3xl border border-border bg-card bg-linear-to-br from-violet-500/10 via-transparent to-cyan-500/10 p-5 text-card-foreground sm:p-7 lg:grid-cols-[auto_1fr]">
            <div className="relative mx-auto">
                {active && <span className="pointer-events-none absolute inset-0 rounded-full border border-emerald-500/50 motion-safe:animate-ping"/>}
                <button type="button" disabled={disabled} onClick={onToggle}
                        aria-label={t(connected ? "powerCard.disconnect" : "powerCard.connect")}
                        className={`relative grid size-28 place-items-center rounded-full border-2 border-current bg-card shadow-lg motion-safe:transition sm:size-32 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-violet-500 disabled:opacity-70 ${accent}`}>
                    {busy ? <Loader2 className="size-10 motion-safe:animate-spin" aria-hidden="true"/>
                        : <Power className="size-10" aria-hidden="true"/>}
                </button>
            </div>
            <div className="min-w-0 text-center lg:text-start">
                <div role="status">
                    <h2 className={`text-xl font-semibold ${accent}`}>{t(`overview.states.${state}`)}</h2>
                </div>
                <p className="mt-2 text-sm text-muted-foreground">
                    {t("sessions.current")} · <strong className="font-semibold tabular-nums text-foreground">
                        {count === null ? "—" : new Intl.NumberFormat(locale).format(count)}
                    </strong>
                </p>
                {children}
            </div>
        </section>
    );
}

function DnsCard({
    primaryDns,
    secondaryDns,
    onCopy,
}: {
    primaryDns: string;
    secondaryDns: string;
    onCopy: (value: string) => void;
}) {
    const t = useTranslations("ConnectionPage.dnsCard");

    return (
        <section className="rounded-3xl border border-border bg-card p-6">
            <div className="mb-5 flex items-center gap-3">
                <div className="rounded-xl border border-cyan-400/20 bg-cyan-400/10 p-2">
                    <Network className="h-5 w-5 text-cyan-400"/>
                </div>

                <div>
                    <h3 className="font-semibold">
                        {t("title")}
                    </h3>
                </div>
            </div>

            <div className="space-y-3">
                <DnsRow
                    label={t("primary")}
                    copyLabel={t("copyPrimary")}
                    value={primaryDns}
                    onCopy={onCopy}
                />

                <DnsRow
                    label={t("secondary")}
                    copyLabel={t("copySecondary")}
                    value={secondaryDns}
                    onCopy={onCopy}
                />
            </div>
        </section>
    );
}

/* -------------------------------------------------------------------------- */
/* Mode button                                                                 */
/* -------------------------------------------------------------------------- */

function ModeButton({
    mode,
    currentMode,
    loading,
    icon,
    title,
    description,
    onClick,
}: {
    mode: ConnectionMode;
    currentMode: ConnectionMode;
    loading: boolean;
    icon: React.ReactNode;
    title: string;
    description: string;
    onClick: (
        mode: ConnectionMode
    ) => void;
}) {
    const active =
        mode === currentMode;

    return (
        <button
            type="button"
            disabled={loading}
            aria-pressed={active}
            onClick={() => onClick(mode)}
            className={`
relative rounded-2xl border p-5
text-start motion-safe:transition-all
disabled:cursor-not-allowed
disabled:opacity-60
${
    active
        ? "border-cyan-400/40 bg-cyan-400/10 shadow-[0_0_30px_rgba(34,211,238,0.08)]"
        : "border-border bg-card hover:border-cyan-500/50 hover:bg-muted"
}
`}
        >
            <div className="flex items-start gap-4">
                <div
                    className={`
rounded-xl p-3
${
    active
        ? "bg-cyan-400/10 text-cyan-400"
        : "bg-muted text-muted-foreground"
}
`}
                >
                    {icon}
                </div>

                <div className="min-w-0">
                    <div className="flex items-center gap-2">
                        <h3 className="font-semibold">
                            {title}
                        </h3>

                        {active && (
                            <CheckCircle2 className="h-4 w-4 text-cyan-400"/>
                        )}
                    </div>

                    <p className="mt-1 text-sm leading-6 text-muted-foreground">
                        {description}
                    </p>
                </div>
            </div>
        </button>
    );
}

/* -------------------------------------------------------------------------- */
/* Diagnostic card                                                            */
/* -------------------------------------------------------------------------- */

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
/* DNS row                                                                     */
/* -------------------------------------------------------------------------- */

function DnsRow({
    label,
    copyLabel,
    value,
    onCopy,
}: {
    label: string;
    copyLabel: string;
    value: string;
    onCopy: (value: string) => void;
}) {
    return (
        <div className="flex items-center justify-between gap-3 rounded-xl border border-border bg-muted/40 px-3 py-3">
            <div className="min-w-0">
                <p className="text-xs text-muted-foreground">
                    {label}
                </p>

                <p className="mt-1 min-h-5 truncate font-mono text-sm">
                    <bdi>{value === "-" ? "—" : value}</bdi>
                </p>
            </div>

            <button
                type="button"
                disabled={value === "-"}
                onClick={() => onCopy(value)}
                className="shrink-0 rounded-lg p-2 text-muted-foreground transition hover:bg-muted hover:text-cyan-400 disabled:cursor-not-allowed disabled:opacity-30"
                aria-label={copyLabel}
            >
                <Clipboard className="h-4 w-4"/>
            </button>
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
