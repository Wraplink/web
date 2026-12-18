"use client";
import {useSearchParams} from "next/navigation";
import ConnectionLifecycle from "./ConnectionLifecycle";
import AdminProxyNodes from "./AdminProxyNodes";
import AdminIPReservations from "./AdminIPReservations";
import { useAdminCapabilities } from "./adminCapabilities";
import { Link } from "@/i18n/navigation";
import { useState } from "react";
import { useReading } from "./networkData";
import { useTranslations, useLocale } from "next-intl";
import { apiClient } from "@/lib/api/client";

type RouteIP = {
  agentId: string;
  publicIp: string;
  enabled: boolean;
  lastSeenAt: string | null;
  domain: string;
  state: string;
};
type ForwardingHealth = {
  targetIp: string;
  protocol: "tcp" | "udp";
  status: string;
  latencyMs: number | null;
  lastCheckedAt: string | null;
  lastSuccessAt: string | null;
};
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
export type EdgeAgent = {
  id: string;
  region: string;
  status: string;
  sniCapacity: number;
  routeCapacity: number;
  proxyCapacity?: number;
  registeredAt: string;
  lastSeenAt: string;
  online: boolean;
  fullRouteStatus?: string;
  forwardingHealth?: ForwardingHealth[];
};
export type DNSNode = {
  id: string;
  region: string;
  addresses: string[];
  lastSeenAt: string;
  online: boolean;
};

type FullRouteStatus =
  "active" | "offline" | "unavailable" | "disabled" | "provisioned" | "unknown";
