"use client";
import { useState, useEffect, useRef, type ReactNode } from "react";
import {
  QueryClient,
  QueryClientProvider,
  useQueryClient,
} from "@tanstack/react-query";
import {
  Bell,
  ChevronDown,
  Menu,
  Users,
  ShoppingBag,
  LayoutDashboard,
  Settings,
  MessagesSquare,
  Network,
  Layers,
  Mail,
  ArrowLeft,
  X,
  Check,
} from "lucide-react";
import { useSearchParams } from "next/navigation";
import Image from "next/image";
import { Link } from "@/i18n/navigation";
import { apiClient } from "@/lib/api/client";
import { adminSections, useAdminCapabilities } from "./adminCapabilities";
import {
  endpoint,
  queueInfo,
  useQueues,
  type Key,
  type Queues,
} from "./operations";
import "./operations.css";

const groups = [
  [LayoutDashboard, "Overview", "نمای کلی", [""]],
  [Users, "Users", "کاربران", ["users", "access", "authentication"]],
  [ShoppingBag, "Orders", "سفارش‌ها", ["orders", "payment-reviews"]],
  [Layers, "Plans", "پلن‌ها", ["plans", "starter-plans"]],
  [
    Network,
    "Network",
    "شبکه",
    [
      "network",
      "network/online-users",
      "network/dns-queries",
      "network/infrastructure",
      "domain-policies",
      "network/content-protection",
    ],
  ],
  [MessagesSquare, "Tickets", "تیکت‌ها", ["support", "contact-messages"]],
  [Mail, "Mail", "ایمیل", ["mail", "mail?manage=1"]],
  [
    Settings,
    "Config",
    "تنظیمات",
    ["email-notifications", "payment-methods", "discounts"],
  ],
] as const;
const labels: Record<string, [string, string]> = {
  "": ["Admin Home", "خانه مدیریت"],
  users: ["User management", "مدیریت کاربران"],
  orders: ["Order management", "مدیریت سفارش‌ها"],
  plans: ["Plan management", "مدیریت پلن‌ها"],
  network: ["Network overview", "نمای کلی شبکه"],
  "network/infrastructure": ["Agents", "عامل‌ها و زیرساخت"],
  "network/dns-queries": ["DNS queries", "درخواست‌های DNS"],
  "network/online-users": ["Online users", "کاربران آنلاین"],
  "network/content-protection": ["Content protection", "محافظت محتوا"],
  mail: ["Inbox", "صندوق ورودی"],
  "mail?manage=1": ["Accounts & domains", "حساب‌ها و دامنه‌ها"],
};
type Props = { pathname: string; fa: boolean; children: ReactNode };
export default function AdminShell(props: Props) {
  const [client] = useState(() => new QueryClient());
  return (
    <QueryClientProvider client={client}>
      <Shell {...props} />
    </QueryClientProvider>
  );
}
function Shell({ pathname, fa, children }: Props) {
  const t = (en: string, ir: string) => (fa ? ir : en);
  const caps = useAdminCapabilities(),
    client = useQueryClient(),
    q = useQueues();
  const manage = useSearchParams().get("manage") === "1";
  const current =
    manage && pathname.endsWith("/mail")
      ? "mail?manage=1"
      : pathname.replace(/^\/(?:en\/|fa\/)?admin\/?/, "").replace(/\/$/, "");
  const [compact, collapse] = useState(() => {
      try {
        return localStorage.getItem("wl-admin-compact") === "1";
      } catch {
        return false;
      }
    }),
    [drawer, setDrawer] = useState(false),
    [bell, show] = useState(false),
    [failed, fail] = useState(false);
  const [mobile, setMobile] = useState(
    () => matchMedia("(max-width: 900px)").matches,
  );
  useEffect(() => {
    const media = matchMedia("(max-width: 900px)");
    const handle = () => {
      setMobile(media.matches);
      if (!media.matches) setDrawer(false);
    };
    media.addListener(handle);
    return () => media.removeListener(handle);
  }, []);
  const [expanded, set] = useState<Record<string, boolean>>({});
  const menu = useRef<HTMLButtonElement>(null),
    panel = useRef<HTMLElement>(null),
    bellButton = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (drawer) panel.current?.querySelector("button")?.focus();
  }, [drawer]);
  function close() {
    setDrawer(false);
    show(false);
  }
  async function mark(list: Key[]) {
    const updates: Record<string, string> = {};
    for (const k of list) {
      const item = q.data[k];
      if (item) updates[k] = item.version;
    }
    try {
      await apiClient.put(endpoint + "/reads", updates);
      client.setQueryData<Queues>(["operations"], (old) => ({
        ...old,
        reads: { ...old?.reads, ...updates },
      }));
      fail(false);
    } catch {
      fail(true);
    }
  }
  return (
    <div
      className={
        "opsShell " + (compact ? "compact " : "") + (drawer ? "drawer" : "")
      }
      onKeyDown={(e) => {
        if (drawer && e.key === "Tab") {
          const items =
            panel.current?.querySelectorAll<HTMLElement>("button,a");
          if (items?.length) {
            const first = items[0],
              last = items[items.length - 1];
            if (e.shiftKey && document.activeElement === first) {
              e.preventDefault();
              last.focus();
            } else if (!e.shiftKey && document.activeElement === last) {
              e.preventDefault();
              first.focus();
            }
          }
        }
        if (e.key === "Escape") {
          if (drawer) requestAnimationFrame(() => menu.current?.focus());
          if (bell) bellButton.current?.focus();
          close();
        }
      }}
    >
      {drawer && (
        <button
          className="opsShade"
          aria-label={t("Close navigation", "بستن منو")}
          onClick={close}
        />
      )}
      <aside ref={panel} className="opsRail wraplink-connection">
        <div className="opsLine opsBrand">
          <Image
            unoptimized
            src="/wraplink-symbol.svg"
            width="34"
            height="34"
            alt=""
          />
          <strong>WrapLink</strong>
          <button
            className="opsMobile"
            onClick={() => {
              close();
              requestAnimationFrame(() => menu.current?.focus());
            }}
            aria-label={t("Close", "بستن")}
          >
            <X />
          </button>
        </div>
        <nav aria-label={t("Administrator navigation", "منوی مدیریت")}>
          {groups.map(([Icon, en, ir, paths]) => {
            const allowed = paths.filter((path) => {
              if (!path) return true;
              const permission =
                path === "mail?manage=1"
                  ? "mail_manage"
                  : path === "network/content-protection"
                    ? "domain_policies"
                    : adminSections.find((x) => x.path === path.split("/")[0])
                        ?.permission;
              return (
                permission &&
                caps.includes(permission) &&
                (en !== "Mail" || caps.includes("mail_center"))
              );
            });
            if (!allowed.length) return null;
            const active = allowed.some((p) => p === current),
              open = expanded[en] ?? active;
            const total = (paths: readonly string[]) =>
              q.pending.reduce(
                (sum, k) =>
                  sum +
                  (paths.includes(queueInfo[k][3].split(/[?#]/)[0])
                    ? q.data[k]!.count
                    : 0),
                0,
              );
            const n = total(allowed);
            return (
              <div key={en}>
                <button
                  title={t(en, ir)}
                  aria-label={compact && !mobile ? t(en, ir) : undefined}
                  className={"opsLine " + (active ? "selected" : "")}
                  aria-expanded={open && (!compact || drawer)}
                  onClick={() => {
                    if (compact && !drawer) {
                      collapse(false);
                      try {
                        localStorage.setItem("wl-admin-compact", "0");
                      } catch {}
                    }
                    set({ ...expanded, [en]: (compact && !drawer) || !open });
                  }}
                >
                  <Icon />
                  <strong>{t(en, ir)}</strong>
                  {n > 0 && <b className="opsBadge">{n}</b>}
                  <ChevronDown className={open ? "rotated" : ""} />
                </button>
                {open &&
                  allowed.map((p) => {
                    const item = adminSections.find((x) => x.path === p);
                    const count = total([p]);
                    return (
                      <Link
                        key={p}
                        className="opsLine opsSub"
                        href={"/admin" + (p ? "/" + p : "")}
                        aria-current={current === p ? "page" : undefined}
                        onClick={() => {
                          close();
                          set({});
                        }}
                      >
                        <span>
                          {labels[p]?.[+fa] ?? (fa ? item?.fa : item?.en)}
                        </span>
                        {count > 0 && <b className="opsBadge">{count}</b>}
                      </Link>
                    );
                  })}
              </div>
            );
          })}
        </nav>
        <Link
          className="opsLine"
          href="/dashboard"
          title={t("User dashboard", "پنل کاربر")}
        >
          <ArrowLeft />
          <span>{t("User dashboard", "پنل کاربر")}</span>
        </Link>
      </aside>
      <div className="opsBody" inert={drawer}>
        <header className="opsTop opsLine wraplink-connection">
          <button
            ref={menu}
            aria-label={t("Toggle navigation", "نمایش منو")}
            aria-expanded={mobile ? drawer : !compact}
            onClick={() => {
              show(false);
              if (matchMedia("(max-width: 900px)").matches) setDrawer(!drawer);
              else {
                collapse(!compact);
                try {
                  localStorage.setItem("wl-admin-compact", compact ? "0" : "1");
                } catch {}
              }
            }}
          >
            <Menu />
          </button>
          <strong>{t("Admin portal", "پنل مدیریت")}</strong>
          <button
            ref={bellButton}
            aria-expanded={bell}
            onClick={() => show(!bell)}
          >
            <Bell />
            <span className="sr-only">{t("Notifications", "اعلان‌ها")}</span>
            {q.unread.length > 0 && (
              <b className="opsBadge">{q.unread.length}</b>
            )}
          </button>
          {bell && (
            <section
              className="opsPop"
              aria-label={t("Notifications", "اعلان‌ها")}
            >
              <div className="opsLine">
                <strong>{t("Notifications", "اعلان‌ها")}</strong>
                <button
                  disabled={!q.unread.length}
                  onClick={() => mark(q.unread)}
                >
                  {t("Mark all read", "خواندن همه")}
                </button>
              </div>
              {failed && (
                <p role="alert">
                  {t("Could not save read state", "ذخیره وضعیت ناموفق بود")}
                </p>
              )}
              {q.loading ? (
                t("Loading…", "در حال دریافت…")
              ) : q.missing.length ? (
                <button onClick={q.retry}>
                  {t(
                    "Some queues unavailable · Retry",
                    "برخی صف‌ها در دسترس نیستند · تلاش دوباره",
                  )}
                </button>
              ) : (
                !q.pending.length &&
                t("No pending notifications", "اعلان فعالی نیست")
              )}
              {q.pending.map((k) => {
                const [Icon, en, ir, path, , severity] = queueInfo[k];
                return (
                  <div className="opsLine opsNote" key={k}>
                    <Icon className={"level" + severity} />
                    <Link onClick={close} href={"/admin/" + path}>
                      {t(en, ir)} · {q.data[k]?.count}
                    </Link>
                    {q.unread.includes(k) ? (
                      <button
                        aria-label={
                          t("Mark read", "خوانده شد") + " " + t(en, ir)
                        }
                        onClick={() => mark([k])}
                      >
                        <Check />
                      </button>
                    ) : (
                      <small>{t("Read", "خوانده شده")}</small>
                    )}
                  </div>
                );
              })}
            </section>
          )}
        </header>
        <div onClick={() => show(false)}>{children}</div>
      </div>
    </div>
  );
}
