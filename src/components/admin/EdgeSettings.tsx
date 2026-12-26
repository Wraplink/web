"use client";

import { useEffect, useState } from "react";
import { useLocale, useTranslations } from "next-intl";
import { apiClient } from "@/lib/api/client";
import { useAdminCapabilities } from "./adminCapabilities";

const strategies = ["session", "domain", "client", "round_robin"] as const;
type Settings = {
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
type Snapshot = { revision: number; edge_settings: Settings };

export default function EdgeSettings({ failover = false }: { failover?: boolean }) {
  const fa = useLocale() === "fa";
  const t = useTranslations("Network");
  const save = useAdminCapabilities().includes("domains_save");
  const [snapshot, setSnapshot] = useState<Snapshot>();
  const [draft, setDraft] = useState<Settings>();
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const title = failover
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

  async function submit() {
    if (!save || !draft || !snapshot || busy) return;
    if (!window.confirm(fa ? "ممکن است مسیر اتصال‌های فعال تغییر کند. ادامه می‌دهید؟" : "Active clients may receive a different edge on their next lookup. Apply changes?")) return;
    setBusy(true);
    setMessage("");
    try {
      const { data } = await apiClient.put<Snapshot>("/api/v1/admin/network/edge-settings", {
        revision: snapshot.revision, settings: {...draft, draining: (draft.draining ?? []).map(id=>id.trim()).filter(Boolean)},
      });
      setSnapshot(data);
      setDraft(data.edge_settings);
      setMessage(t("saved"));
    } catch { setMessage(t("stale")); }
    finally { setBusy(false); }
  }

  return <main dir={fa ? "rtl" : "ltr"} className="mx-auto max-w-6xl space-y-5 p-4 text-foreground sm:p-8">
    <h1 className="text-xl font-bold">{title}</h1>
    {message && <p role="status">{message}</p>}
    {!snapshot && !message && <p>{t("loading")}</p>}
    {snapshot && draft && <form className="space-y-4 rounded-xl border border-border bg-background p-5"
      onSubmit={event => { event.preventDefault(); void submit(); }}>
      <p className="text-sm text-muted-foreground">{t("revision")} {snapshot.revision} · {snapshot.edge_settings.enabled ? labels[snapshot.edge_settings.strategy] : (fa ? "گردش قدیمی برای هر درخواست" : "Legacy per-query rotation")}</p>
      <fieldset disabled={!save || busy} className="space-y-4 text-sm">
        {failover ? <>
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
        {save && <button className="rounded-lg bg-primary px-4 py-2 text-primary-foreground disabled:opacity-50" disabled={busy || JSON.stringify(snapshot.edge_settings)===JSON.stringify(draft)}>{fa ? "ذخیره" : "Save"}</button>}
      </fieldset>
    </form>}
  </main>;
}
