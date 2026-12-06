import type {UserSessionStatus} from "./session-stream";

export function createDisconnectTracker() {
    let latest: number | undefined;
    return (status: UserSessionStatus): boolean => {
        const timestamp = status.lastAdminDisconnectAt === null ? 0 : Date.parse(status.lastAdminDisconnectAt);
        if (!Number.isFinite(timestamp)) return false;
        const notify = latest !== undefined && timestamp > latest;
        latest = Math.max(latest ?? 0, timestamp);
        return notify;
    };
}

type Options = {
    stream: (signal: AbortSignal, accept: (status: UserSessionStatus) => void) => Promise<void>;
    poll: (signal: AbortSignal) => Promise<UserSessionStatus>;
    onStatus: (status: UserSessionStatus | null) => void;
    onDisconnect: () => void;
    reconnectMs?: number;
    pollMs?: number;
    retryMs?: number;
    timeoutMs?: number;
};

export function startSessionLifecycle(options: Options): () => void {
    let active = true;
    let timer: ReturnType<typeof setTimeout> | undefined;
    let timeout: ReturnType<typeof setTimeout> | undefined;
    let controller: AbortController | undefined;
    let retryAt = 0;
    const track = createDisconnectTracker();
    const accept = (status: UserSessionStatus) => {
        if (!active) return;
        if (track(status)) options.onDisconnect();
        options.onStatus(status);
    };
    const refresh = async () => {
        if (!active) return;
        if (Date.now() >= retryAt) {
            const current = new AbortController();
            controller = current;
            timeout = setTimeout(() => current.abort(), options.timeoutMs ?? 25000);
            let received = false;
            try {
                await options.stream(current.signal, status => {
                    if (current.signal.aborted) return;
                    received = true;
                    accept(status);
                });
                if (received && active && !current.signal.aborted) {
                    timer = setTimeout(refresh, options.reconnectMs ?? 250);
                    return;
                }
            } catch {
                // Polling also allows the authenticated HTTP client to refresh credentials.
            } finally { clearTimeout(timeout); }
            retryAt = Date.now() + (options.retryMs ?? 30000);
        }
        if (!active) return;
        controller = new AbortController();
        try { accept(await options.poll(controller.signal)); }
        catch { if (active) options.onStatus(null); }
        finally { if (active) timer = setTimeout(refresh, options.pollMs ?? 3000); }
    };
    void refresh();
    return () => {
        active = false;
        controller?.abort();
        clearTimeout(timer);
        clearTimeout(timeout);
    };
}