function fullRouteStatus(
  agent: EdgeAgent,
  activeAgents: ReadonlySet<string>,
): FullRouteStatus {
  if (!agent.online) return "offline";
  if (activeAgents.has(agent.id)) return "active";
  if (
    agent.fullRouteStatus === "disabled" ||
    agent.fullRouteStatus === "unavailable" ||
    agent.fullRouteStatus === "provisioned"
  )
    return agent.fullRouteStatus;
  return "unknown";
}
export default function Infrastructure() {
  const permissions = useAdminCapabilities();
  const canManage = permissions.includes("nodes_delete");
  const locale = useLocale();
  const t = useTranslations("Network");
  const dns = useReading<{ nodes: DNSNode[] }>("dns-controls");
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
  const queries = [dns, health, inventory];
  const loading = queries.some((q) => q.isPending);
  const checkingNodes = queries.some((q) => q.isFetching);
  const error = queries.some((q) => q.isError);
  const nodes = dns.data?.nodes ?? [];
  const agents = health.data?.agents ?? [];
  const routeIPs = inventory.data?.addresses ?? [];
  const [region, setRegion] = useState("");
  const [status, setStatus] = useState(useSearchParams().get("status")==="offline"?"offline":"");
  const [sort, setSort] = useState("id");
  const [page, setPage] = useState(1);
  const [ipPage, setIpPage] = useState(1);
  const [networkSearch, setNetworkSearch] = useState("");
  const [nodeType, setNodeType] = useState<"all" | "dns" | "edge" | "proxy">(
    "all",
  );
  const [fullRouteFilter, setFullRouteFilter] = useState<
    "all" | FullRouteStatus
  >("all");
  const [deleteError, setDeleteError] = useState("");
  const [deletingNode, setDeletingNode] = useState<string | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<{
    id: string;
    type: "dns" | "edge" | "proxy";
    region: string;
  } | null>(null);

  const normalizedNetworkSearch = networkSearch.trim().toLowerCase();
  const activeRouteAgents = new Set(
    routeIPs
      .filter((ip) => ip.enabled && ip.domain && ip.state === "active")
      .map((ip) => ip.agentId),
  );
  const unifiedNodes = [
    ...nodes.map((node) => ({
      key: "dns:" + node.id,
      id: node.id,
      type: "dns" as const,
      region: node.region,
      online: node.online,
      addresses: node.addresses.join(", "),
      capacity: "—",
      fullRoute: null as FullRouteStatus | null,
      lastSeenAt: node.lastSeenAt,
    })),
    ...agents.map((agent) => ({
      key: "edge:" + agent.id,
      id: agent.id,
      type:
        agent.proxyCapacity == null ? ("edge" as const) : ("proxy" as const),
      region: agent.region,
      online: agent.online,
      edge: agent.sniCapacity > 0 || agent.routeCapacity > 0,
      addresses: "—",
      capacity:
        [
          agent.sniCapacity != null && "SNI " + agent.sniCapacity,
          agent.routeCapacity != null && "Full Route " + agent.routeCapacity,
          agent.proxyCapacity != null && t("proxy") + " " + agent.proxyCapacity,
        ]
          .filter(Boolean)
          .join(" · ") || "—",
      fullRoute:
        agent.proxyCapacity == null || agent.routeCapacity > 0
          ? fullRouteStatus(agent, activeRouteAgents)
          : (null as FullRouteStatus | null),
      lastSeenAt: agent.lastSeenAt,
    })),
  ];
  const visibleNodes = unifiedNodes
    .filter(
      (node) =>
        (!region || node.region === region) &&
        (!status || node.online === (status === "online")) &&
        (nodeType === "all" ||
          node.type === nodeType ||
          (nodeType === "edge" && "edge" in node && node.edge)) &&
        (fullRouteFilter === "all" || node.fullRoute === fullRouteFilter) &&
        [
          node.id,
          node.type,
          node.type === "dns" ? "dns control" : "edge agent",
          node.region,
          node.addresses,
          node.capacity,
          node.online ? "online" : "offline",
          node.fullRoute || "",
        ].some((value) =>
          value.toLowerCase().includes(normalizedNetworkSearch),
        ),
    )
    .sort((a, b) =>
      sort === "last"
        ? b.lastSeenAt.localeCompare(a.lastSeenAt)
        : sort === "region"
          ? a.region.localeCompare(b.region)
          : a.id.localeCompare(b.id),
    );
  const visibleRouteIPs = routeIPs.filter((item) =>
    [
      item.agentId,
      item.publicIp,
      item.domain,
      item.state,
      item.enabled ? "enabled" : "disabled",
    ].some((value) => value.toLowerCase().includes(normalizedNetworkSearch)),
  );
  const [proxyVersion, setProxyVersion] = useState(0);
  const refreshNodes = () => Promise.all(queries.map((q) => q.refetch()));
  const pages = (count: number) => Math.max(1, Math.ceil(count / 25));
  const current = Math.min(page, pages(visibleNodes.length));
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
  async function removeNode() {
    if (!deleteTarget || deletingNode) return;
    const target = deleteTarget;
    setDeletingNode(target.type + ":" + target.id);
    setDeleteError("");
    try {
      await apiClient.delete(
        `/api/v1/admin/network/nodes/${target.type}/${encodeURIComponent(target.id)}`,
      );
      setDeleteTarget(null);
      if (target.type === "proxy") setProxyVersion((value) => value + 1);
      await refreshNodes();
    } catch (e) {
      const response = (
        e as {
          response?: {
            status?: number;
            data?: { code?: string; error?: string };
          };
        }
      ).response;
      const { code, error } = response?.data ?? {};
      const fa: Record<string, string> = {
        node_online:
          "نود آنلاین است. ابتدا ارسال ضربان را متوقف کنید و منتظر آفلاین شدن بمانید.",
        node_not_found: "نود یافت نشد. فهرست را تازه کنید.",
        route_assignments: "ابتدا تخصیص‌های مسیریابی این نود را آزاد کنید.",
        active_sessions:
          "ابتدا اتصال‌های فعال را قطع کنید یا منتظر انقضای آن‌ها بمانید.",
        pending_disconnect: "منتظر پایان یا انقضای فرمان قطع اتصال بمانید.",
        active_allocations:
          "تخصیص‌های فعال را منتقل کنید یا منتظر انقضای آن‌ها بمانید.",
        active_tickets: "منتظر انقضای مجوزهای تونل پروکسی بمانید.",
        active_reservations: "منتظر تسویه یا انقضای رزروهای پهنای باند بمانید.",
      };
      const fallback =
        locale === "fa"
          ? "اتصال را بررسی و فهرست را تازه کنید."
          : "Check your connection, refresh the list and retry.";
      const reason =
        typeof error === "string" && error.trim() ? error : fallback;
      setDeleteError(
        response?.status === 403
          ? locale === "fa"
            ? "دسترسی مدیر لازم است."
            : "Administrator permission required."
          : locale === "fa" && code && Object.hasOwn(fa, code)
            ? fa[code]
            : reason,
      );
    } finally {
      setDeletingNode(null);
    }
  }
  return (
    <main>
      <header className="flex items-center justify-between">
        <h1 className="text-xl font-bold">{t("infra")}</h1>
        <button
          onClick={() => void refreshNodes()}
          disabled={checkingNodes}
          className="rounded border px-3 py-2"
        >
          {t("refresh")}
        </button>
      </header>
      {error && <p role="alert">{t("stale")}</p>}
      <section className="mt-8 rounded-xl border border-white/15 p-5">
        <h2 className="font-semibold">
          {locale === "fa"
            ? "وضعیت کنترلرهای DNS و عامل‌های شبکه"
            : "DNS controllers and Edge Agents"}
        </h2>
        <p className="mt-2 text-sm text-gray-400">
          {locale === "fa"
            ? "نمای یکپارچه وضعیت و آخرین فعالیت ثبت‌شده در بک‌اند"
            : "Unified Backend-reported status and last activity"}
        </p>
        {!loading && !error && (
          <div className="mt-4 flex flex-wrap gap-3 text-sm">
            <span>
              {locale === "fa" ? "آنلاین" : "Online"}:{" "}
              {unifiedNodes.filter((n) => n.online).length}
            </span>
            <span>
              {locale === "fa" ? "آفلاین" : "Offline/stale"}:{" "}
              {unifiedNodes.filter((n) => !n.online).length}
            </span>
            <span>
              {locale === "fa" ? "مجموع" : "Total"}: {unifiedNodes.length}
            </span>
          </div>
        )}
        <div
          className="mt-4 grid gap-2 sm:grid-cols-2 lg:grid-cols-3"
          onChange={() => {
            setPage(1);
            setIpPage(1);
          }}
        >
          <label className="block min-w-0 flex-1 text-sm">
            {locale === "fa" ? "جست‌وجوی شبکه" : "Search network"}
            <input
              type="search"
              value={networkSearch}
              onChange={(e) => setNetworkSearch(e.target.value)}
              placeholder={
                locale === "fa"
                  ? "شناسه، نوع، منطقه، IP یا وضعیت"
                  : "ID, type, region, IP or status"
              }
              className="mt-2 block w-full rounded-lg border border-white/20 bg-transparent p-3"
            />
          </label>
          <label className="block text-sm">
            {locale === "fa" ? "نوع" : "Type"}
            <select
              value={nodeType}
              onChange={(e) =>
                setNodeType(e.target.value as "all" | "dns" | "edge" | "proxy")
              }
              className="mt-2 block w-full rounded-lg border border-white/20 bg-slate-950 p-3"
            >
              <option value="all">
                {locale === "fa" ? "همه" : "All types"}
              </option>
              <option value="dns">DNS Control</option>
              <option value="edge">Edge Agent</option>
              <option value="proxy">Proxy</option>
            </select>
          </label>
          <label className="block text-sm">
            {locale === "fa" ? "وضعیت Full Route" : "Full Route status"}
            <select
              value={fullRouteFilter}
              onChange={(e) =>
                setFullRouteFilter(e.target.value as "all" | FullRouteStatus)
              }
              className="mt-2 block w-full rounded-lg border border-white/20 bg-slate-950 p-3"
            >
              <option value="all">{locale === "fa" ? "همه" : "All"}</option>
              <option value="active">
                {locale === "fa" ? "مسیر فعال" : "Active route"}
              </option>
              <option value="provisioned">
                {locale === "fa" ? "آماده تخصیص" : "Ready for allocation"}
              </option>
              <option value="disabled">
                {locale === "fa" ? "غیرفعال" : "Disabled"}
              </option>
              <option value="offline">
                {locale === "fa" ? "آفلاین" : "Offline"}
              </option>
              <option value="unavailable">
                {locale === "fa" ? "بدون آی‌پی مسیر" : "Unavailable"}
              </option>
              <option value="unknown">
                {locale === "fa" ? "نامشخص" : "Unknown"}
              </option>
            </select>
          </label>
          <label>
            {t("region")}
            <select value={region} onChange={(e) => setRegion(e.target.value)}>
              <option value="">{t("all")}</option>
              {Array.from(
                new Set(unifiedNodes.map((n) => n.region).filter(Boolean)),
              )
                .sort()
                .map((r) => (
                  <option key={r}>{r}</option>
                ))}
            </select>
          </label>
          <label>
            {t("status")}
            <select value={status} onChange={(e) => setStatus(e.target.value)}>
              <option value="">{t("all")}</option>
              <option value="online">{t("online")}</option>
              <option value="offline">{t("offline")}</option>
            </select>
          </label>
          <label>
            {t("sort")}
            <select value={sort} onChange={(e) => setSort(e.target.value)}>
              {(["id", "region", "last"] as const).map((key) => (
                <option key={key} value={key}>
                  {t(key)}
                </option>
              ))}
            </select>
          </label>
        </div>
        {loading ? (
          <p className="mt-5">
            {locale === "fa" ? "در حال بارگذاری…" : "Loading network nodes…"}
          </p>
        ) : (
          <div className="mt-5 overflow-x-auto">
            <table
              className="w-full text-start text-sm"
              dir={locale === "fa" ? "rtl" : "ltr"}
            >
              <thead>
                <tr>
                  <th scope="col" className="p-2">
                    {locale === "fa" ? "شناسه" : "Node"}
                  </th>
                  <th scope="col" className="p-2">
                    {locale === "fa" ? "نوع" : "Type"}
                  </th>
                  <th scope="col" className="p-2">
                    {locale === "fa" ? "منطقه" : "Region"}
                  </th>
                  <th scope="col" className="p-2">
                    {locale === "fa" ? "وضعیت" : "Health"}
                  </th>
                  <th scope="col" className="p-2">
                    {locale === "fa" ? "آدرس‌های DNS" : "DNS addresses"}
                  </th>
                  <th scope="col" className="p-2">
                    {locale === "fa" ? "وضعیت Full Route" : "Full Route status"}
                  </th>
                  <th scope="col" className="p-2">
                    {locale === "fa" ? "ظرفیت" : "Capacity"}
                  </th>
                  <th scope="col" className="p-2">
                    {locale === "fa" ? "آخرین فعالیت" : "Last activity"}
                  </th>
                  {canManage && (
                    <th scope="col" className="p-2">
                      {locale === "fa" ? "عملیات" : "Actions"}
                    </th>
                  )}
                </tr>
              </thead>
              <tbody>
                {visibleNodes
                  .slice((current - 1) * 25, current * 25)
                  .map((node) => (
                    <tr key={node.key} className="border-t border-white/10">
                      <td className="p-2 font-medium">
                        <details>
                          <summary className="cursor-pointer text-[var(--connection-cyan)]">
                            {node.id}
                          </summary>
                          <div className="min-w-48 rounded bg-muted p-3">
                            {node.region} · {node.addresses} · {node.capacity}
                            <br />
                            {routeIPs
                              .filter(
                                (ip) =>
                                  ip.agentId === node.id && node.type !== "dns",
                              )
                              .map((ip) => (
                                <div key={ip.publicIp}>
                                  {ip.publicIp} {ip.domain}
                                </div>
                              ))}
                          </div>
                        </details>
                      </td>
                      <td className="p-2">
                        {node.type === "dns"
                          ? "DNS Control"
                          : node.type === "proxy"
                            ? "Proxy"
                            : "Edge Agent"}
                      </td>
                      <td className="p-2">{node.region || "—"}</td>
                      <td
                        className={
                          node.online
                            ? "p-2 text-green-400"
                            : "p-2 text-amber-300"
                        }
                      >
                        {error
                          ? t("unknown")
                          : node.online
                            ? locale === "fa"
                              ? "آنلاین"
                              : "Online"
                            : locale === "fa"
                              ? "آفلاین / قدیمی"
                              : "Offline / stale"}
                      </td>
                      <td className="p-2">{node.addresses || "—"}</td>
                      <td
                        className={
                          node.fullRoute === "active" ||
                          node.fullRoute === "provisioned"
                            ? "p-2 text-green-400"
                            : node.fullRoute === "offline"
                              ? "p-2 text-red-400"
                              : "p-2 text-amber-300"
                        }
                      >
                        {error
                          ? t("unknown")
                          : node.fullRoute === null
                            ? "—"
                            : node.fullRoute === "active"
                              ? locale === "fa"
                                ? "مسیر فعال"
                                : "Active route"
                              : node.fullRoute === "provisioned"
                                ? locale === "fa"
                                  ? "آماده تخصیص"
                                  : "Ready for allocation"
                                : node.fullRoute === "offline"
                                  ? locale === "fa"
                                    ? "آفلاین"
                                    : "Offline"
                                  : node.fullRoute === "disabled"
                                    ? locale === "fa"
                                      ? "غیرفعال"
                                      : "Disabled"
                                    : node.fullRoute === "unknown"
                                      ? locale === "fa"
                                        ? "نامشخص (نیازمند به‌روزرسانی بک‌اند)"
                                        : "Unknown (update backend)"
                                      : locale === "fa"
                                        ? "ناموجود"
                                        : "Unavailable"}
                      </td>
                      <td className="p-2">{node.capacity}</td>
                      <td className="p-2">
                        {node.lastSeenAt
                          ? new Date(node.lastSeenAt).toLocaleString(locale)
                          : "—"}
                      </td>
                      {canManage && (
                        <td className="p-2">
                          <button
                            type="button"
                            disabled={error || node.online || !!deletingNode}
                            onClick={() => {
                              setDeleteError("");
                              setDeleteTarget({
                                id: node.id,
                                type: node.type,
                                region: node.region,
                              });
                            }}
                            className="rounded border border-red-400/50 px-3 py-1 text-red-300 disabled:cursor-not-allowed disabled:opacity-30"
                            title={
                              node.online
                                ? locale === "fa"
                                  ? "نود آنلاین قابل حذف نیست"
                                  : "Online nodes cannot be removed"
                                : undefined
                            }
                          >
                            {locale === "fa" ? "حذف" : "Remove"}
                          </button>
                        </td>
                      )}
                    </tr>
                  ))}
              </tbody>
            </table>
            {!error && visibleNodes.length === 0 && (
              <p className="mt-4 text-sm text-gray-400">
                {locale === "fa"
                  ? "موردی مطابق فیلترها یافت نشد."
                  : "No network nodes match your filters."}
              </p>
            )}
          </div>
        )}
        {pager(visibleNodes.length, current, setPage)}
      </section>
      {deleteTarget && (
        <dialog
          ref={(element) => {
            if (element && !element.open) element.showModal();
          }}
          onCancel={(event) => {
            event.preventDefault();
            if (!deletingNode) setDeleteTarget(null);
          }}
          aria-modal="true"
          aria-labelledby="delete-node-title"
          className="fixed inset-0 m-auto max-w-[95vw] rounded-xl bg-transparent text-foreground backdrop:bg-black/70"
        >
          <div className="w-full max-w-md rounded-xl border border-white/20 bg-slate-950 p-6">
            <h2 id="delete-node-title" className="text-lg font-semibold">
              {locale === "fa" ? "تأیید حذف نود" : "Confirm node removal"}
            </h2>
            <p className="mt-3 text-sm text-gray-300">
              {deleteTarget.id} ·{" "}
              {deleteTarget.type === "dns"
                ? "DNS Control"
                : deleteTarget.type === "proxy"
                  ? "Proxy Node"
                  : "Edge Agent"}{" "}
              · {deleteTarget.region || "—"}
            </p>
            <p className="mt-3 text-sm text-amber-200">
              {locale === "fa"
                ? "حذف فقط برای نود آفلاین و بدون تخصیص مسیریابی مجاز است. آدرس‌های مسیریابی بدون تخصیص نیز حذف می‌شوند."
                : "Only offline nodes without route assignments can be removed. Unassigned route IPs are also removed."}
            </p>
            {deleteError && (
              <p role="alert" className="mt-3 text-sm text-red-400">
                {deleteError}
              </p>
            )}
            <div className="mt-6 flex justify-end gap-3">
              <button
                type="button"
                disabled={!!deletingNode}
                onClick={() => setDeleteTarget(null)}
                className="rounded-lg border px-4 py-2"
              >
                {locale === "fa" ? "انصراف" : "Cancel"}
              </button>
              <button
                type="button"
                disabled={!!deletingNode}
                onClick={() => void removeNode()}
                className="rounded-lg bg-red-700 px-4 py-2 text-white disabled:opacity-50"
              >
                {deletingNode
                  ? locale === "fa"
                    ? "در حال حذف…"
                    : "Removing…"
                  : locale === "fa"
                    ? "حذف نود"
                    : "Remove node"}
              </button>
            </div>
          </div>
        </dialog>
      )}
      <section className="network-panel mt-4">
        <h2>{t("inventory")}</h2>
        <p className="mt-2 text-sm text-gray-400">
          {locale === "fa"
            ? "سلامت TCP و UDP مستقل از تخصیص مسیر است؛ نتیجه بدون آزمون معتبر، تأیید نشده نمایش داده می‌شود."
            : "TCP and UDP health are independent of route allocation. Missing or expired probe results are unverified."}
        </p>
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
      <AdminProxyNodes key={proxyVersion} canManage={permissions.includes("proxy_update")} />
      <AdminIPReservations canRelease={permissions.includes("ip_release")} />
      {permissions.includes("lifecycle_manage") && <ConnectionLifecycle />}
      <Link
        href="/admin"
        locale={locale}
        className="mt-8 inline-block text-cyan-300"
      >
        {t("overview")}
      </Link>
    </main>
  );
}
