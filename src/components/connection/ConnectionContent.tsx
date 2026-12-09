"use client";

import {
    Activity,
    CheckCircle2,
    Clipboard,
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

    /*
     * BACKEND TODO:
     * Replace initial API loading with the real Go backend.
     *
     * GET /api/v1/connection/status
     * GET /api/v1/connection/events
     */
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

    /*
     * Realtime connection information.
     *
     * BACKEND TODO:
     * Replace the mock realtime hook with:
     *
     * WebSocket:
     * wss://api.wraplink.com/api/v1/connection/stream
     *
     * or:
     *
     * SSE:
     * GET /api/v1/connection/stream
     */
    // No client telemetry is available yet. Preserve the backend's assigned
    // edge information instead of replacing it with a mock value.
    const liveConnection: ConnectionStatus | null = connection;
    const [dnsTestServer, secondaryDnsTestServer] = liveConnection?.connected
        ? [liveConnection.primaryDns, liveConnection.secondaryDns]
            .map((address) => address.trim())
            .filter((address, index, addresses) =>
                addresses.indexOf(address) === index && dnsAddress.safeParse(address).success)
        : [];

    const handlePowerClick = () => {
        if (!connection || connectionLoading) return;
        if (connection.connected) {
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
                            setIpDialogError(t("ipDialog.publicIpRequired"));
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
                        setIpDialogError(t("errors.ipInUse"));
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
            <ConnectionLoading/>
        );
    }

    return (
        <main className="min-h-screen px-4 py-8 sm:px-6 lg:px-8">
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
                {/* Header */}
                <div
                    className={
                        locale === "fa"
                            ? "mb-8 text-right"
                            : "mb-8 text-left"
                    }
                >
                    <div className="mb-2 flex items-center gap-3">
                        <div className="rounded-xl border border-cyan-400/20 bg-cyan-400/10 p-2">
                            <Wifi className="h-6 w-6 text-cyan-400"/>
                        </div>

                        <h1 className="text-3xl font-bold tracking-tight">
                            {t("title")}
                        </h1>
                    </div>

                    <p className="text-sm text-white/50">
                        {t("subtitle")}
                    </p>
                </div>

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
                                        <a href={`/${locale}/support`} className="rounded-lg border border-white/30 px-4 py-2">{t("errors.supportTicket")}</a>
                                    </>
                                )}
                            </div>
                        )}
                    </div>
                )}

                {!liveConnection && !loading && (
                    <div className="mb-5 rounded-xl border border-amber-400/30 bg-amber-400/10 p-4" role="status">
                        <p className="mb-3 text-sm text-amber-100">Connection status is unavailable. No connection state is assumed.</p>
                        <button type="button" onClick={() => void loadConnection()} className="rounded-lg bg-cyan-500 px-4 py-2 text-sm font-semibold text-slate-950">
                            Retry status check
                        </button>
                    </div>
                )}

                {liveConnection?.connected && !liveConnection.dnsReady && (
                    <div className="mb-5 rounded-xl border border-amber-400/40 bg-amber-400/10 px-4 py-3 text-sm text-amber-100" role="status">
                        {t("errors.dnsNotReady")}
                    </div>
                )}

                {liveConnection?.connected && (
                    <div className="mb-5 rounded-xl border border-white/10 bg-black/20 px-4 py-3 text-sm text-white/70" role="status">
                        <p>{t("readiness.edgeAgent")}: {t(liveConnection.agentReady ? "readiness.available" : "readiness.unavailableOrUnverified")}</p>
                        <p>{t("readiness.sni")}: {t(liveConnection.sniReady ? "readiness.available" : "readiness.unavailable")} · {t("readiness.fullRoute")}: {t(liveConnection.routeReady ? "readiness.available" : "readiness.unavailable")}</p>
                        <p className="text-xs text-white/40">{t("readiness.controlPlaneNote")}</p>
                    </div>
                )}

                {liveConnection && (
                    <>
                        {/* Top grid */}
                        <div className="grid gap-6 lg:grid-cols-3">
                            <ConnectionPowerCard
                                connected={
                                    liveConnection.connected
                                }
                                dnsReady={liveConnection.dnsReady}
                                loading={
                                    connectionLoading
                                }
                                onToggle={
                                    handlePowerClick
                                }
                            />

                            <StatusCard
                                connection={
                                    liveConnection
                                }
                            />

                            <DnsCard
                                primaryDns={liveConnection.primaryDns}
                                secondaryDns={liveConnection.secondaryDns}
                                onCopy={copyValue}
                            />
                        </div>

                        <section className="mt-6 rounded-3xl border border-cyan-400/20 bg-cyan-500/5 p-5" aria-labelledby="connection-session-heading">
                            <div className="flex flex-wrap items-center justify-between gap-4">
                                <div>
                                    <h2 id="connection-session-heading" className="flex items-center gap-2 text-lg font-semibold"><Activity className="size-5 text-cyan-400"/>{locale === "fa" ? "نشست‌های آنلاین" : "Online sessions"}</h2>
                                    <p className="mt-1 text-sm opacity-70">{locale === "fa" ? "فعالیت اتصال حساب شما" : "Your account connection activity"}</p>
                                </div>
                                <div role="status" className="text-3xl font-bold tabular-nums text-cyan-400">{sessionStatus ? new Intl.NumberFormat(locale).format(sessionStatus.onlineSessions) : "—"}</div>
                            </div>
                            <p className="mt-3 text-sm opacity-70">{!sessionStatus ? (locale === "fa" ? "در انتظار اطلاعات نشست‌ها" : "Waiting for session status") : sessionStatus.onlineSessions > 0 ? (locale === "fa" ? "نشست فعال شناسایی شد" : "Active sessions detected") : (locale === "fa" ? "نشست فعالی وجود ندارد" : "No active sessions")}</p>
                        </section>

                        {/* Connection details sourced from the account's network access. */}
                        <section className="mt-6">
                            <SectionHeader
                                icon={<Globe2 className="h-5 w-5"/>}
                                title={t("connectionDetails.title")}
                            />
                            <div className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                                <InfoCard
                                    icon={<Network className="h-5 w-5"/>}
                                    label={t("connectionDetails.clientIp")}
                                    value={liveConnection.clientIp}
                                />
                                <InfoCard
                                    icon={<ShieldCheck className="h-5 w-5"/>}
                                    label={t("connectionDetails.plan")}
                                    value={liveConnection.planCode}
                                />
                                <InfoCard
                                    icon={<Activity className="h-5 w-5"/>}
                                    label={t("connectionDetails.remainingData")}
                                    value={formatConnectionBytes(liveConnection.remainingBytes, locale)}
                                />
                                <InfoCard
                                    icon={<RefreshCw className="h-5 w-5"/>}
                                    label={t("connectionDetails.expiresAt")}
                                    value={formatConnectionExpiry(liveConnection.expiresAt, locale)}
                                />
                            </div>
                            <p className="mt-3 text-xs text-white/40">
                                {t("connectionDetails.note")}
                            </p>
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

                            <div className="mt-4 grid gap-4 md:grid-cols-2">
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
                            </div>
                        </section>

                        {/* Diagnostics */}
                        <section id="connection-diagnostics" className="mt-8 scroll-mt-24">
                            <SectionHeader
                                icon={
                                    <ShieldCheck className="h-5 w-5"/>
                                }
                                title={t(
                                    "diagnostics.title"
                                )}
                            />
                            <p className="mt-3 text-sm text-white/40">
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
                        </section>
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
                        <div className="mt-4 rounded-2xl border border-white/10 bg-black/20 p-8 text-center text-sm text-white/40">
                            {t("events.loading")}
                        </div>
                    ) : events.length === 0 && !eventsError ? (
                        <div className="mt-4 rounded-2xl border border-white/10 bg-black/20 p-8 text-center text-sm text-white/40">
                            {t(
                                "events.empty"
                            )}
                        </div>
                    ) : (
                        <div className="mt-4 space-y-3">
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
                        </div>
                    )}
                    {eventsError && (
                        <div className="mt-3 flex items-center justify-between gap-3 rounded-2xl border border-yellow-400/20 bg-yellow-400/5 px-5 py-3 text-sm text-yellow-200">
                            <span>{t("events.loadError")}</span>
                            <button type="button" onClick={() => void refreshEvents()} className="rounded-lg border border-yellow-400/30 px-3 py-1 hover:bg-yellow-400/10">
                                {t("events.retry")}
                            </button>
                        </div>
                    )}
                    {eventsCursor && !eventsLoading && (
                        <div className="mt-4 flex justify-center">
                            <button type="button" onClick={() => void loadMoreEvents()} disabled={eventsLoadingMore} className="rounded-xl border border-white/15 bg-white/5 px-5 py-2 text-sm text-white/80 hover:bg-white/10 disabled:opacity-50">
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

function ConnectionLoading() {
    return (
        <main className="min-h-screen px-4 py-8 sm:px-6 lg:px-8">
            <div className="mx-auto max-w-7xl">
                <div className="flex min-h-[60vh] items-center justify-center">
                    <div className="flex items-center gap-3 text-white/60">
                        <Loader2 className="h-6 w-6 animate-spin text-cyan-400"/>
                        <span>
                            Loading connection...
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

                <p className="text-sm text-red-200">
                    {message}
                </p>
            </div>

            <button
                type="button"
                onClick={onClose}
                className="text-xs text-white/50 transition hover:text-white"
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
                                 connected,
                                 dnsReady,
                                 loading,
                                 onToggle,
                             }: {
    connected: boolean;
    dnsReady: boolean;
    loading: boolean;
    onToggle: () => void;
}) {
    const t = useTranslations("ConnectionPage");
    const state = connected ? (dnsReady ? "ready" : "dnsUnavailable") : "inactive";

    return (
        <section className="rounded-3xl border border-white/10 bg-black/20 p-6">
            <div className="flex flex-col items-center justify-center py-6">
                <div className="relative">
                    {/* Outer animated rings */}
                    {connected && dnsReady && (
                        <>
                            <span
                                className="
                                    absolute
                                    inset-0
                                    rounded-full
                                    border
                                    border-cyan-400/50
                                    motion-safe:animate-ping
                                    pointer-events-none
                                "
                            />

                            <span
                                className="
                                    absolute
                                    -inset-3
                                    rounded-full
                                    border
                                    border-cyan-400/20
                                    animate-pulse
                                    pointer-events-none
                                "
                            />
                        </>
                    )}

                    <button
                        type="button"
                        onClick={onToggle}
                        disabled={loading}
                        aria-label={t(connected ? "powerCard.disconnect" : "powerCard.connect")}
                        className={`
                            relative
                            z-10
                            flex
                            h-32
                            w-32
                            items-center
                            justify-center
                            rounded-full
                            border
                            transition-all
                            duration-300

                            ${
                            connected && dnsReady
                                ? `
                                        border-cyan-400/70
                                        bg-cyan-400/10
                                        shadow-[0_0_50px_rgba(34,211,238,0.45)]
                                    `
                                : `
                                        border-white/10
                                        bg-white/5
                                        hover:border-cyan-400/50
                                        hover:bg-cyan-400/5
                                        hover:shadow-[0_0_30px_rgba(34,211,238,0.15)]
                                    `
                        }

                            disabled:cursor-not-allowed
                            disabled:opacity-60
                        `}
                    >
                        {/* Inner glow */}
                        {connected && dnsReady && (
                            <span
                                className="
                                    absolute
                                    inset-3
                                    rounded-full
                                    bg-cyan-400/10
                                    animate-pulse
                                "
                            />
                        )}

                        {/* Inner border */}
                        <span
                            className={`
                                absolute
                                inset-3
                                rounded-full
                                border
                                transition-colors
                                ${
                                connected && dnsReady
                                    ? "border-cyan-400/40"
                                    : "border-white/10"
                            }
                            `}
                        />

                        {/* Power icon */}
                        {loading ? (
                            <Loader2
                                className="
                                    relative
                                    z-20
                                    h-10
                                    w-10
                                    animate-spin
                                    text-cyan-400
                                "
                            />
                        ) : (
                            <Power
                                className={`
                                    relative
                                    z-20
                                    h-12
                                    w-12
                                    transition-all
                                    duration-300
                                    ${
                                    connected && dnsReady
                                        ? "text-cyan-400 drop-shadow-[0_0_10px_rgba(34,211,238,0.8)]"
                                        : "text-white/50 group-hover:text-cyan-400"
                                }
                                `}
                            />
                        )}
                    </button>
                </div>

                <div className="mt-7 text-center">
                    <div
                        className={`
                            mx-auto
                            mb-3
                            h-2.5
                            w-2.5
                            rounded-full
                            transition-all
                            ${
                            connected && dnsReady
                                ? "bg-cyan-400 shadow-[0_0_15px_rgba(34,211,238,1)] animate-pulse"
                                : "bg-white/20"
                        }
                        `}
                    />

                    <h2 className="text-xl font-semibold">
                        {t(`statusCard.states.${state}.title`)}
                    </h2>

                    <p className="mt-1 text-sm text-white/40">
                        {t(`powerCard.descriptions.${state}`)}
                    </p>
                </div>
            </div>
        </section>
    );
}

/* -------------------------------------------------------------------------- */
/* Status card                                                                 */
/* -------------------------------------------------------------------------- */

function StatusCard({
    connection,
}: {
    connection: ConnectionStatus;
}) {
    const t = useTranslations("ConnectionPage.statusCard");
    const status = !connection.connected ? "inactive"
        : connection.readinessReason === "READINESS_UNAVAILABLE" ? "unknown"
        : connection.dnsReady ? "ready" : "dnsUnavailable";

    return (
        <section className="rounded-3xl border border-white/10 bg-black/20 p-6">
            <div className="flex items-start justify-between gap-4">
                <div>
                    <p className="text-sm text-white/70">{t("label")}</p>
                    <h3 className="mt-1 text-xl font-semibold">{t(`states.${status}.title`)}</h3>
                </div>
                {status === "ready" ? (
                    <CheckCircle2 aria-hidden="true" className="h-7 w-7 shrink-0 text-cyan-400"/>
                ) : (
                    <XCircle aria-hidden="true" className="h-7 w-7 shrink-0 text-white/50"/>
                )}
            </div>
            <p className="mt-4 text-sm leading-6 text-white/75">{t(`states.${status}.description`)}</p>
            {status === "ready" && (
                <a href="#connection-diagnostics" className="mt-3 inline-flex min-h-11 items-center rounded-lg text-sm font-medium text-cyan-300 underline underline-offset-4 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-cyan-400">
                    {t("diagnostics")}
                </a>
            )}
        </section>
    );
}

/* -------------------------------------------------------------------------- */
/* DNS card                                                                    */
/* -------------------------------------------------------------------------- */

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
        <section className="rounded-3xl border border-white/10 bg-black/20 p-6">
            <div className="mb-5 flex items-center gap-3">
                <div className="rounded-xl border border-cyan-400/20 bg-cyan-400/10 p-2">
                    <Network className="h-5 w-5 text-cyan-400"/>
                </div>

                <div>
                    <p className="text-sm text-white/40">
                        DNS
                    </p>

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
            onClick={() => onClick(mode)}
            className={`
relative rounded-2xl border p-5
text-left transition-all
disabled:cursor-not-allowed
disabled:opacity-60
${
    active
        ? "border-cyan-400/40 bg-cyan-400/10 shadow-[0_0_30px_rgba(34,211,238,0.08)]"
        : "border-white/10 bg-black/20 hover:border-white/20 hover:bg-white/5"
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
        : "bg-white/5 text-white/50"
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

                    <p className="mt-1 text-sm leading-6 text-white/40">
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
        <div className="rounded-2xl border border-white/10 bg-black/20 p-4 sm:p-5">
            <div className="flex items-start gap-3">
                <div className="rounded-xl border border-cyan-400/20 bg-cyan-400/10 p-3 text-cyan-400">
                    <Network aria-hidden="true" className="h-5 w-5"/>
                </div>
                <div className="min-w-0 flex-1">
                    <h3 className="font-semibold">{t("title")}</h3>
                    <p className="mt-1 text-sm leading-6 text-white/75">
                        {t("description", {domain: dnsTestDomain})}
                    </p>
                </div>
            </div>

            {server ? (
                <>
                    <div className="mt-4 space-y-3">
                        {commands.map(({label, command}) => (
                            <div key={label} className="min-w-0 rounded-xl border border-white/10 bg-white/5 p-3">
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
                                <code dir="ltr" className="mt-2 block select-all rounded-lg bg-black/25 p-3 text-left text-xs leading-relaxed text-white/90 wrap-anywhere">
                                    {command}
                                </code>
                                <div role="status" aria-atomic="true" className="text-sm text-white/85">
                                    {copyStatus?.command === command && <p className="mt-2">{t(copyStatus.result)}</p>}
                                </div>
                            </div>
                        ))}
                    </div>
                    <p className="mt-4 text-sm leading-6 text-white/75">{t("mobile")}</p>
                    <details className="mt-3 text-sm text-white/70">
                        <summary className="min-h-11 cursor-pointer rounded-lg border border-white/15 px-3 py-3 font-medium text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-cyan-400">{t("console.title")}</summary>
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
                        <h4 className="mt-3 font-medium text-white">PS4</h4>
                        <p className="mt-1">{t("console.ps4")}</p>
                        <h4 className="mt-3 font-medium text-white">PS5</h4>
                        <p className="mt-1">{t("console.ps5")}</p>
                        <p className="mt-2">{t("console.test")}</p>
                    </details>
                </>
            ) : (
                <p className="mt-4 text-sm text-white/60">{t("unavailable")}</p>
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
        <div className="rounded-2xl border border-white/10 bg-black/20 p-5">
            <div className="flex items-start gap-4">
                <div className="rounded-xl border border-cyan-400/20 bg-cyan-400/10 p-3 text-cyan-400">
                    {icon}
                </div>

                <div className="min-w-0 flex-1">
                    <h3 className="font-semibold">
                        {title}
                    </h3>

                    <p className="mt-1 text-sm leading-6 text-white/40">
                        {description}
                    </p>
                </div>
            </div>

            {result && (
                <div className="mt-4 flex items-center gap-2 rounded-xl border border-white/5 bg-white/[0.03] px-3 py-2">
                    {result.success ? (
                        <CheckCircle2 className="h-4 w-4 text-cyan-400"/>
                    ) : (
                        <XCircle className="h-4 w-4 text-red-400"/>
                    )}

                    <div className="min-w-0 text-sm text-white/70">
                        <p className="break-words">{result.value}</p>
                        {typeof result.latency === "number" && result.success && (
                            <p className="mt-1 text-xs text-white/40">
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
                className="mt-4 flex w-full items-center justify-center gap-2 rounded-xl border border-white/10 bg-white/5 px-4 py-2.5 text-sm font-medium transition hover:border-cyan-400/30 hover:bg-cyan-400/5 disabled:cursor-not-allowed disabled:opacity-50"
            >
                {loading ? (
                    <>
                        <Loader2 className="h-4 w-4 animate-spin"/>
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
        <div className="rounded-2xl border border-white/10 bg-black/20 p-5">
            <div className="mb-4 flex items-center gap-3">
                <div className="rounded-lg bg-white/5 p-2 text-cyan-400">
                    {icon}
                </div>

                <span className="text-sm text-white/40">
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
        <div className="flex items-center justify-between gap-3 rounded-xl border border-white/5 bg-white/[0.03] px-3 py-3">
            <div className="min-w-0">
                <p className="text-xs text-white/40">
                    {label}
                </p>

                <p className="mt-1 min-h-5 truncate font-mono text-sm">
                    {value === "-" ? "" : value}
                </p>
            </div>

            <button
                type="button"
                disabled={value === "-"}
                onClick={() => onCopy(value)}
                className="shrink-0 rounded-lg p-2 text-white/40 transition hover:bg-white/5 hover:text-cyan-400 disabled:cursor-not-allowed disabled:opacity-30"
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
    const icon =
        event.type === "success"
            ? (
                <CheckCircle2 className="h-5 w-5 text-cyan-400"/>
            )
            : event.type === "warning"
                ? (
                    <XCircle className="h-5 w-5 text-yellow-400"/>
                )
                : (
                    <Activity className="h-5 w-5 text-white/50"/>
                );

    return (
        <div className="flex items-center gap-4 rounded-2xl border border-white/10 bg-black/20 px-5 py-4">
            <div className="shrink-0">
                {icon}
            </div>

            <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-medium">
                    {event.title}
                </p>

                <p className="mt-1 text-xs text-white/40">
                    {formatConnectionEventTime(event.time, locale)}
                </p>
            </div>
        </div>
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
