"use client";

import {bandwidthRefreshMs} from "@/lib/bandwidth";

import {createContext, useContext, useEffect, useRef, useState, type ReactNode} from "react";
import {useTranslations} from "next-intl";
import {Power, Code2, Gamepad2, Network, Loader2, Copy, Globe2, BookOpen} from "lucide-react";
import {Link} from "@/i18n/navigation";
import {usePathname} from "next/navigation";
import {ErrorBanner} from "./ErrorBanner";
import {getUserSessionStatus, streamUserSessionStatus, type UserSessionStatus} from "@/lib/api/dashboard";
import {startSessionLifecycle} from "@/lib/api/session-lifecycle";
import ConnectionIpDialog from "./ConnectionIpDialog";
import ConfirmConnectionIpDialog from "./ConfirmConnectionIpDialog";
import type {Protocol} from "./proxy-endpoints";
import ProxyConnection from "./ProxyConnection";
import {getConnectionState} from "./session-presentation";

import {
    connect,
    ConnectionActivationError,
    createConnectionIpApproval,
    type ConnectionIpApproval,
    disconnect,
    getConnectionStatus,
    updateConnectionMode,
    type ConnectionMode,
    type ConnectionStatus,
} from "@/lib/api/connection";

function approvalExpired(approval: ConnectionIpApproval) {
    return Date.parse(approval.expiresAt) <= Date.now();
}

type SharedConnection = {
    connection: ConnectionStatus | null;
    onlineSessions: number | null;
    revision: number;
};
const Context = createContext<SharedConnection | null>(null);

export function useConnection() {
    const value = useContext(Context);
    if (!value) throw new Error("Missing ConnectionPanel");
    return value;
}

