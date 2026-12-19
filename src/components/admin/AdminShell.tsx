"use client";
import { useState, useEffect, useRef, type ReactNode } from "react";
import {
  QueryClient,
  QueryClientProvider,
  useQueryClient,
} from "@tanstack/react-query";
import { Bell, ChevronDown, Menu, ArrowLeft, X, Check } from "lucide-react";
import { useSearchParams } from "next/navigation";
import Image from "next/image";
import { Link } from "@/i18n/navigation";
import { apiClient } from "@/lib/api/client";
import { useAdminCapabilities } from "./adminCapabilities";
import {
  endpoint,
  queueInfo,
  useQueues,
  type Key,
  type Queues,
} from "./operations";
import "./operations.css";

import { adminNavigation } from "./adminNavigation";
import AdminQuickAccess from "./AdminQuickAccess";
import NetworkFrame from "./NetworkFrame";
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
  const {
    groups,
    active: parent,
    current,
  } = adminNavigation(pathname, useSearchParams(), caps);
  const quick =
    parent?.hasSubmenus && current ? (
      <AdminQuickAccess
        items={parent.items}
        current={current}
        label={t(parent.en, parent.fa)}
        fa={fa}
      />
    ) : null;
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
          {groups.map((group) => {
            const { icon: Icon, en, fa: ir, items } = group;
            const active = group === parent,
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
            const n = total(items.map((item) => item.path));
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
                  items.map(({ path: p, href, en, fa: ir }) => {
                    const count = total([p]);
                    return (
                      <Link
                        key={p}
                        className="opsLine opsSub"
                        href={href}
                        aria-current={current?.path === p ? "page" : undefined}
                        onClick={() => {
                          close();
                          set({});
                        }}
                      >
                        <span>{t(en, ir)}</span>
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
        <div onClick={() => show(false)}>
          {!parent ? (
            <p className="p-10" role="alert">
              {t(
                "You do not have permission to access this section.",
                "شما به این بخش دسترسی ندارید.",
              )}
            </p>
          ) : parent.network ? (
            <NetworkFrame>
              <div className="mb-5">{quick}</div>
              {children}
            </NetworkFrame>
          ) : (
            <>
              {quick && (
                <div className="bg-[var(--wl-bg)]">
                  <div className="mx-auto max-w-7xl px-3 pt-3 sm:px-5 sm:pt-5">
                    {quick}
                  </div>
                </div>
              )}
              {children}
            </>
          )}
        </div>
      </div>
    </div>
  );
}
