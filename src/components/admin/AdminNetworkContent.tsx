"use client";
import { useLocale, useTranslations } from "next-intl";
import { Activity, Users, Clock, ArrowUpDown, RefreshCw } from "lucide-react";
import { useAdminCapabilities } from "./adminCapabilities";
import { useReading, useSessions } from "./networkData";
import type { ProxyNode } from "./AdminProxyNodes";
import type { Status } from "./ContentProtection";
import type { DNSNode, EdgeAgent } from "./Infrastructure";

function Meter({
  label,
  value,
  max,
  display,
}: {
  label: string;
  value: number;
  max: number;
  display: string;
}) {
  return (
    <div className="mt-4">
      <div className="mb-1 flex justify-between gap-3">
        <span>{label}</span>
        <bdi>{display}</bdi>
      </div>
      <progress
        aria-label={label}
        value={value}
        max={max || 1}
        className="block h-2 w-full overflow-hidden rounded-full"
      />
    </div>
  );
}

export function Traffic() {
  const t = useTranslations("Network"),
    locale = useLocale();
  const { data, isError, isPending, dataUpdatedAt } = useSessions();
  const items = data?.items;
  const total = (key: "UploadBytes" | "DownloadBytes") =>
    items?.reduce(
      (sum, s) => sum + (Number.isFinite(s[key]) ? s[key] : NaN),
      0,
    ) ?? NaN;
  const up = total("UploadBytes"),
    down = total("DownloadBytes");
  const unit = new Intl.NumberFormat(locale, {
    style: "unit",
    unit: "megabyte",
    maximumFractionDigits: 3,
  });
  return (
    <section className="network-panel">
      <h2>{t("traffic")}</h2>
      {isPending ? (
        t("loading")
      ) : isError || !Number.isFinite(up + down) ? (
        t("unknown")
      ) : !items?.length ? (
        t("empty")
      ) : (
        <>
          <Meter
            label={t("upload")}
            value={up}
            max={Math.max(up, down)}
            display={unit.format(up / 1e6)}
          />
          <Meter
            label={t("download")}
            value={down}
            max={Math.max(up, down)}
            display={unit.format(down / 1e6)}
          />
          <p className="mt-3 text-xs text-muted-foreground">
            {t("sample")} · {new Date(dataUpdatedAt).toLocaleString(locale)}
          </p>
          {items.length === 500 && <p>{t("partial")}</p>}
        </>
      )}
    </section>
  );
}

