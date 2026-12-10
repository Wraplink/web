import {Activity, Loader2} from "lucide-react";
import {useCallback, useId, useState} from "react";
import {useTranslations} from "next-intl";

import {Button} from "@/components/ui/button";
import {
    getSessionHistory, sessionHistoryRanges, type SessionHistory, type SessionHistoryRange,
} from "@/lib/api/network-sessions";
import {getSessionSteps} from "./session-presentation";
import {useSessionResource} from "./useSessionResource";

export default function SessionTimeline({locale, current}: {locale: string; current: number | null}) {
    const t = useTranslations("ConnectionPage.sessions");
    const [range, setRange] = useState<SessionHistoryRange>("24h");
    const load = useCallback((signal: AbortSignal) => getSessionHistory(range, signal), [range]);
    const {data, error, refresh} = useSessionResource(load, 60_000);
    const number = new Intl.NumberFormat(locale, {maximumFractionDigits: 2});
    const format = (value: number | null | undefined) => value == null ? "—" : number.format(value);

    return (
        <section className="mt-6 rounded-3xl border border-border bg-card p-4 text-card-foreground sm:p-6" aria-labelledby="session-activity">
            <div className="flex flex-wrap items-center justify-between gap-4">
                <h2 id="session-activity" className="flex items-center gap-2 text-lg font-semibold">
                    <Activity className="size-5 text-(--connection-accent)" aria-hidden="true"/>{t("timeline")}
                </h2>
                <div className="flex flex-wrap gap-1 rounded-xl bg-muted p-1" role="group" aria-label={t("range")}>
                    {sessionHistoryRanges.map((item) => (
                        <Button key={item} type="button" size="sm" variant={range === item ? "default" : "ghost"}
                                aria-pressed={range === item} onClick={() => setRange(item)}>
                            {t(`ranges.${item}`)}
                        </Button>
                    ))}
                </div>
            </div>
            <dl className="mt-5 grid grid-cols-3 gap-2 sm:gap-4">
                <div><dt className="text-sm text-muted-foreground">{t("current")}</dt><dd className="text-xl font-semibold tabular-nums">{format(current)}</dd></div>
                <div><dt className="text-sm text-muted-foreground">{t("peak")}</dt><dd className="text-xl font-semibold tabular-nums">{format(data?.peak)}</dd></div>
                <div><dt className="text-sm text-muted-foreground">{t("average")}</dt><dd className="text-xl font-semibold tabular-nums">{format(data?.average)}</dd></div>
            </dl>
            {error && (
                <div role="alert" className="mt-4 flex flex-wrap items-center gap-2 text-sm text-destructive">
                    {t("historyError")} <Button variant="outline" size="sm" onClick={refresh}>{t("retry")}</Button>
                </div>
            )}
            {data?.peak != null ? <SessionChart key={range} history={data} locale={locale}/> : (
                <div role="status" className="mt-4 flex min-h-40 items-center justify-center gap-2 rounded-xl border border-dashed border-border p-4 text-center text-sm text-muted-foreground">
                    {!data && !error && <Loader2 className="size-4 motion-safe:animate-spin" aria-hidden="true"/>}
                    {t(data ? "historyEmpty" : error ? "unavailable" : "loadingHistory")}
                </div>
            )}
        </section>
    );
}

function SessionChart({history, locale}: {history: SessionHistory; locale: string}) {
    const t = useTranslations("ConnectionPage.sessions");
    const gradient = useId();
    const [selection, setSelection] = useState<number | null>(null);
    const {points, peak, bucketSeconds} = history;
    const point = selection === null ? null : points[selection];
    const rtl = locale === "fa";
    const height = 100;
    const width = points.length;
    const runs = getSessionSteps(points.map(({count}) => count), height, peak ?? 0, rtl);
    const date = new Intl.DateTimeFormat(locale, {month: "short", day: "numeric", hour: "numeric", minute: "2-digit"});
    const number = new Intl.NumberFormat(locale);
    const description = point
        ? `${date.format(new Date(point.at))} · ${point.count === null ? t("noObservation") : t("tooltipCount", {count: point.count, observations: point.observations})}`
        : t("explore");
    const position = selection === null ? null : rtl ? width - selection - 0.5 : selection + 0.5;

    return (
        <figure className="mt-5">
            <div className="mb-2 flex min-h-8 flex-wrap items-center justify-between gap-x-3 text-xs text-muted-foreground">
                <span>{description}</span>
                <span>{t("bucketPeak")}</span>
            </div>
            <div className="grid grid-cols-[auto_minmax(0,1fr)] items-stretch gap-2">
                <div className="flex flex-col justify-between text-xs tabular-nums text-muted-foreground" aria-hidden="true">
                    <span>{number.format(Math.max(peak ?? 0, 1))}</span><span>{number.format(0)}</span>
                </div>
                <div className="relative rounded-md bg-muted/40 ring-1 ring-border focus-within:ring-2 focus-within:ring-violet-500">
                    <svg aria-hidden="true" viewBox={`0 0 ${width} ${height}`} preserveAspectRatio="none" className="block h-36 w-full overflow-visible sm:h-48">
                        <defs><linearGradient id={gradient} x2="0" y2="1">
                            <stop stopColor="var(--color-violet-500)" stopOpacity=".4"/>
                            <stop offset="1" stopColor="var(--color-cyan-500)" stopOpacity=".08"/>
                        </linearGradient></defs>
                        {[0, 50, 100].map((y) => <path key={y} d={`M 0 ${y} H ${width}`} className="stroke-border" vectorEffect="non-scaling-stroke"/>)}
                        {runs.map(({line, area}) => (
                            <g key={line}>
                                <path d={area} fill={`url(#${gradient})`}/>
                                <path d={line} fill="none" className="stroke-(--connection-accent)" strokeWidth="2" vectorEffect="non-scaling-stroke"/>
                            </g>
                        ))}
                        {position !== null && <path d={`M ${position} 0 V ${height}`} className="stroke-foreground" strokeDasharray="3 4" vectorEffect="non-scaling-stroke"/>}
                    </svg>
                    <div className="absolute inset-0"
                         onPointerLeave={() => setSelection(null)}
                         onPointerMove={(event) => {
                             const {left, width: pixels} = event.currentTarget.getBoundingClientRect();
                             const ratio = (event.clientX - left) / pixels;
                             setSelection(Math.max(0, Math.min(width - 1, Math.floor((rtl ? 1 - ratio : ratio) * width))));
                         }}>
                        <input type="range" min={0} max={width - 1} value={selection ?? width - 1}
                               aria-label={t("explore")} aria-valuetext={description}
                               onFocus={() => setSelection((selected) => selected ?? width - 1)}
                               onBlur={() => setSelection(null)}
                               onChange={(event) => setSelection(event.currentTarget.valueAsNumber)}
                               className="absolute inset-0 m-0 h-full w-full cursor-crosshair opacity-0"/>
                    </div>
                </div>
            </div>
            <figcaption className="mt-3 flex flex-wrap justify-between gap-2 text-xs text-muted-foreground">
                <time dateTime={points[0].at}>{date.format(new Date(points[0].at))}</time>
                <time dateTime={new Date(Date.parse(points.at(-1)!.at) + bucketSeconds * 1000).toISOString()}>
                    {date.format(Date.parse(points.at(-1)!.at) + bucketSeconds * 1000)}
                </time>
            </figcaption>
        </figure>
    );
}
