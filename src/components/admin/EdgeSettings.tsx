"use client";

import { useEffect, useRef, useState } from "react";
import { useLocale, useTranslations } from "next-intl";
import { AlertTriangle } from "lucide-react";
import { isAxiosError } from "axios";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { apiClient } from "@/lib/api/client";
import { useAdminCapabilities } from "./adminCapabilities";

const strategies = ["session", "domain", "client", "round_robin"] as const;
type Settings = {
  cname_enabled?: boolean;
  cname_depth?: number;
  cname_ttl?: number;
  cname_diagnostics?: boolean;
  enabled: boolean;
  strategy: typeof strategies[number];
  automatic: boolean;
  timeout: number;
  cooldown: number;
  failures: number;
  recovery: number;
  attempts: number;
  draining: string[];
};
type Snapshot = { revision: number; edge_settings: Settings; edge_settings_version?: string };

export default function EdgeSettings({ cname = false, failover = false }: { cname?: boolean; failover?: boolean }) {
  const fa = useLocale() === "fa";
  const t = useTranslations("Network");
  const save = useAdminCapabilities().includes("domains_save");
  const [snapshot, setSnapshot] = useState<Snapshot>();
  const [draft, setDraft] = useState<Settings>();
  const [busy, setBusy] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const requestInFlight = useRef(false);
  const [message, setMessage] = useState("");
  const title = cname ? (fa ? "وابستگی نشست با CNAME" : "CNAME-Aware Session Affinity") : failover
    ? (fa ? "جایگزینی نود" : "Edge failover")
    : (fa ? "راهبرد انتخاب نود" : "Edge selection strategy");
  const labels = fa ? {
    session: "نشست (پیشنهادی) — یک نود برای دامنه‌های مجاز تا پایان اتصال",
    domain: "دامنه — انتخاب ثابت برای هر نام در نشست",
    client: "نشانی کاربر — ترجیح ثابت بر اساس IP پس از احراز دسترسی",
    round_robin: "گردشی — نود بعدی برای هر نشست جدید",
  } : {
    session: "Session (recommended) — keep eligible domains together until disconnect",
    domain: "Domain — keep each hostname stable within a session",
    client: "Client IP — prefer the same edge for an authorized address",
    round_robin: "Round robin — rotate edges for new sessions",
  };

  const fields = {
    timeout: [5, 300, fa ? "مهلت ضربان (ثانیه)" : "Heartbeat timeout (seconds)"],
    cooldown: [0, 3600, fa ? "فاصله بین جایگزینی‌ها (ثانیه)" : "Cooldown between failovers (seconds)"],
    failures: [1, 10, fa ? "تعداد بازه‌های بدون ضربان" : "Missed timeout windows before failover"],
    recovery: [1, 10, fa ? "ضربان‌های لازم برای پذیرش نشست جدید" : "Healthy reports before accepting new sessions"],
    attempts: [1, 100, fa ? "حداکثر جایگزینی برای هر تخصیص" : "Maximum replacements per binding"],
  } as const;

  useEffect(() => {
    const controller = new AbortController();
    apiClient.get<Snapshot>("/api/v1/admin/network/domains", {
      signal: controller.signal, params: { page: 1, pageSize: 10 },
    }).then(({ data }) => {
      if (controller.signal.aborted) return;
      if (!data.edge_settings) return setMessage(t("stale"));
      setSnapshot(data);
      setDraft(data.edge_settings);
    }).catch(() => { if (!controller.signal.aborted) setMessage(t("stale")); });
    return () => controller.abort();
  }, [t]);

  const incompatible = draft?.cname_enabled && (!draft.enabled || draft.strategy !== "session");
  const canSubmit = !incompatible && save && !!draft && !!snapshot && !busy &&
    JSON.stringify(snapshot.edge_settings) !== JSON.stringify(draft);

  async function submit() {
    if (!canSubmit || !draft || !snapshot || !confirming || requestInFlight.current) return;
    requestInFlight.current = true;
    setBusy(true);
    setMessage("");
    try {
      const { data } = await apiClient.put<Snapshot>("/api/v1/admin/network/edge-settings", {
        revision: snapshot.revision,
        ...(snapshot.edge_settings_version ? { edge_settings_version: snapshot.edge_settings_version } : {}),
        settings: {...draft, draining: (draft.draining ?? []).map(id=>id.trim()).filter(Boolean)},
      });
      if (!data.edge_settings || !Number.isSafeInteger(data.revision)) throw new Error("Invalid settings response");
      const { data: persisted } = await apiClient.get<Snapshot>("/api/v1/admin/network/domains", {
        params: { page: 1, pageSize: 10 },
      });
      if (!persisted.edge_settings || persisted.edge_settings_version !== data.edge_settings_version) throw new Error("Settings changed");
      setSnapshot(persisted);
      setDraft(persisted.edge_settings);
      setMessage(t("saved"));
    } catch (error) {
      const response = isAxiosError<{error?: string}>(error) ? error.response : undefined;
      if (response?.status === 409 && response.data?.error === "shared allocations required") {
        setMessage(fa ? "ذخیره نشد: تخصیص اشتراکی نودها فعال نیست. ابتدا پیش‌نیازهای سرور را بررسی کنید." : "Not saved: shared allocations are disabled. Verify the server prerequisites first.");
      } else if (response?.status === 409) {
        setMessage(fa ? "ذخیره نشد: تنظیمات تغییر کرده‌اند. صفحه را بازخوانی و دوباره تغییرات را اعمال کنید." : "Not saved: settings changed. Reload this page and apply your changes again.");
      } else if (response?.status === 403 || response?.status === 401) {
        setMessage(fa ? "ذخیره نشد: دسترسی لازم برای تغییر تنظیمات وجود ندارد." : "Not saved: you do not have permission to change settings.");
      } else if (response?.status === 400) {
        setMessage(fa ? "ذخیره نشد: مقادیر تنظیمات نامعتبر هستند." : "Not saved: invalid settings.");
      } else {
        setMessage(fa ? "وضعیت ذخیره نامشخص است. صفحه را بازخوانی و تنظیمات را بررسی کنید." : "Could not confirm the save. Reload the page to verify the settings.");
      }
    }
    finally {
      requestInFlight.current = false;
      setBusy(false);
      setConfirming(false);
    }
  }

  return <main dir={fa ? "rtl" : "ltr"} className="mx-auto max-w-6xl space-y-5 p-4 text-foreground sm:p-8">
    <h1 className="text-xl font-bold">{title}</h1>
    {message && <p role="status">{message}</p>}
    {!snapshot && !message && <p>{t("loading")}</p>}
    {snapshot && draft && <form className="space-y-4 rounded-xl border border-border bg-background p-5"
      onSubmit={event => { event.preventDefault(); if (canSubmit) setConfirming(true); }}>
      <p className="text-sm text-muted-foreground">{t("revision")} {snapshot.revision} · {snapshot.edge_settings.enabled ? labels[snapshot.edge_settings.strategy] : (fa ? "گردش قدیمی برای هر درخواست" : "Legacy per-query rotation")}</p>
      <fieldset disabled={!save || busy} className="space-y-4 text-sm">
        {incompatible && <p role="alert">{fa ? "ابتدا راهبرد نشست را فعال یا وابستگی CNAME را غیرفعال کنید." : "Enable session selection or turn off CNAME affinity first."}</p>}
        {cname ? <>
          <p>{fa ? "پاسخ نود فقط برای نام درخواست‌شده است. سیاست مقصد مستقل می‌ماند. انتخاب نود بر اساس نشست لازم است." : "Only the requested alias receives the edge address. Direct target queries keep their own policies. Requires session selection."}</p>
          <label className="flex items-center gap-2"><input type="checkbox" checked={!!draft.cname_enabled}
            onChange={e => setDraft({...draft, cname_enabled:e.target.checked, cname_depth:draft.cname_depth ?? 8, cname_ttl:draft.cname_ttl ?? 30})}/>
            {fa ? "فعال‌سازی وابستگی نشست با CNAME" : "Enable CNAME-aware session affinity"}</label>
          {(["cname_depth","cname_ttl"] as const).map(key => <label key={key} className="flex flex-wrap items-center justify-between gap-2">
            {key === "cname_depth" ? (fa ? "حداکثر عمق زنجیره" : "Maximum chain depth") : (fa ? "حداکثر عمر پاسخ (ثانیه)" : "Maximum answer TTL (seconds)")}
            <input className="w-28 rounded-lg border border-border bg-background p-2" type="number" required min={1} max={key === "cname_depth" ? 16 : 300}
              value={Number.isNaN(draft[key]) ? "" : draft[key] ?? (key === "cname_depth" ? 8 : 30)}
              onChange={e => setDraft({...draft,[key]:e.target.valueAsNumber})}/>
          </label>)}
          <label className="flex items-center gap-2"><input type="checkbox" checked={!!draft.cname_diagnostics} onChange={e => setDraft({...draft,cname_diagnostics:e.target.checked})}/>
            {fa ? "ثبت گزارش تشخیصی" : "Diagnostic logging"}</label>
        </> : failover ? <>
          <p>{fa ? "فقط هنگام فعال بودن انتخاب یکپارچه اعمال می‌شود. اتصال قطع‌شده باید دوباره برقرار شود. بازگشت خودکار انجام نمی‌شود." : "Applies when consistent selection is enabled. Interrupted connections must reconnect. Healthy replacements stay selected."}</p>
          <label className="flex items-center gap-2"><input type="checkbox" checked={draft.automatic} onChange={e => setDraft({...draft, automatic:e.target.checked})}/>{fa ? "جایگزینی خودکار" : "Automatic failover"}</label>
          {(Object.keys(fields) as (keyof typeof fields)[]).map(key => <label key={key} className="flex flex-wrap items-center justify-between gap-2">
            {fields[key][2]}
            <input className="w-28 rounded-lg border border-border bg-background p-2" required type="number" min={fields[key][0]} max={fields[key][1]}
              value={Number.isNaN(draft[key]) ? "" : draft[key]} onChange={e => setDraft({...draft,[key]:e.target.valueAsNumber})}/>
          </label>)}
          <label className="block space-y-2">
            {fa ? "شناسه نودهای در حال تخلیه با جداکننده ویرگول. نشست‌های سالم حفظ می‌شوند." : "Draining agent IDs, separated by commas. Healthy bindings stay active."}
            <input dir="ltr" className="w-full rounded-lg border border-border bg-background p-2" maxLength={16511}
              value={(draft.draining ?? []).join(",")} onChange={e => setDraft({...draft,draining:e.target.value.split(",")})}/>
          </label>
        </> : <>
          <label className="flex items-center gap-2"><input type="checkbox" checked={draft.enabled} onChange={e => setDraft({...draft,enabled:e.target.checked})}/>{fa ? "انتخاب یک نود برای IPv4 و IPv6" : "Use one edge for IPv4 and IPv6"}</label>
          {strategies.map(strategy => <label key={strategy} className="flex items-start gap-2">
            <input className="mt-1" type="radio" name="strategy" disabled={!draft.enabled} checked={draft.strategy===strategy} onChange={() => setDraft({...draft,strategy})}/>{labels[strategy]}
          </label>)}
        </>}
        {save && <button className="rounded-lg bg-primary px-4 py-2 text-primary-foreground disabled:opacity-50" type="submit" disabled={!canSubmit}>{fa ? "ذخیره" : "Save"}</button>}
      </fieldset>
    </form>}
    <Dialog open={confirming} onOpenChange={open => { if (!open && !requestInFlight.current) setConfirming(false); }}>
      <DialogContent dir={fa ? "rtl" : "ltr"} showCloseButton={false} aria-busy={busy} className="wraplink-user-dialog text-start">
        <DialogHeader>
          <div className="flex items-center gap-3">
            <span className="grid size-10 shrink-0 place-items-center rounded-lg border border-amber-500/30 bg-amber-500/10 text-amber-600 dark:text-amber-300">
              <AlertTriangle className="size-5" aria-hidden="true" />
            </span>
            <DialogTitle className="leading-snug">{t("edgeConfirmTitle")}</DialogTitle>
          </div>
          <DialogDescription className="leading-6">{t("edgeConfirmDescription")}</DialogDescription>
        </DialogHeader>
        <DialogFooter>
          <Button type="button" variant="outline" size="lg" className="min-h-11" disabled={busy} onClick={() => { if (!requestInFlight.current) setConfirming(false); }}>
            {t("cancel")}
          </Button>
          <Button type="button" size="lg" className="min-h-11" disabled={!canSubmit} onClick={() => void submit()}>
            {t(busy ? "saving" : "edgeConfirmApply")}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  </main>;
}
