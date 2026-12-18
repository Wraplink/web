"use client";
import {useAdminCapabilities} from "@/components/admin/adminCapabilities";

import { useEffect, useRef, useState } from "react";
import { useLocale } from "next-intl";
import { apiClient } from "@/lib/api/client";

const path = "/api/v1/admin/network/content-protection";
const modes = [
  ["developer", "Developer", "برنامه‌نویس"],
  ["gaming", "Gaming", "بازی"],
  ["proxy", "Proxy", "پروکسی"],
] as const;
const controls = [
  ["adult", "Adult domains", "دامنه‌های بزرگسالان"],
  [
    "safe_search",
    "SafeSearch · Google, Bing, DuckDuckGo",
    "جستجوی امن گوگل، بینگ و داک‌داک‌گو",
  ],
  ["youtube", "YouTube Restricted Mode", "حالت محدود یوتیوب"],
  [
    "strict_dns",
    "Known encrypted DNS endpoints",
    "سرویس‌های شناخته‌شده DNS رمزگذاری‌شده",
  ],
  [
    "strict_proxy",
    "Known proxy and VPN domains",
    "دامنه‌های شناخته‌شده پروکسی و VPN",
  ],
  [
    "strict_numeric",
    "Direct numeric proxy destinations",
    "اتصال مستقیم پروکسی به IP",
  ],
  [
    "unsupported_search",
    "Other known search engines",
    "سایر موتورهای جستجوی شناخته‌شده",
  ],
] as const;
type Mode = (typeof modes)[number][0];
type Rules = Partial<Record<(typeof controls)[number][0], boolean>> & {
  social?: string[];
  allow?: string[];
  deny?: string[];
};
type Settings = { enabled: boolean; modes: Partial<Record<Mode, Rules>> };
type Snapshot = {
  id: number;
  source: string;
  domain_count: number;
  created_at: string;
};
type NodeStatus = {
  social?: Record<string, number>;
  kind: string;
  id: string;
  generation: number;
  ready: boolean;
  seen_at: string;
  blocked: number;
  mapped: number;
};
export type Status = {
  social_catalog?: { version: number; apps: { id: string; name: string }[] };
  generation: number;
  settings: Settings;
  approved_sources: string[];
  source: string;
  interval_minutes: number;
  active_id: number | null;
  checked_at: string | null;
  next_check: string;
  failure: string;
  snapshots: Snapshot[];
  nodes: NodeStatus[];
};
const card =
  "rounded-2xl border border-border bg-card p-5 text-card-foreground";
const field =
  "w-full rounded-lg border border-input bg-background p-2 text-foreground focus-visible:outline-ring";
const button =
  "rounded-lg border border-border px-4 py-2 font-semibold hover:border-primary disabled:opacity-50";
const primary =
  "rounded-lg bg-primary px-5 py-2 font-semibold text-primary-foreground hover:brightness-110 disabled:opacity-50";