export default function AdminNetworkContent() {
  const t = useTranslations("Network");
  const canProtect = useAdminCapabilities().includes("domain_policies");
  const dns = useReading<{ nodes: DNSNode[] }>("dns-controls");
  const agents = useReading<{ agents: EdgeAgent[] }>("agents");
  const queries = useReading<{ total: number }>(
    "dns-queries?page=1&pageSize=1",
  );
  const protection = useReading<Status>("content-protection", canProtect);
  const sessions = useSessions();
  const proxy = useReading<ProxyNode[]>("proxy/nodes");
  const pool = proxy.isError
    ? undefined
    : proxy.data?.filter((n) => n.online && !n.disabled);
  const available =
    pool?.length &&
    pool.every(
      (n) => Number.isFinite(n.capacity) && Number.isFinite(n.sessions),
    )
      ? pool.reduce(
          (count, n) => count + Math.max(0, n.capacity - n.sessions),
          0,
        )
      : undefined;
  const readings = [
    proxy,
    dns,
    agents,
    queries,
    sessions,
    ...(canProtect ? [protection] : []),
  ];
  const fleet =
    !dns.isError && !agents.isError && dns.data?.nodes && agents.data?.agents
      ? [...dns.data.nodes, ...agents.data.agents]
      : undefined;
  const online = fleet?.filter((n) => n.online).length;
  const items = sessions.isError ? undefined : sessions.data?.items;
  const users = items && new Set(items.map((s) => s.UserID)).size;
  const unknown = t("unknown");
  const metrics = [
    [
      Activity,
      "health",
      fleet?.length ? `${online} / ${fleet.length}` : unknown,
    ],
    [Users, "users", users],
    [Clock, "active", items?.length],
    [ArrowUpDown, "today", unknown],
  ] as const;
  const modes = ["gaming", "developer", "proxy"] as const;
  const indirect = items?.some((s) => !modes.some((m) => m === s.Mode));
  const nodes = protection.isError ? undefined : protection.data?.nodes;
  return (
    <main className="space-y-4 text-sm">
      <header className="flex items-center justify-between gap-3">
        <h1 className="text-xl font-bold">{t("title")}</h1>
        <button
          className="inline-flex items-center gap-2 rounded-lg border px-3 py-2"
          disabled={readings.some((q) => q.isFetching)}
          onClick={() => readings.forEach((q) => void q.refetch())}
        >
          <RefreshCw size={15} />
          {t("refresh")}
        </button>
      </header>
      {readings.some((q) => q.isError) && <p role="alert">{t("stale")}</p>}
      {readings.some((q) => q.isPending) && <p role="status">{t("loading")}</p>}
      {items?.length === 500 && <p>{t("partial")}</p>}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {metrics.map(([Icon, key, value]) => (
          <div key={key} className="network-panel">
            <div className="flex items-center gap-2 text-muted-foreground">
              <Icon size={17} />
              {t(key)}
            </div>
            <bdi className="mt-2 block text-lg font-semibold tabular-nums">
              {value ?? unknown}
            </bdi>
          </div>
        ))}
      </div>
      <div className="grid gap-3 md:grid-cols-2">
        <section className="network-panel">
          <h2>{t("modes")}</h2>
          {modes.map((mode) => {
            const count =
              items &&
              new Set(items.filter((s) => s.Mode === mode).map((s) => s.UserID))
                .size;
            return count === undefined ||
              (!count && indirect && mode !== "proxy") ? (
              <p className="mt-3 flex justify-between" key={mode}>
                {t(mode)}
                <span>{unknown}</span>
              </p>
            ) : (
              <Meter
                key={mode}
                label={t(mode)}
                value={count}
                max={users ?? 1}
                display={String(count)}
              />
            );
          })}
          {indirect && (
            <p className="mt-3 text-xs text-muted-foreground">
              {t("unmapped")}
            </p>
          )}
        </section>
        <Traffic />
        <section className="network-panel">
          <h2>{t("capacity")}</h2>
          {(["sniCapacity", "routeCapacity", "proxyCapacity"] as const).map(
            (field, index) => {
              const list = agents.data?.agents?.filter((a) =>
                field === "proxyCapacity"
                  ? a.proxyCapacity != null
                  : a.proxyCapacity == null || a[field] > 0,
              );
              return (
                <p className="mt-3 flex justify-between" key={field}>
                  {["SNI", "Full Route", t("proxy")][index]}
                  <bdi>
                    {!agents.isError &&
                    list?.length &&
                    list.every((a) => Number.isFinite(a[field]))
                      ? list.reduce((sum, a) => sum + a[field]!, 0)
                      : unknown}
                  </bdi>
                </p>
              );
            },
          )}
          <p className="mt-3 text-xs text-muted-foreground">{t("limits")}</p>
          {pool && available !== undefined && (
            <p className="mt-2">
              {t("slots", {
                used: pool.reduce((count, n) => count + n.sessions, 0),
                free: available,
              })}
            </p>
          )}
        </section>
        <section className="network-panel">
          <h2>{t("monitor")}</h2>
          <p className="mt-3 flex justify-between">
            {t("dns")}
            <bdi>
              {queries.isError ? unknown : (queries.data?.total ?? unknown)}
            </bdi>
          </p>
          {canProtect && (
            <p className="mt-3 flex justify-between">
              {t("ready")}
              <bdi>
                {nodes?.length
                  ? `${nodes.filter((n) => n.ready).length} / ${nodes.length}`
                  : unknown}
              </bdi>
            </p>
          )}
          <p className="mt-3 flex justify-between text-[var(--connection-warning)]">
            {t("offline")}
            <bdi>
              {fleet?.length && online !== undefined
                ? fleet.length - online
                : unknown}
            </bdi>
          </p>
        </section>
      </div>
    </main>
  );
}
