"use client";

import {useMemo, useSyncExternalStore} from "react";
import {basketSnapshot, parseBasket, subscribeBasket} from "@/lib/basket";

// Use the serialized snapshot for stable identity between writes. Undefined
// denotes server rendering, distinct from an empty basket in the browser.
export function useBasket() {
    const snapshot = useSyncExternalStore(subscribeBasket, basketSnapshot, () => undefined);
    const items = useMemo(() => parseBasket(snapshot), [snapshot]);
    return {items, loaded: snapshot !== undefined};
}