export default function ContentProtection() {
 const caps=useAdminCapabilities();

  const fa = useLocale() === "fa";
  const tr = (en: string, faText: string) => (fa ? faText : en);
  const [status, setStatus] = useState<Status>();
  const [draft, setDraft] = useState<Settings>();
  const [query, setQuery] = useState("");
  const [onlySelected, setOnlySelected] = useState(false);
  const [mode, setMode] = useState<Mode>("developer");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState(false);
  const [refresh, setRefresh] = useState(0);
  const dialog = useRef<HTMLDialogElement>(null);
  const date = (v: string | null) =>
    v ? new Date(v).toLocaleString(fa ? "fa-IR" : "en-US") : "—";
  useEffect(() => {
    const controller = new AbortController();
    let pending = false;
    const load = () => {
      if (pending) return;
      pending = true;
      return apiClient
        .get<Status>(path, { signal: controller.signal })
        .then(({ data }) => {
          if (!controller.signal.aborted) {
            setStatus(data);
            setError(false);
          }
        })
        .catch(() => {
          if (!controller.signal.aborted) setError(true);
        })
        .finally(() => {
          pending = false;
        });
    };
    void load();
    const timer = setInterval(() => {
      if (!document.hidden) void load();
    }, 30000);
    return () => {
      controller.abort();
      clearInterval(timer);
    };
  }, [refresh]);
  const base = useRef(0);
  const settings = draft ?? status?.settings;
  function edit(value: Settings) {
    if (!draft) base.current = status?.generation ?? 0;
    setDraft(value);
    setMessage("");
  }
  async function submit(action: string, body: object) {
    if (!status || busy) return;
    setBusy(true);
    setMessage("");
    try {
      await apiClient.request({
        url: path + "/" + action,
        method: action === "source" || action === "settings" ? "PUT" : "POST",
        data: { generation: draft ? base.current : status.generation, ...body },
      });
      const { data } = await apiClient.get<Status>(path);
      setStatus(data);
      setDraft(undefined);
      dialog.current?.close();
      setMessage(
        action === "sync"
          ? tr("Refresh queued.", "به‌روزرسانی در صف است.")
          : tr(
              "Saved. Check node acknowledgments below.",
              "ذخیره شد. وضعیت تأیید گره‌ها را بررسی کنید.",
            ),
      );
    } catch {
      setMessage(
        tr(
          "Change could not be confirmed. Check the source, domain lists and generation. Refresh before retrying.",
          "تغییر تأیید نشد. منبع، دامنه‌ها و نسخه را بررسی و داده‌ها را تازه کنید.",
        ),
      );
    } finally {
      setBusy(false);
    }
  }
  const reload = () => {
    setDraft(undefined);
    setMessage("");
    setRefresh((x) => x + 1);
  };
  if (!status || !settings)
    return (
      <div
        className="wraplink-content-protection bg-background p-8 text-foreground"
        role="status"
      >
        {error ? (
          <button className={button} onClick={reload}>
            {tr("Retry loading", "تلاش مجدد")}
          </button>
        ) : (
          tr("Loading protection settings…", "بارگذاری تنظیمات…")
        )}
      </div>
    );
  const rules = settings.modes[mode];
  const change = (value: Rules | undefined) =>
    edit({ ...settings, modes: { ...settings.modes, [mode]: value } });
  const apps = status.social_catalog?.apps ?? [];
  const selected = rules?.social ?? [];
  const select = (social: string[]) => change({ ...rules, social });
  const active = status.snapshots.find((s) => s.id === status.active_id);
  return (
    <main
      dir={fa ? "rtl" : "ltr"}
      className="wraplink-content-protection mx-auto max-w-5xl space-y-5 bg-background p-4 text-sm text-foreground accent-primary sm:p-8"
    >
      <header className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold">
            {tr("Content Protection", "محافظت از محتوا")}
          </h1>
          <p className="mt-1">
            {tr("Policy generation", "نسخه سیاست")} {status.generation} ·{" "}
            {status.settings.enabled
              ? tr("Enabled", "فعال")
              : tr("Disabled", "غیرفعال")}
          </p>
        </div>
        <button className={button} disabled={busy} onClick={reload}>
          {draft
            ? tr("Discard edits and reload", "لغو و بارگذاری مجدد")
            : tr("Refresh", "تازه‌سازی")}
        </button>
      </header>
      {error && (
        <p role="alert">
          {tr(
            "Refresh failed. Showing previous status.",
            "تازه‌سازی ناموفق بود. وضعیت قبلی نمایش داده می‌شود.",
          )}
        </p>
      )}
      <p role="status">{message}</p>
      <fieldset disabled={!caps.includes("protection_manage") || busy} className={card}>
        <label className="flex items-center gap-3 text-lg font-bold">
          <input
            type="checkbox"
            checked={settings.enabled}
            onChange={(e) => edit({ ...settings, enabled: e.target.checked })}
          />
          {tr("Enable protection", "فعال‌سازی محافظت")}
        </label>
        <p className="my-3 leading-6">
          {tr(
            "Select the modes to protect. Domain rules cannot inspect individual encrypted posts or images.",
            "حالت‌های مورد نظر را انتخاب کنید. قوانین دامنه محتوای تصاویر یا پست‌های رمزگذاری‌شده را بررسی نمی‌کنند.",
          )}
        </p>
        <div className="flex flex-wrap gap-2">
          {modes.map(([id, en, ir]) => (
            <button
              key={id}
              aria-pressed={mode === id}
              className={mode === id ? primary : button}
              onClick={() => setMode(id)}
            >
              {tr(en, ir)}
            </button>
          ))}
        </div>
        <label className="my-5 flex gap-2 font-semibold">
          <input
            type="checkbox"
            checked={!!rules}
            onChange={(e) => change(e.target.checked ? {} : undefined)}
          />
          {tr("Protect this mode", "محافظت در این حالت")}
        </label>
        {rules && (
          <>
            <div className="grid gap-4 sm:grid-cols-2">
              {controls
                .filter(([key]) => key !== "strict_numeric" || mode === "proxy")
                .map(([key, en, ir]) => (
                  <label key={key} className="flex gap-2">
                    <input
                      type="checkbox"
                      checked={!!rules[key]}
                      onChange={(e) =>
                        change({ ...rules, [key]: e.target.checked })
                      }
                    />
                    {tr(en, ir)}
                  </label>
                ))}
            </div>
            {apps.length > 0 && (
              <fieldset className="my-5 space-y-3 rounded-xl border border-border p-4">
                <legend className="px-2 font-semibold">
                  {tr(
                    "Social Networks and Messaging Applications",
                    "شبکه‌های اجتماعی و پیام‌رسان‌ها",
                  )}
                </legend>
                <p className="text-sm text-muted-foreground">
                  {tr(
                    "LinkedIn is excluded from this restriction.",
                    "لینکدین از این محدودیت مستثنی است",
                  )}
                </p>
                <label className="flex items-center gap-2">
                  <input
                    type="checkbox"
                    checked={apps.every((a) => selected.includes(a.id))}
                    onChange={(e) =>
                      select(e.target.checked ? apps.map((a) => a.id) : [])
                    }
                  />
                  {tr(
                    "Block all social networks",
                    "مسدودسازی تمام شبکه‌های اجتماعی",
                  )}
                </label>
                <div className="flex flex-wrap items-center gap-3">
                  <button
                    type="button"
                    className={button}
                    onClick={() => select(apps.map((a) => a.id))}
                  >
                    {tr("Select all", "انتخاب همه")}
                  </button>
                  <button
                    type="button"
                    className={button}
                    onClick={() => select([])}
                  >
                    {tr("Deselect all", "لغو انتخاب همه")}
                  </button>
                  <span aria-live="polite">
                    {tr("Selected", "انتخاب‌شده")} {selected.length} /{" "}
                    {apps.length}
                  </span>
                </div>
                <input
                  type="search"
                  className={field}
                  aria-label={tr(
                    "Search social networks",
                    "جستجوی شبکه اجتماعی",
                  )}
                  placeholder={tr(
                    "Search social networks",
                    "جستجوی شبکه اجتماعی",
                  )}
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                />
                <label className="flex gap-2">
                  <input
                    type="checkbox"
                    checked={onlySelected}
                    onChange={(e) => setOnlySelected(e.target.checked)}
                  />
                  {tr("Selected only", "فقط انتخاب‌شده‌ها")}
                </label>
                <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                  {apps
                    .filter(
                      (a) =>
                        a.name
                          .toLowerCase()
                          .includes(query.trim().toLowerCase()) &&
                        (!onlySelected || selected.includes(a.id)),
                    )
                    .map((a) => (
                      <label key={a.id} className="flex items-center gap-2">
                        <input
                          type="checkbox"
                          checked={selected.includes(a.id)}
                          onChange={(e) =>
                            select(
                              e.target.checked
                                ? [...selected, a.id]
                                : selected.filter((id) => id !== a.id),
                            )
                          }
                        />
                        <bdi>{a.name}</bdi>
                      </label>
                    ))}
                </div>
              </fieldset>
            )}
            {rules.adult && !active && (
              <p className="my-4" role="alert">
                {tr(
                  "Sync an approved source before enabling adult filtering.",
                  "پیش از فعال‌سازی، منبع تأییدشده را همگام کنید.",
                )}
              </p>
            )}
            <p className="mt-5">
              {tr(
                "One domain per line. Rules include subdomains. Allow entries override adult filtering only.",
                "هر دامنه در یک خط، شامل زیردامنه‌ها. مجاز کردن فقط فیلتر بزرگسالان را لغو می‌کند.",
              )}
            </p>
            <div className="mt-2 grid gap-4 sm:grid-cols-2">
              {(["allow", "deny"] as const).map((key) => (
                <label key={mode + key}>
                  {key === "allow"
                    ? tr("Allowlist", "دامنه‌های مجاز")
                    : tr("Denylist", "دامنه‌های مسدود")}
                  <textarea
                    dir="ltr"
                    rows={4}
                    className={field}
                    value={(rules[key] ?? []).join("\n")}
                    onChange={(e) =>
                      change({ ...rules, [key]: e.target.value.split("\n") })
                    }
                  />
                </label>
              ))}
            </div>
          </>
        )}
        <button
          className={primary + " mt-5"}
          disabled={!draft}
          onClick={() => {
            const clean = structuredClone(settings);
            for (const r of Object.values(clean.modes)) {
              if (r)
                for (const k of ["allow", "deny"] as const)
                  r[k] = r[k]?.map((x) => x.trim()).filter(Boolean);
            }
            void submit("settings", { settings: clean });
          }}
        >
          {tr("Save policy", "ذخیره سیاست")}
        </button>
      </fieldset>
      <section className={card}>
        <h2 className="text-lg font-bold">
          {tr("Blocklist source", "منبع فهرست مسدود")}
        </h2>
        <p className="my-3">
          {status.source ||
            tr("Automatic updates paused", "به‌روزرسانی خودکار متوقف است")}{" "}
          · {tr("Last verified", "آخرین تأیید")} {date(status.checked_at)}
        </p>
        {status.failure && (
          <p role="alert">
            {tr("Synchronization failed", "همگام‌سازی ناموفق")} (
            {status.failure})
          </p>
        )}
        {active && (
          <p className="mb-3">
            #{active.id} · {active.domain_count.toLocaleString()}{" "}
            {tr("domains", "دامنه")} · {date(active.created_at)}
          </p>
        )}
        <div className="flex flex-wrap gap-3">
          <button
            className={button}
            disabled={!caps.includes("protection_manage") || busy || !!draft}
            onClick={() => dialog.current?.showModal()}
          >
            {tr("Manage source", "مدیریت منبع")}
          </button>
          <button
            className={button}
            disabled={!caps.includes("protection_manage") || busy || !!draft || !status.source}
            onClick={() => void submit("sync", {})}
          >
            {tr("Sync now", "همگام‌سازی دستی")}
          </button>
        </div>
        <dialog
          ref={dialog}
          className={card + " m-auto w-[min(94vw,30rem)] backdrop:bg-black/50"}
        >
          <form
            key={status.generation}
            className="space-y-4"
            onSubmit={(e) => {
              e.preventDefault();
              const f = new FormData(e.currentTarget);
              void submit("source", {
                source: f.get("source"),
                interval_minutes: Number(f.get("minutes")),
              });
            }}
          >
            <label className="block">
              {tr("Approved source", "منبع تأییدشده")}
              <select
                className={field}
                name="source"
                defaultValue={status.source}
              >
                <option value="">
                  {tr("Pause updates", "توقف به‌روزرسانی")}
                </option>
                {status.approved_sources.map((s) => (
                  <option key={s}>{s}</option>
                ))}
              </select>
            </label>
            {!status.approved_sources.length && (
              <p>
                {tr(
                  "No source approved on Backend.",
                  "منبعی در سرور تأیید نشده است.",
                )}
              </p>
            )}
            <label className="block">
              {tr("Interval in minutes", "فاصله به دقیقه")}
              <input
                className={field}
                type="number"
                name="minutes"
                required
                min={60}
                max={10080}
                defaultValue={status.interval_minutes}
              />
            </label>
            <div className="flex gap-3">
              <button className={primary} disabled={!caps.includes("protection_manage") || busy}>
                {tr("Save source", "ذخیره منبع")}
              </button>
              <button
                type="button"
                className={button}
                onClick={() => dialog.current?.close()}
              >
                {tr("Close", "بستن")}
              </button>
            </div>
            {message && <p role="status">{message}</p>}
          </form>
          {status.snapshots
            .filter((s) => s.id !== status.active_id)
            .map((s) => (
              <button
                disabled={!caps.includes("protection_manage") || busy}
                className={button + " mt-3 block"}
                key={s.id}
                onClick={() => {
                  if (
                    confirm(
                      tr(
                        "Restore this snapshot and pause updates?",
                        "این نسخه بازیابی و به‌روزرسانی متوقف شود؟",
                      ),
                    )
                  )
                    void submit("rollback", { snapshot: s.id });
                }}
              >
                {tr("Restore", "بازیابی")} #{s.id} · {date(s.created_at)}
              </button>
            ))}
        </dialog>
      </section>
      <section className={card}>
        <h2 className="text-lg font-bold">
          {tr("Node acknowledgments", "تأیید گره‌ها")}
        </h2>
        <p className="my-3">
          {tr(
            "Only reporting nodes appear. Counts cover the current process lifetime.",
            "فقط گره‌های گزارش‌دهنده نمایش داده می‌شوند. شمارنده‌ها از زمان شروع سرویس هستند.",
          )}
        </p>
        {!status.nodes.length && (
          <p>{tr("No acknowledgments yet.", "هنوز تأییدی دریافت نشده است.")}</p>
        )}
        {status.nodes.map((n) => (
          <div
            key={n.kind + n.id}
            className="flex flex-wrap justify-between gap-2 border-t border-border py-3"
          >
            <span dir="ltr" className="break-all">
              {n.kind} / {n.id} · v{n.generation}
            </span>
            <strong>
              {n.ready ? tr("Ready", "آماده") : tr("Not ready", "آماده نیست")}
            </strong>
            <span>
              {tr("Last report", "آخرین گزارش")} {date(n.seen_at)}
            </span>
            {Object.entries(n.social ?? {}).map(([key, count]) => (
              <span key={key} dir="ltr">
                {key} · {count}
              </span>
            ))}
            <span>
              {tr("Blocked", "مسدود")} {n.blocked} · {tr("Restricted", "محدود")}{" "}
              {n.mapped}
            </span>
          </div>
        ))}
      </section>
    </main>
  );
}
