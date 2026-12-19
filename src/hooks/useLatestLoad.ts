"use client";

import {useCallback, useEffect, useRef} from "react";

type Read = (isCurrent: () => boolean, quiet: boolean) => Promise<void>;

// Scope automatic and manual reads to the current inputs. A response may
// update state only until a newer request starts or the component unmounts.
export function useLatestLoad(read: Read) {
    const active = useRef<{read: Read; version: number} | null>(null);
    const refresh = useCallback(async (quiet = false) => {
        const scope = active.current;
        if (!scope) return;
        const version = ++scope.version;
        await scope.read(() => active.current === scope && scope.version === version, quiet);
    }, []);

    useEffect(() => {
        active.current = {read, version: 0};
        void refresh();
        return () => { active.current = null; };
    }, [read, refresh]);

    return refresh;
}
