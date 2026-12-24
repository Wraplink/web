"use client";
import { useState } from "react";
import { useLocale, useTranslations } from "next-intl";
import { useReading } from "./networkData";
import type { EdgeAgent, RouteIP } from "./Infrastructure";

type ForwardingHealth = NonNullable<EdgeAgent["forwardingHealth"]>[number];
function ForwardingStatus({
  observedAt,
  measurement,
  locale,
  online,
}: {
  observedAt: number;
  measurement?: ForwardingHealth;
  locale: string;
  online: boolean;
}) {
  const status =
    online &&
    measurement?.lastCheckedAt &&
    observedAt - Date.parse(measurement.lastCheckedAt) <= 120000
      ? measurement.status
      : "unverified";
  const labels: Record<string, [string, string]> = {
    healthy: ["Healthy", "سالم"],
    degraded: ["Degraded", "ناپایدار"],
    unhealthy: ["Unhealthy", "ناسالم"],
    unverified: ["Unverified", "تأیید نشده"],
  };
  const colors: Record<string, string> = {
    healthy: "text-green-400",
    degraded: "text-amber-300",
    unhealthy: "text-red-400",
    unverified: "text-gray-400",
  };
  return (
    <span className="inline-flex flex-col gap-1">
      <span className={colors[status] || colors.unverified}>
        {(labels[status] || labels.unverified)[locale === "fa" ? 1 : 0]}
      </span>
      {status !== "unverified" && measurement?.latencyMs != null && (
        <span className="text-xs text-gray-400" dir="ltr">
          {measurement.latencyMs.toFixed(1)} ms
        </span>
      )}
    </span>
  );
}
export default function PublicIPInventory() {
  const locale = useLocale();
  const t = useTranslations("Network");
  const health = useReading<{ agents: EdgeAgent[] }>("agents");
  const inventory = useReading<{ addresses: RouteIP[] }>(
    "route-agent-ips",
    true,
    (data) =>
      data?.addresses.some(
        (ip) => ip.enabled && ip.domain && ip.state !== "active",
      )
        ? 3000
        : 15000,
  );
  const queries = [health, inventory];
  const loading = queries.some((q) => q.isPending);
  const error = queries.some((q) => q.isError);
  const refreshing = queries.some((q) => q.isFetching);
  const agents = health.data?.agents ?? [];
  const routeIPs = inventory.data?.addresses ?? [];
  const [search, setSearch] = useState("");
  const [ipPage, setIpPage] = useState(1);
  const normalizedNetworkSearch = search.trim().toLowerCase();
  const visibleRouteIPs = routeIPs.filter((item) =>
    [
      item.agentId,
      item.publicIp,
      item.domain,
      item.state,
      item.enabled ? "enabled" : "disabled",
    ].some((value) => value.toLowerCase().includes(normalizedNetworkSearch)),
  );
  const pages = (count: number) => Math.max(1, Math.ceil(count / 25));
  const ipCurrent = Math.min(ipPage, pages(visibleRouteIPs.length));
  function pager(count: number, index: number, change: (page: number) => void) {
    return (
      count > 25 && (
        <div className="mt-3 flex items-center justify-end gap-3">
          <button disabled={index === 1} onClick={() => change(index - 1)}>
            {t("previous")}
          </button>
          <bdi>
            {index} / {pages(count)}
          </bdi>
          <button
            disabled={index === pages(count)}
            onClick={() => change(index + 1)}
          >
            {t("next")}
          </button>
        </div>
      )
    );
  }
  return (
    <main>
      <header className="flex items-center justify-between gap-3">
        <h1 className="text-xl font-bold">{t("inventory")}</h1>
        <button
          onClick={() => void Promise.all(queries.map((q) => q.refetch()))}
          disabled={refreshing}
          className="rounded border px-3 py-2"
        >
          {t("refresh")}
        </button>
      </header>
      {error && <p role="alert">{t("stale")}</p>}
      <section className="network-panel mt-4">
        <p className="mt-2 text-sm text-gray-400">
          {locale === "fa"
            ? "سلامت TCP و UDP مستقل از تخصیص مسیر است؛ نتیجه بدون آزمون معتبر، تأیید نشده نمایش داده می‌شود."
            : "TCP and UDP health are independent of route allocation. Missing or expired probe results are unverified."}
        </p>
        <label className="mt-4 block text-sm">
          {locale === "fa" ? "جست‌وجوی آی‌پی عمومی" : "Search public IPs"}
          <input
            type="search"
            value={search}
            onChange={(event) => {
              setSearch(event.target.value);
              setIpPage(1);
            }}
            className="mt-2 block w-full rounded-lg border border-border bg-background p-3"
          />
        </label>
        {loading && <p role="status" className="mt-4">{t("loading")}</p>}
        <div className="mt-4 overflow-x-auto">
          <table className="w-full text-start text-sm">
            <thead>
              <tr>
                <th className="p-2">{t("agent")}</th>
                <th className="p-2">Public IP</th>
                <th className="p-2">{t("domain")}</th>
                <th className="p-2">{t("status")}</th>
                <th className="p-2">TCP</th>
                <th className="p-2">UDP</th>
              </tr>
            </thead>
            <tbody>
              {visibleRouteIPs
                .slice((ipCurrent - 1) * 25, ipCurrent * 25)
                .map((item) => (
                  <tr
                    key={item.agentId + item.publicIp}
                    className="border-t border-white/10"
                  >
                    <td className="p-2">{item.agentId}</td>
                    <td className="p-2">{item.publicIp}</td>
                    <td className="p-2">{item.domain || t("free")}</td>
                    <td className="p-2">
                      {!item.enabled ? t("disabled") : item.state || "—"}
                    </td>
                    {(["tcp", "udp"] as const).map((protocol) => {
                      const agent = agents.find((a) => a.id === item.agentId);
                      return (
                        <td key={protocol} className="p-2">
                          <ForwardingStatus
                            observedAt={health.dataUpdatedAt}
                            locale={locale}
                            online={!!agent?.online && item.enabled && !error}
                            measurement={agent?.forwardingHealth?.find(
                              (m) =>
                                m.targetIp === item.publicIp &&
                                m.protocol === protocol,
                            )}
                          />
                        </td>
                      );
                    })}
                  </tr>
                ))}
            </tbody>
          </table>
        </div>
        {!error && !loading && !visibleRouteIPs.length && <p>{t("empty")}</p>}
        {pager(visibleRouteIPs.length, ipCurrent, setIpPage)}
      </section>
    </main>
  );
}
