import {Network} from "lucide-react";
import {useCallback, useEffect, useRef, useState} from "react";
import {useTranslations} from "next-intl";

import {Button} from "@/components/ui/button";
import {Dialog, DialogContent, DialogDescription, DialogFooter, DialogTitle} from "@/components/ui/dialog";
import {
    disconnectSession, getActiveSessions, getDisconnectCommand,
    type ActiveSession, type DisconnectCommand,
} from "@/lib/api/network-sessions";
import {useSessionResource} from "./useSessionResource";

export default function ActiveSessions({locale, count}: {locale: string; count: number | null}) {
    const t = useTranslations("ConnectionPage.sessions");
    const {data, error, refresh} = useSessionResource(getActiveSessions, 15_000);
    const [target, setTarget] = useState<{session: ActiveSession; key: string} | null>(null);
    const [command, setCommand] = useState<DisconnectCommand | null>(null);
    const [submitting, setSubmitting] = useState(false);
    const [submitError, setSubmitError] = useState(false);
    const submission = useRef<AbortController | null>(null);
    const cancelButton = useRef<HTMLButtonElement>(null);
    const listHeading = useRef<HTMLHeadingElement>(null);
    const trigger = useRef<HTMLButtonElement>(null);

    const trackedID = command?.status === "pending" ? command.commandId : data?.items.find((session) =>
        session.pendingCommandId && session.pendingCommandId !== command?.commandId)?.pendingCommandId;
    const watch = useCallback(async (signal: AbortSignal) => {
        if (!trackedID) return null;
        const result = await getDisconnectCommand(trackedID, signal);
        if (!signal.aborted && result.status !== "pending") {
            setCommand(result);
            refresh();
        }
        return result;
    }, [trackedID, refresh]);
    const status = useSessionResource(watch, 3_000);
    const pending = Boolean(trackedID);

    const previousCount = useRef(count);
    useEffect(() => {
        if (previousCount.current !== count && previousCount.current !== null) refresh();
        previousCount.current = count;
    }, [count, refresh]);
    useEffect(() => () => submission.current?.abort(), []);

    const confirmDisconnect = async () => {
        if (!target || submission.current) return;
        const controller = new AbortController();
        submission.current = controller;
        setSubmitting(true);
        setSubmitError(false);
        try {
            const result = await disconnectSession(target.session.id, target.key, controller.signal);
            if (controller.signal.aborted) return;
            setCommand(result);
            setTarget(null);
            refresh();
        } catch {
            if (!controller.signal.aborted) setSubmitError(true);
        } finally {
            submission.current = null;
            if (!controller.signal.aborted) setSubmitting(false);
        }
    };

    const dateTime = new Intl.DateTimeFormat(locale, {dateStyle: "medium", timeStyle: "short"});
    const traffic = new Intl.NumberFormat(locale, {style: "unit", unit: "megabyte", maximumFractionDigits: 2});

    return (
        <section className="mt-6 rounded-3xl border border-border bg-card p-4 text-card-foreground sm:p-6" aria-labelledby="active-sessions">
            <h2 id="active-sessions" ref={listHeading} tabIndex={-1} className="flex items-center gap-2 text-lg font-semibold">
                <Network className="size-5 text-(--connection-cyan)" aria-hidden="true"/>{t("activeList")}
            </h2>
            <div role="status" className="mt-2 text-sm text-muted-foreground">
                {(pending || command) && (
                    <p>{pending ? t(status.error ? "commandUnavailable" : "commandPending") : t(`command.${command?.status}`)}</p>
                )}
                {!data && !error && <p>{t("loadingSessions")}</p>}
                {data?.items.length === 0 && !error && <p>{t("noActive")}</p>}
            </div>
            {error && (
                <div role="alert" className="mt-3 flex flex-wrap items-center gap-2 text-sm text-destructive">
                    {t("listError")} <Button variant="outline" size="sm" onClick={refresh}>{t("retry")}</Button>
                </div>
            )}
            {data?.truncated && <p className="mt-3 text-sm text-muted-foreground">{t("truncated")}</p>}
            {data && data.items.length > 0 && (
                <ul className="mt-4 divide-y divide-border">
                    {data.items.map((session) => (
                        <li key={session.id} className="grid gap-3 py-4 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-start">
                            <div className="min-w-0">
                                <p className="flex flex-wrap items-center gap-2 text-sm font-medium">
                                    <bdi className="break-all">{session.agentId}</bdi>
                                    {session.region && <bdi className="text-muted-foreground">{session.region}</bdi>}
                                    <span className="rounded-full bg-emerald-500/10 px-2 py-0.5 text-xs text-(--connection-success)">
                                        {t(session.pendingCommandId ? "commandPending" : "online")}
                                    </span>
                                </p>
                                <dl className="mt-2 grid grid-cols-2 gap-2 text-xs sm:grid-cols-3">
                                    <div><dt className="text-muted-foreground">{t("ip")}</dt><dd><bdi className="break-all font-mono">{session.clientIp}</bdi></dd></div>
                                    <div><dt className="text-muted-foreground">{t("protocol")}</dt><dd>{session.mode === "proxy" ? t("proxyProtocol", {transport: session.protocol.toUpperCase()}) : session.protocol.toUpperCase()}</dd></div>
                                    <div><dt className="text-muted-foreground">{t("duration")}</dt><dd>{t("minutes", {count: Math.max(0, Math.floor((Date.parse(session.lastHeartbeat) - Date.parse(session.connectedAt)) / 60_000))})}</dd></div>
                                    <div><dt className="text-muted-foreground">{t("started")}</dt><dd><time dateTime={session.connectedAt}>{dateTime.format(new Date(session.connectedAt))}</time></dd></div>
                                    <div><dt className="text-muted-foreground">{t("heartbeat")}</dt><dd><time dateTime={session.lastHeartbeat}>{dateTime.format(new Date(session.lastHeartbeat))}</time></dd></div>
                                    <div><dt className="text-muted-foreground">{t("traffic")}</dt><dd>{session.mode === "proxy" ? t("proxyTraffic", {upload: traffic.format(session.uploadBytes / 1_000_000), download: traffic.format(session.downloadBytes / 1_000_000)}) : traffic.format((session.uploadBytes + session.downloadBytes) / 1_000_000)}</dd></div>
                                </dl>
                                <p className="mt-2 break-all text-xs text-muted-foreground">{t("id")} <bdi className="font-mono">{session.id}</bdi></p>
                            </div>
                            {session.canDisconnect ? (
                                <Button type="button" variant="outline" disabled={pending || error}
                                        className="text-destructive"
                                        aria-label={t("disconnectFor", {agent: session.agentId})}
                                        onClick={(event) => {
                                            trigger.current = event.currentTarget;
                                            setTarget({session, key: crypto.randomUUID()});
                                            setCommand(null);
                                            setSubmitError(false);
                                        }}>
                                    {t("disconnect")}
                                </Button>
                            ) : <p className="text-xs text-muted-foreground">{t("unsupported")}</p>}
                        </li>
                    ))}
                </ul>
            )}
            <Dialog open={target !== null} onOpenChange={(open) => {
                if (!open && !submitting) setTarget(null);
            }}>
                <DialogContent showCloseButton={false} className="wraplink-user-dialog" dir={locale === "fa" ? "rtl" : "ltr"}
                               initialFocus={cancelButton}
                               finalFocus={() => trigger.current?.isConnected && !trigger.current.disabled ? trigger.current : listHeading.current}>
                    <DialogTitle>{t("confirmTitle")}</DialogTitle>
                    <DialogDescription>{t("confirmDescription", {agent: target?.session.agentId ?? ""})}</DialogDescription>
                    {submitError && <p role="alert" className="text-destructive">{t("submitError")}</p>}
                    <DialogFooter>
                        <Button type="button" variant="outline" ref={cancelButton} disabled={submitting} onClick={() => setTarget(null)}>{t("cancel")}</Button>
                        <Button type="button" variant="destructive" disabled={submitting} onClick={() => void confirmDisconnect()}>
                            {t(submitting ? "commandPending" : "disconnect")}
                        </Button>
                    </DialogFooter>
                </DialogContent>
            </Dialog>
        </section>
    );
}
