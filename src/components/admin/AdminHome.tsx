"use client";
import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import {
  Activity,
  ChevronRight,
  Plus,
  RefreshCw,
  Clock,
  ChartColumn,
} from "lucide-react";
import { Link } from "@/i18n/navigation";
import { apiClient } from "@/lib/api/client";
import { useAdminCapabilities } from "./adminCapabilities";
import { endpoint, refresh, queueInfo, useQueues } from "./operations";

type Series = Record<string, number | string>;
type Report = {
  activity?: { kind: string; stamp: string; ref: string }[];
  users?: { total: number; daily: Series; latest: string };
  orders?: {
    statuses: Record<string, number>;
    plans: Series;
    daily: Series;
    activations: Series;
    active: number;
    expired: number;
    expiring: number;
    failed: number;
    latest: string;
    activation: string;
  };
  revenue?: {
    currency: string;
    total: string;
    previous: string;
    change_percent?: string | null;
    daily: Series;
    latest: string;
  }[];
  network?: {
    online: number;
    edgeSessions: number;
    sessions: number;
    bytes: number;
    capacity: number;
    healthy: number;
    modes: Series;
    usage: Series;
  };
};
const date = (time: number) => new Date(time).toISOString().slice(0, 10);
const day = 86400000;
function today() {
  if (!Intl.DateTimeFormat.prototype.formatToParts)
    return date(Date.now() + 12600000);
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: "Asia/Tehran",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(new Date());
  return ["year", "month", "day"]
    .map((key) => parts.find((p) => p.type === key)?.value)
    .join("-");
}
function range(preset: string) {
  const to = today();
  return {
    from:
      preset === "month"
        ? to.slice(0, 8) + "01"
        : date(Date.parse(to) - (Number(preset) - 1) * day),
    to,
  };
}
function sum(values: Series) {
  return Object.values(values).reduce<number>((s, n) => s + Number(n), 0);
}
function Chart({
  title,
  values,
  from,
  to,
}: {
  title: string;
  values: Series;
  from?: string;
  to?: string;
}) {
  const points: [string, number][] = [];
  if (from && to) {
    for (let i = Date.parse(from); i <= Date.parse(to); i += day)
      points.push([date(i), Number(values[date(i)] || 0)]);
  } else
    for (const k of Object.keys(values)) points.push([k, Number(values[k])]);
  if (!from) points.sort((a, b) => b[1] - a[1]);
  const max = Math.max(1, ...points.map((p) => p[1]));
  return (
    <article>
      <h3>{title}</h3>
      {!points.length ? (
        "—"
      ) : from ? (
        <>
          <div
            className="opsChart"
            style={{ gap: points.length > 60 ? 0 : 2 }}
            dir="ltr"
            role="img"
            aria-label={
              title + " · " + points.map(([k, v]) => k + ": " + v).join(", ")
            }
          >
            {points.map(([k, v]) => (
              <i
                key={k}
                title={k + " · " + v.toLocaleString()}
                style={{ height: (100 * v) / max + "%" }}
              />
            ))}
          </div>
          <div className="opsLine" dir="ltr">
            <small>{from}</small>
            <small>
              {max === 1 && !sum(values)
                ? 0
                : Math.max(...points.map((p) => p[1])).toLocaleString()}
            </small>
            <small>{to}</small>
          </div>
        </>
      ) : (
        points.map(([k, v]) => (
          <div key={k}>
            <div className="opsLine">
              <span>{k}</span>
              <b>{v.toLocaleString()}</b>
            </div>
            <progress max={max} value={v} aria-label={k} />
          </div>
        ))
      )}
    </article>
  );
}
const shortcuts = [
  ["financial_reports_view", "financial-reports", "Financial reports", "گزارش مالی"],
  ["users", "users", "Manage users", "مدیریت کاربران"],
  ["plans_save", "plans", "Create plan", "ایجاد پلن"],
  ["orders", "orders?queue=pending", "Pending orders", "سفارش‌های در انتظار"],
  ["receipts_view", "crypto-transactions", "Crypto Transactions", "تراکنش‌های رمزارز"],
  ["methods_view", "crypto-payments", "Crypto Payments", "پرداخت رمزارزی"],
  ["receipts_view", "payment-reviews", "Review payments", "بررسی پرداخت‌ها"],
  ["tickets_view", "support?status=open", "Open tickets", "تیکت‌های باز"],
  ["mail_center", "mail", "Inbox", "صندوق ورودی"],
  [
    "network_monitor",
    "network/infrastructure",
    "Manage agents",
    "مدیریت عامل‌ها",
  ],
  ["discounts_create", "discounts", "Create discount", "ایجاد تخفیف"],
] as const;
export default function AdminHome({ locale }: { locale: string }) {
  const fa = locale === "fa",
    t = (a: string, b: string) => (fa ? b : a);
  const caps = useAdminCapabilities(),
    q = useQueues();
  const [preset, select] = useState("7"),
    [period, setPeriod] = useState(() => range("7"));
  const report = useQuery({
    queryKey: ["report", period],
    queryFn: async ({ signal }) =>
      (
        await apiClient.get<Report>(endpoint, {
          params: { ...period, reportOnly: 1 },
          signal,
        })
      ).data,
    ...refresh,
  });
  const monitoring = caps.includes("network_monitor");
  const dns = useQuery({
    queryKey: ["opsDNS"],
    enabled: monitoring,
    queryFn: async ({ signal }) =>
      (
        await apiClient.get<{ nodes: { online: boolean }[] }>(
          "/api/v1/admin/network/dns-controls",
          { signal },
        )
      ).data.nodes,
    ...refresh,
  });
  const proxy = useQuery({
    queryKey: ["opsProxy"],
    enabled: monitoring,
    queryFn: async ({ signal }) =>
      (
        await apiClient.get<
          {
            online: boolean;
            disabled: boolean;
            sessions: number;
            uploadBytes: number;
            downloadBytes: number;
            capacity: number;
          }[]
        >("/api/v1/admin/network/proxy/nodes", { signal })
      ).data.filter((n) => !n.disabled),
    ...refresh,
  });
  const { orders: o, users: u, revenue, network: n } = report.data ?? {};
  const fmt = (n: number | string) =>
    String(n).replace(/\B(?=(\d{3})+(?!\d))/g, ",");
  const bytes = (b: number) =>
    (b / 1048576).toLocaleString(undefined, { maximumFractionDigits: 1 }) +
    " MiB";
  const metric = (label: string, value: string | number, detail?: string) => (
    <article key={label}>
      <small>{label}</small>
      <strong dir="ltr">
        {typeof value === "number" ? fmt(value) : value}
      </strong>
      {detail && <small>{detail}</small>}
    </article>
  );
  const row = (label: string, value: string | number) => (
    <div className="opsLine opsRow">
      <span>{label}</span>
      <b dir="ltr">{value}</b>
    </div>
  );
  const health = (items?: { online: boolean }[]) =>
    items?.length
      ? items.filter((x) => x.online).length + " / " + items.length
      : t("Unavailable", "ناموجود");
  const age = (stamp: string) => {
    const m = Math.max(0, Math.floor((q.updated - Date.parse(stamp)) / 60000));
    return m < 60
      ? m + t("m", " دقیقه")
      : m < 1440
        ? Math.floor(m / 60) + t("h", " ساعت")
        : Math.floor(m / 1440) + t("d", " روز");
  };
  const actions = shortcuts.filter(([permission]) => caps.includes(permission));
  const sources: Record<string, [string, string]> = {
    registration: [t("User registered", "ثبت‌نام کاربر"), "users"],
    order: [t("Order created", "ثبت سفارش"), "orders"],
    activation: [t("Subscription activated", "فعال‌سازی اشتراک"), "orders"],
    succeeded: [t("Payment succeeded", "پرداخت موفق"), "orders"],
    failed: [t("Payment failed", "پرداخت ناموفق"), "orders"],
    contact: [t("Contact received", "پیام تماس"), "contact-messages"],
    ticket: [t("New ticket", "تیکت جدید"), "support"],
    permission: [t("Permissions changed", "تغییر مجوزها"), "access"],
    approved: [t("Receipt approved", "تأیید رسید"), "payment-reviews"],
    rejected: [t("Receipt rejected", "رد رسید"), "payment-reviews"],
  };
  const events = (report.data?.activity || [])
    .filter((a) => sources[a.kind])
    .map(({ kind, stamp, ref }) => ({
      label:
        sources[kind][0] +
        (["order", "activation"].includes(kind) ? " #" + ref : ""),
      path:
        sources[kind][1] +
        (kind === "ticket" ? "?ticket=" + encodeURIComponent(ref) : ""),
      when: stamp,
    }));
  if (q.data.mail?.latest)
    events.push({
      label: t("Inbox delivery", "دریافت ایمیل"),
      path: "mail",
      when: q.data.mail.latest,
    });
  const incident = q.data.agents;
  if (incident?.count && incident.latest)
    events.push({
      label: t("Offline agent · last seen", "عامل آفلاین · آخرین حضور"),
      path: queueInfo.agents[3],
      when: incident.latest,
    });
  events.sort((a, b) => Date.parse(b.when) - Date.parse(a.when));
  const reload = () => {
    q.retry();
    void report.refetch();
    if (monitoring) {
      void dns.refetch();
      void proxy.refetch();
    }
  };
  const partial =
    q.missing.length ||
    report.isError ||
    Object.values(report.data ?? {}).some((value) => value === null) ||
    dns.isError ||
    proxy.isError;
  const modes: Record<string, string> = {
    gaming: t("Gaming", "بازی"),
    developer: t("Developer", "توسعه‌دهنده"),
    proxy: t("Proxy", "پروکسی"),
    unknown: t("Unknown", "نامشخص"),
  };
  const names: Record<string, string> = {
    pending_payment: t("Pending payment", "در انتظار پرداخت"),
    active: t("Active", "فعال"),
    expired: t("Expired", "منقضی"),
    cancelled: t("Cancelled", "لغو شده"),
    confirmed: t("Confirmed", "تأیید شده"),
  };
  return (
    <main className="opsHome wraplink-connection">
      <div className="opsLine">
        <div>
          <h1>{t("Admin Home", "خانه مدیریت")}</h1>
          <small>
            {t("Current workload", "وضعیت جاری")}
            {q.updated > 0 &&
              " · " +
                new Date(q.updated).toLocaleTimeString(locale, {
                  hour: "2-digit",
                  minute: "2-digit",
                })}
          </small>
        </div>
        <button aria-label={t("Refresh", "به‌روزرسانی")} onClick={reload}>
          <RefreshCw />
        </button>
        {!!actions.length && (
          <details>
            <summary>
              <Plus />
              {t("Quick actions", "دسترسی سریع")}
            </summary>
            <div className="opsPop">
              {caps.includes("users") && (
                <Link href="/auth/register" target="_blank" rel="noopener">
                  {t("Create user · registration", "ایجاد کاربر · ثبت‌نام")}
                </Link>
              )}
              {actions.map(([, path, en, ir]) => (
                <Link key={path} href={"/admin/" + path}>
                  {t(en, ir)}
                </Link>
              ))}
            </div>
          </details>
        )}
      </div>
      {!!partial && (
        <article role="alert">
          {t("Some data is unavailable", "بخشی از داده‌ها در دسترس نیست")} ·{" "}
          {q.missing.map((k) => queueInfo[k][fa ? 2 : 1]).join(" · ")}{" "}
          <button onClick={reload}>{t("Retry", "تلاش دوباره")}</button>
        </article>
      )}
      <div className={monitoring ? "opsGrid lead" : "opsGrid"}>
        <article>
          <h2>
            <Clock />
            {t("Requires attention", "نیازمند رسیدگی")}
          </h2>
          {q.loading ? (
            <div role="status" className="opsLoading">
              {t("Loading queues…", "دریافت صف‌ها…")}
            </div>
          ) : !q.pending.length && !q.missing.length ? (
            <p>{t("No pending items", "موردی در انتظار نیست")}</p>
          ) : null}
          {q.pending.map((k) => {
            const [Icon, en, ir, path, , level] = queueInfo[k],
              item = q.data[k]!;
            return (
              <Link className="opsLine opsTask" key={k} href={"/admin/" + path}>
                <Icon className={"level" + level} />
                <span>
                  {t(en, ir)}
                  <small>
                    {
                      [
                        t("Information", "اطلاع"),
                        t("Review", "بررسی"),
                        t("High priority", "فوری"),
                      ][level]
                    }
                    {k === "tickets" &&
                      item.firstReply != null &&
                      " · " +
                        item.firstReply +
                        t(" new", " جدید") +
                        " · " +
                        (item.count - item.firstReply) +
                        t(" follow-ups", " پیگیری")}
                    {item.oldest &&
                      " · " + t("oldest ", "قدیمی‌ترین ") + age(item.oldest)}
                  </small>
                </span>
                <b>{item.count}</b>
                <ChevronRight className="rtl:rotate-180" />
              </Link>
            );
          })}
        </article>
        {monitoring && (
          <article>
            <h2>
              <Activity />
              {t("Network health", "سلامت شبکه")}
            </h2>
            {n && (
              <>
                {row(t("Online users", "کاربران آنلاین"), n.online)}
                {row(t("Active sessions", "نشست‌های فعال"), n.sessions)}
                {row(
                  t("Online agents", "عامل‌های آنلاین"),
                  q.data.agents
                    ? n.healthy + " / " + (n.healthy + q.data.agents.count)
                    : "—",
                )}
              </>
            )}
            {row(t("DNS online", "DNS آنلاین"), health(dns.data))}
            {row(t("Proxy online", "پروکسی آنلاین"), health(proxy.data))}
            {n && (
              <>
                {row(
                  t("Live session traffic", "ترافیک نشست‌های فعال"),
                  bytes(n.bytes),
                )}
                {row(
                  t("Edge capacity used", "مصرف ظرفیت لبه"),
                  n.capacity
                    ? Math.round((n.edgeSessions * 100) / n.capacity) + "%"
                    : "—",
                )}
                {!!n.capacity && (
                  <progress
                    max={n.capacity}
                    value={n.edgeSessions}
                    aria-label={t("Capacity", "ظرفیت")}
                  />
                )}
              </>
            )}
          </article>
        )}
      </div>
      {(o || u) && (
        <>
          <h2>{t("Current snapshot", "وضعیت فعلی")}</h2>
          <div className="opsStats">
            {u && metric(t("Registered users", "کاربران ثبت‌شده"), u.total)}
            {o && (
              <>
                {metric(t("Active subscriptions", "اشتراک فعال"), o.active)}
                {metric(t("Expired subscriptions", "اشتراک منقضی"), o.expired)}
                {metric(t("Expiring in 7 days", "انقضا تا ۷ روز"), o.expiring)}
              </>
            )}
          </div>
        </>
      )}
      {(caps.includes("orders") || caps.includes("users")) && (
        <>
          <div className="opsLine">
            <h2>
              <ChartColumn />
              {t("Business performance", "عملکرد کسب‌وکار")}
            </h2>
            <select
              value={preset}
              aria-label={t("Reporting period", "بازه گزارش")}
              onChange={(e) => {
                select(e.target.value);
                if (e.target.value !== "custom")
                  setPeriod(range(e.target.value));
              }}
            >
              {["1", "7", "30", "month", "custom"].map((v, i) => (
                <option key={v} value={v}>
                  {t(
                    [
                      "Today",
                      "Last 7 days",
                      "Last 30 days",
                      "This month",
                      "Custom",
                    ][i],
                    ["امروز", "۷ روز اخیر", "۳۰ روز اخیر", "این ماه", "دلخواه"][
                      i
                    ],
                  )}
                </option>
              ))}
            </select>
          </div>
          {preset === "custom" && (
            <form
              className="opsLine"
              onSubmit={(e) => {
                e.preventDefault();
                const fd = new FormData(e.currentTarget);
                setPeriod({
                  from: String(fd.get("from")),
                  to: String(fd.get("to")),
                });
              }}
            >
              {(["from", "to"] as const).map((k) => (
                <label key={k}>
                  {k === "from" ? t("From", "از") : t("To", "تا")}{" "}
                  <input
                    name={k}
                    type="date"
                    required
                    defaultValue={period[k]}
                  />
                </label>
              ))}
              <button>{t("Apply", "اعمال")}</button>
            </form>
          )}
          <small dir="ltr">
            {period.from} – {period.to} · Asia/Tehran
          </small>
          {report.isPending && (
            <div className="opsLoading" role="status">
              {t("Loading statistics…", "دریافت آمار…")}
            </div>
          )}
          <div className="opsStats">
            {revenue?.map((r) =>
              metric(
                t("Revenue", "درآمد") +
                  " · " +
                  r.currency +
                  " " +
                  t("minor units", "واحد خرد"),
                fmt(r.total),
                r.change_percent!=null
                  ? r.change_percent+"% "+t("vs previous period", "نسبت به دوره قبل")
                  : t("No comparison baseline", "بدون مبنای مقایسه"),
              ),
            )}
            {revenue?.length === 0 &&
              metric(
                t("Revenue", "درآمد"),
                "—",
                t("No successful payments", "پرداخت موفقی نیست"),
              )}
            {u && metric(t("New users", "کاربران جدید"), sum(u.daily))}
            {o && (
              <>
                {metric(t("Total orders", "کل سفارش‌ها"), sum(o.daily))}
                {metric(
                  t("Successful orders", "سفارش موفق"),
                  (o.statuses.active || 0) +
                    (o.statuses.expired || 0) +
                    (o.statuses.confirmed || 0),
                )}
                {metric(names.pending_payment, o.statuses.pending_payment || 0)}
                {metric(
                  t("Orders with failed payments", "سفارش با پرداخت ناموفق"),
                  o.failed,
                )}
              </>
            )}
          </div>
          <div className="opsGrid">
            {revenue?.map((r) => (
              <Chart
                key={r.currency}
                title={t("Daily revenue", "درآمد روزانه") + " · " + r.currency}
                values={r.daily}
                {...period}
              />
            ))}
            {u && (
              <Chart
                title={t("Registrations", "ثبت‌نام‌ها")}
                values={u.daily}
                {...period}
              />
            )}
            {o && (
              <>
                <Chart
                  title={t("Orders", "سفارش‌ها")}
                  values={o.daily}
                  {...period}
                />
                <Chart
                  title={t("Subscription activations", "فعال‌سازی اشتراک")}
                  values={o.activations}
                  {...period}
                />
                <Chart
                  title={t("Order status", "وضعیت سفارش")}
                  values={Object.fromEntries(
                    Object.entries(o.statuses).map(([k, v]) => [
                      names[k] || k,
                      v,
                    ]),
                  )}
                />
                <Chart
                  title={t("Top plans", "پلن‌های محبوب")}
                  values={o.plans}
                />
              </>
            )}
          </div>
        </>
      )}
      <div className="opsGrid">
        {n && (
          <>
            <Chart
              title={t(
                "Active subscriptions by current mode",
                "اشتراک فعال بر اساس حالت فعلی",
              )}
              values={Object.fromEntries(
                Object.entries(n.modes).map(([key, value]) => [
                  modes[key] || key,
                  value,
                ]),
              )}
            />
            <article>
              <h3>{t("Current traffic", "ترافیک فعلی")}</h3>
              {["gaming", "developer", "proxy", "unknown"].map((k) =>
                k === "unknown" && n.usage[k] == null ? null : (
                  <div key={k}>
                    {row(modes[k], bytes(Number(n.usage[k] || 0)))}
                  </div>
                ),
              )}
              <small>
                {t(
                  "By current user mode. Transport alone cannot distinguish Gaming from Developer.",
                  "بر اساس حالت فعلی کاربر. پروتکل به‌تنهایی حالت بازی و توسعه‌دهنده را مشخص نمی‌کند.",
                )}
              </small>
            </article>
          </>
        )}
        <article>
          <h2>{t("Recent activity", "فعالیت اخیر")}</h2>
          {events.length
            ? events.map((a, i) => (
                <Link
                  key={a.label + i}
                  href={"/admin/" + a.path}
                  className="opsLine opsTask"
                >
                  <span>{a.label}</span>
                  <small>{new Date(a.when).toLocaleString(locale)}</small>
                </Link>
              ))
            : t("No recent activity", "فعالیت اخیری نیست")}
        </article>
      </div>
    </main>
  );
}