export function ConnectionPanel({locale, children}: {locale: string; children: ReactNode}) {
    const dashboard = /dashboard\/?$/.test(usePathname());
    const [revision, setRevision] = useState(0);
    const changed = () => setRevision((value) => value + 1);
    const [disconnectNotice, setDisconnectNotice] = useState(false);
    const [copied, setCopied] = useState<string | null>(null);
    const [proxyNode, setProxyNode] = useState<{id: string; protocol: Protocol}>();
    const [modePending, setModePending] = useState<ConnectionMode | null>(null);
    const [modeError, setModeError] = useState(false);
    const [modeSuccess, setModeSuccess] = useState(false);
    const fa = locale === "fa";
    const dt = useTranslations("DashboardPage");
    const t = useTranslations("ConnectionPage");
    const [sessionStatus, setSessionStatus] = useState<UserSessionStatus | null>(null);
    const [connection, setConnection] = useState<ConnectionStatus | null>(null);
    const [loading, setLoading] = useState(true);

    const [connectionLoading, setConnectionLoading] = useState(false);

    const [transition, setTransition] = useState<"connecting" | "disconnecting" | null>(null);

    const [error, setError] = useState<string | null>(null);
    const [connectErrorCode, setConnectErrorCode] = useState<string | null>(null);
    const [ipDialogOpen, setIpDialogOpen] = useState(false);
    const [ipApproval, setIpApproval] = useState<ConnectionIpApproval | null>(null);
    const [ipDialogError, setIpDialogError] = useState<string | null>(null);

    const mode = connection?.mode;
    const busy = connectionLoading || !!modePending;
    // Invalidate any read started before an account change, including focus refreshes.
    const generation = useRef(0);
    const writing = useRef(false);
    const beginChange = () => {
        if (writing.current) return false;
        writing.current = true;
        generation.current++;
        return true;
    };
    const nextPoll = useRef(0);
    const applyStatus = (status: ConnectionStatus) => {
        nextPoll.current = Date.now() + bandwidthRefreshMs;
        setConnection(status);
    };
    const [refreshKey, setRefreshKey] = useState(0);
    const refresh = () => {
        nextPoll.current = 0;
        setRefreshKey((value) => value + 1);
    };

    useEffect(() => {
        let stop: (() => void) | undefined;
        const timer = setTimeout(() => {
            stop = startSessionLifecycle({
                stream: streamUserSessionStatus,
                poll: getUserSessionStatus,
                onStatus: setSessionStatus,
                onDisconnect: () => {
                    setRefreshKey((value) => value + 1);
                    nextPoll.current = 0;
                    setDisconnectNotice(true);
                    setRevision((value) => value + 1);
                },
            });
        }, 0);
        return () => {
            clearTimeout(timer);
            stop?.();
        };
    }, []);

    useEffect(() => {
        if (busy) return;
        const id = ++generation.current;
        const controller = new AbortController();
        let pending = false;
        let timer: ReturnType<typeof setTimeout>;
        const poll = async () => {
            if (controller.signal.aborted || pending || id !== generation.current) return;
            pending = true;
            clearTimeout(timer);
            try {
                const status = await getConnectionStatus(controller.signal);
                if (controller.signal.aborted || id !== generation.current) return;
                applyStatus(status);
                // Another tab or approval link may have activated the account.
                if (status.connected) setIpDialogOpen(false);
                setError((current) => (current === t("errors.loadFailed") ? null : current));
            } catch {
                if (controller.signal.aborted || id !== generation.current) return;
                setIpDialogOpen(false);
                setConnection(null);
                nextPoll.current = Date.now() + 30000;
                setError(t("errors.loadFailed"));
            } finally {
                pending = false;
                if (!controller.signal.aborted && id === generation.current) {
                    setLoading(false);
                    timer = setTimeout(poll, Math.max(0, nextPoll.current - Date.now()));
                }
            }
        };
        const visible = () => {
            if (document.visibilityState === "visible") void poll();
        };
        timer = setTimeout(poll, Math.max(0, nextPoll.current - Date.now()));
        window.addEventListener("focus", visible);
        document.addEventListener("visibilitychange", visible);
        return () => {
            controller.abort();
            clearTimeout(timer);
            window.removeEventListener("focus", visible);
            document.removeEventListener("visibilitychange", visible);
        };
    }, [busy, refreshKey, t]);

    const onlineSessions = sessionStatus?.onlineSessions ?? null;
    const overviewState = getConnectionState(connection, onlineSessions, transition);
    const handlePowerClick = () => {
        if (!connection || busy) return;
        if (connection.connected || mode === "proxy") {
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
        if (!connection || busy || (ipDialogOpen && connection.connected)) return;
        if (!beginChange()) return;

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
                              clientIp: "-",
                              dnsReady: false,
                              agentReady: false,
                              sniReady: false,
                              routeReady: false,
                              readinessReason: "ACCESS_NOT_ACTIVE",
                              primaryDns: "-",
                              secondaryDns: "-",
                              edge: "-",
                          }
                        : current,
                );
                setCopied(null);
            } else {
                if (mode === "proxy" && !proxyNode) throw new ConnectionActivationError("PROXY_UNAVAILABLE");
                await connect(clientIp, mode === "proxy" ? proxyNode : undefined);
                setIpDialogOpen(false);
            }

            // Fresh backend selection on each connect and disconnect.
            const updated = await getConnectionStatus();
            applyStatus(updated);
            changed();
        } catch (err) {
            if (err instanceof ConnectionActivationError) {
                const showActivationError = ipDialogOpen ? setIpDialogError : setError;
                switch (err.code) {
                    case "INVALID_CLIENT_IP":
                        showActivationError(t("ipDialog.invalidIp"));
                        return;
                    case "CLIENT_IP_MISMATCH":
                    case "PUBLIC_IP_REQUIRED":
                    case "PUBLIC_IPV4_REQUIRED":
                        if (!clientIp) {
                            showActivationError(t("ipDialog.publicIpRequired"));
                            return;
                        }
                        try {
                            setIpApproval(await createConnectionIpApproval(clientIp, mode === "proxy" ? proxyNode : undefined));
                        } catch (approvalError) {
                            setIpDialogError(
                                t(
                                    approvalError instanceof ConnectionActivationError &&
                                        approvalError.code === "INVALID_CLIENT_IP"
                                        ? "ipDialog.invalidIp"
                                        : "ipDialog.approvalFailed",
                                ),
                            );
                        }
                        return;
                    case "CLIENT_IP_IN_USE":
                        showActivationError(t("errors.ipInUse"));
                        return;
                    case "PROXY_UNAVAILABLE":
                        showActivationError(t("proxy.unavailable"));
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
            nextPoll.current = 0;
            setConnection(null);
            setCopied(null);
            setConnectErrorCode("CONNECTION_FAILED");
            setError(t("errors.connectionFailedDetailed"));
        } finally {
            writing.current = false;
            setConnectionLoading(false);
            setTransition(null);
        }
    };

    const checkIpApproval = async () => {
        if (!ipApproval || busy || !beginChange()) return;
        setConnectionLoading(true);
        setIpDialogError(null);
        try {
            const updated = await getConnectionStatus();
            applyStatus(updated);
            if (updated.connected && updated.clientIp === ipApproval.clientIp) {
                setIpDialogOpen(false);
                changed();
            } else {
                setIpDialogError(
                    t(
                        approvalExpired(ipApproval)
                            ? "ipDialog.approvalExpired"
                            : "ipDialog.approvalPending",
                    ),
                );
            }
        } catch {
            setIpDialogError(t("ipDialog.approvalCheckFailed"));
        } finally {
            writing.current = false;
            setConnectionLoading(false);
        }
    };

    const changeMode = async (next: ConnectionMode) => {
        if (!mode || mode === next || busy || ipDialogOpen) return;
        if (!beginChange()) return;
        setModePending(next);
        setModeError(false);
        setModeSuccess(false);
        setCopied(null);
        try {
            await updateConnectionMode(next);
            try {
                applyStatus(await getConnectionStatus());
                setModeSuccess(true);
            } catch {
                nextPoll.current = 0;
                setConnection(null);
                setError(t("errors.loadFailed"));
            }
            changed();
        } catch {
            setModeError(true);
        } finally {
            writing.current = false;
            setModePending(null);
        }
    };

    const connected = connection?.connected;
    const connecting = transition === "connecting";
    const disconnecting = transition === "disconnecting";
    return (
        <Context.Provider value={{connection, onlineSessions, revision}}>
            <div
                dir={fa ? "rtl" : "ltr"}
                className="wraplink-connection connection-page mx-auto min-h-screen max-w-7xl px-4 pb-8 pt-20 text-foreground sm:px-6 lg:pt-8"
            >
                {!dashboard && <h1 className="sr-only">{t("title")}</h1>}
                <ConfirmConnectionIpDialog
                    locale={locale}
                    onApproved={async () => {
                        setIpDialogOpen(false);
                        setIpApproval(null);
                        changed();
                        refresh();
                    }}
                />
                {ipDialogOpen && (
                    <ConnectionIpDialog
                        locale={locale}
                        connecting={connectionLoading}
                        error={ipDialogError}
                        approval={ipApproval}
                        onCheckApproval={checkIpApproval}
                        onClearError={() => {
                            setIpDialogError(null);
                            setIpApproval(null);
                        }}
                        onClose={() => setIpDialogOpen(false)}
                        onConnect={changeConnection}
                    />
                )}
                {/* Error */}
                {error && (
                    <div className="space-y-3" role="alert">
                        <ErrorBanner
                            message={error}
                            onClose={() => {
                                setError(null);
                                setConnectErrorCode(null);
                            }}
                        />
                        {connectErrorCode && (
                            <div className="flex flex-wrap gap-3">
                                {connectErrorCode === "NO_USABLE_SUBSCRIPTION" ? (
                                    <a
                                        href={`/${locale}/user/market`}
                                        className="rounded-lg bg-cyan-500 px-4 py-2 font-semibold text-slate-950"
                                    >
                                        {t("errors.buyPlan")}
                                    </a>
                                ) : (
                                    <>
                                        <button
                                            type="button"
                                            onClick={() => void refresh()}
                                            disabled={connectionLoading}
                                            className="rounded-lg bg-cyan-500 px-4 py-2 font-semibold text-slate-950 disabled:opacity-50"
                                        >
                                            {t("errors.tryAgain")}
                                        </button>
                                        <a href={`/${locale}/support`} className="rounded-lg border border-border px-4 py-2">
                                            {t("errors.supportTicket")}
                                        </a>
                                    </>
                                )}
                            </div>
                        )}
                    </div>
                )}
                {disconnectNotice && (
                    <div
                        role="alert"
                        className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-red-400/40 bg-red-500/10 p-4 text-red-200"
                    >
                        <span>{dt("live.adminDisconnected")}</span>
                        <button type="button" className="min-h-11 px-3 underline" onClick={() => setDisconnectNotice(false)}>
                            {dt("live.dismiss")}
                        </button>
                    </div>
                )}
                {loading ? (
                    <p role="status">{dt("loading")}</p>
                ) : !connection ? (
                    connectErrorCode ? null : (
                        <button type="button" className="min-h-11 underline" onClick={refresh}>
                            {t("errors.tryAgain")}
                        </button>
                    )
                ) : (
                    <div
                        data-testid="connection-panel"
                        className={`wraplink-connection ${fa ? "" : "font-[system-ui]"} mb-5 rounded-3xl border border-border bg-card text-card-foreground p-4 sm:p-6`}
                    >
                        <div className="grid items-center gap-5 md:grid-cols-[2fr_3fr] lg:gap-8">
                            <div className="flex flex-wrap items-center justify-center gap-4 md:flex-col md:text-center">
                                <div className="relative grid size-20 md:size-36 place-items-center">
                                    <span
                                        aria-hidden="true"
                                        className={`pointer-events-none absolute inset-0 rounded-full border-2 ${connecting || disconnecting ? "border-primary/20 border-t-primary motion-safe:animate-spin" : connected ? (sessionStatus && sessionStatus.onlineSessions > 0 ? "border-green-400/50 motion-safe:animate-pulse" : "border-primary/50 motion-safe:animate-pulse") : "border-gray-400/20"}`}
                                    />
                                    <button
                                        type="button"
                                        disabled={connecting || disconnecting || ipDialogOpen || !!modePending || !mode || (mode === "proxy" && !connected && !proxyNode)}
                                        aria-label={connected ? dt("live.disconnectService") : dt("actions.connectNow")}
                                        onClick={handlePowerClick}
                                        className={`relative grid size-16 md:size-28 place-items-center rounded-full border-2 motion-safe:transition motion-safe:duration-300 motion-safe:hover:scale-105 motion-safe:active:scale-95 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-ring disabled:cursor-not-allowed disabled:opacity-70 ${error ? "border-red-400 bg-red-700 text-white" : connected ? (sessionStatus && sessionStatus.onlineSessions > 0 ? "border-green-300 bg-green-700 text-white shadow-[0_0_35px_rgba(34,197,94,0.35)]" : "border-primary bg-primary text-primary-foreground") : "border-gray-400 bg-slate-700 text-white"}`}
                                    >
                                        <Power className="size-8 md:size-12" aria-hidden="true" />
                                    </button>
                                </div>
                                <div className="min-w-0 flex-1 md:flex-none" role="status" aria-live="polite">
                                    <h2 className="text-lg font-bold">{t(`overview.states.${overviewState}`)}</h2>
                                    <p className="mt-1 text-sm text-muted-foreground">
                                        {sessionStatus
                                            ? dt("live.onlineSessions") +
                                              new Intl.NumberFormat(locale).format(sessionStatus.onlineSessions)
                                            : dt("live.waitingStatus")}
                                    </p>
                                    {mode === "proxy" && connected && (
                                        <p className="mt-1 text-sm">
                                            <span>{t("proxy.authorizedIp")}</span> ·{" "}
                                            <bdi className="break-all">{connection.clientIp}</bdi>
                                            {connection.expiresAt && <span className="block">{t("proxy.expires")} · {new Date(connection.expiresAt).toLocaleString(locale)}</span>}
                                        </p>
                                    )}
                                </div>
                            </div>
                            <div className="min-w-0">
                                <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                                    <h2 className="flex items-center gap-2 text-base font-bold">
                                        {mode === "proxy" ? <Network aria-hidden="true" /> : <Globe2 aria-hidden="true" />}
                                        <bdi>WrapLink {mode === "proxy" ? "Proxy" : "DNS"}</bdi>
                                    </h2>
                                </div>
                                <div className="space-y-3">
                                    <div
                                        className="space-y-2"
                                        role="group"
                                        aria-label={dt("connectionInfo.modeLabel")}
                                        aria-busy={!!modePending}
                                    >
                                        <div className="grid grid-cols-3 gap-1 rounded-xl bg-muted p-1">
                                            {(
                                                [
                                                    {id: "developer", Icon: Code2, label: dt("connectionInfo.developer")},
                                                    {id: "gaming", Icon: Gamepad2, label: dt("connectionInfo.gaming")},
                                                    {id: "proxy", Icon: Network, label: dt("connectionInfo.proxy")},
                                                ] as const
                                            ).map(({id, Icon, label}) => (
                                                <button
                                                    key={id}
                                                    type="button"
                                                    aria-pressed={mode === id}
                                                    disabled={
                                                        !mode || !!modePending || connecting || disconnecting || ipDialogOpen
                                                    }
                                                    onClick={() => void changeMode(id)}
                                                    className={`flex min-h-11 min-w-0 flex-col sm:flex-row items-center justify-center gap-1 rounded-lg px-1 motion-safe:transition-colors text-xs font-medium focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring disabled:opacity-60 ${mode === id ? "bg-primary text-primary-foreground shadow-sm" : "hover:bg-background"}`}
                                                >
                                                    {modePending === id ? (
                                                        <Loader2
                                                            className="size-5 motion-safe:animate-spin"
                                                            aria-hidden="true"
                                                        />
                                                    ) : (
                                                        <Icon className="size-5" aria-hidden="true" />
                                                    )}
                                                    <span className="break-words">{label}</span>
                                                </button>
                                            ))}
                                        </div>
                                        {modeError && (
                                            <p role="alert" className="text-sm text-destructive">
                                                {dt("connectionInfo.modeError")}
                                            </p>
                                        )}
                                        <p role="status" className="sr-only">
                                            {modePending
                                                ? dt("connectionInfo.modePending")
                                                : !mode
                                                  ? dt("connectionInfo.modeUnavailable")
                                                  : modeSuccess
                                                    ? dt("connectionInfo.modeSuccess")
                                                    : ""}
                                        </p>
                                    </div>
                                    {mode === "proxy" ? (
                                        <ProxyConnection boundProtocol={connected ? connection.proxyProtocol : undefined} boundNode={connected ? connection.proxyNode : undefined} onNode={setProxyNode} locale={locale} data={connection.access} refresh={refresh} />
                                    ) : (
                                        <>
                                            <InfoRow label={dt("connectionInfo.userIp")} value={connection.clientIp} />
                                            {(
                                                [
                                                    ["primaryDns", connection.primaryDns],
                                                    ["secondaryDns", connection.secondaryDns],
                                                ] as const
                                            ).map(([key, value]) => (
                                                <div key={key} className="flex items-center gap-2">
                                                    <div className="min-w-0 flex-1">
                                                        <InfoRow label={dt(`connectionInfo.${key}`)} value={value === "-" ? t("readiness.unavailable") : value} />
                                                    </div>
                                                    <button
                                                        type="button"
                                                        disabled={value === "-"}
                                                        aria-label={(fa ? "کپی " : "Copy ") + dt(`connectionInfo.${key}`)}
                                                        onClick={async () => {
                                                            try {
                                                                await navigator.clipboard.writeText(value);
                                                                setCopied(key);
                                                            } catch {
                                                                setCopied("error");
                                                            }
                                                        }}
                                                        className="grid size-11 shrink-0 place-items-center rounded-xl border border-white/10 text-(--connection-cyan) hover:bg-muted disabled:opacity-40"
                                                    >
                                                        <Copy className="size-4" />
                                                    </button>
                                                </div>
                                            ))}
                                            <InfoRow
                                                label={dt("connectionInfo.edgeServer")}
                                                value={
                                                    connected
                                                        ? connection.access?.connection?.proxy?.host ||
                                                          dt("connectionInfo.perDomainEdge")
                                                        : dt("connectionInfo.noEdge")
                                                }
                                            />
                                            <details className="text-sm">
                                                <summary className="flex min-h-11 cursor-pointer items-center gap-2 font-semibold text-(--connection-cyan)">
                                                    <BookOpen className="size-4" />
                                                    {t("proxy.guide")}
                                                </summary>
                                                <p>{t("dnsCard.instructions")}</p>
                                            </details>
                                        </>
                                    )}
                                    <p role="status" className="text-sm text-muted-foreground empty:hidden">
                                        {copied === "error"
                                            ? fa
                                                ? "کپی انجام نشد"
                                                : "Copy failed"
                                            : copied
                                              ? fa
                                                  ? "کپی شد"
                                                  : "Copied"
                                              : ""}
                                    </p>
                                </div>
                            </div>
                        </div>
                    </div>
                )}
                {dashboard && (
                    <Link href="/connection" locale={locale}
                          className="mb-3 inline-flex min-h-11 items-center text-sm font-semibold text-(--connection-cyan) hover:underline">
                        {dt("live.manageConnection")}
                    </Link>
                )}
                {children}
            </div>
        </Context.Provider>
    );
}

function InfoRow({label, value}: {label: string; value: string}) {
    return (
        <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
            <span className="text-muted-foreground">{label}</span>

            <span dir="ltr" className="min-w-0 break-all font-semibold">
                {value}
            </span>
        </div>
    );
}
