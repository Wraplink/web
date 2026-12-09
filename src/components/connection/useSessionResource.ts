import {useCallback, useEffect, useRef, useState} from "react";

type Loader<T> = (signal: AbortSignal) => Promise<T>;

export function useSessionResource<T>(load: Loader<T>, interval: number) {
    const [result, setResult] = useState<{load: Loader<T>; data: T | null; error: boolean}>();
    const request = useRef<() => void>(() => {});
    const refresh = useCallback(() => request.current(), []);

    useEffect(() => {
        let controller: AbortController | null = null;
        let timer: ReturnType<typeof setTimeout>;
        let stopped = false;
        let refreshQueued = false;
        const fetchData = async () => {
            if (stopped) return;
            if (controller) {
                refreshQueued = true;
                return;
            }
            clearTimeout(timer);
            if (document.visibilityState === "hidden") return;
            const current = new AbortController();
            controller = current;
            try {
                const data = await load(current.signal);
                if (!stopped) setResult({load, data, error: false});
            } catch {
                if (!stopped) setResult((previous) => ({
                    load, data: previous?.load === load ? previous.data : null, error: true,
                }));
            } finally {
                controller = null;
                if (!stopped) {
                    timer = setTimeout(fetchData, refreshQueued ? 0 : interval);
                    refreshQueued = false;
                }
            }
        };
        const start = () => { void fetchData(); };
        request.current = start;
        start();
        document.addEventListener("visibilitychange", start);
        return () => {
            stopped = true;
            controller?.abort();
            clearTimeout(timer);
            document.removeEventListener("visibilitychange", start);
        };
    }, [load, interval]);

    return {data: result?.load === load ? result.data : null, error: result?.load === load && result.error, refresh};
}
