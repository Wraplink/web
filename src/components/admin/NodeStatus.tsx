"use client";

import {useState} from "react";
import {useLocale} from "next-intl";
import {Button} from "@/components/ui/button";
import {Dialog, DialogContent, DialogTitle, DialogDescription} from "@/components/ui/dialog";
import {apiClient} from "@/lib/api/client";
import {useReading} from "./networkData";

type Impact = {
  registered?: boolean; healthy?: boolean; online?: boolean;
  validation?: "legacy" | "pending" | "failed" | "passed";
  enabled: boolean; eligible: boolean; alternative: boolean; pending: boolean;
  sessions: number; routes: number; allocations: number;
  changed: string | null; reason: string;
};

export default function NodeStatus({kind,id,manage,refresh}: {
  kind: string; id: string; manage: boolean; refresh: () => unknown;
}) {
  const locale = useLocale();
  const fa = locale === "fa";
  const path = "nodes/" + kind + "/" + encodeURIComponent(id) + "/status";
  const query = useReading<Impact>(path);
  const [target,setTarget] = useState<Impact>();
  const [reason,setReason] = useState("");
  const [busy,setBusy] = useState(false);
  const [failed,setFailed] = useState(false);
  const status = query.data;
  const enable = fa ? "فعال‌سازی" : "Enable";
  const disable = fa ? "غیرفعال‌سازی" : "Disable";
  const error = fa ? "وضعیت نود را دوباره بررسی کنید" : "Refresh to check node status";
  if (!status) return <span>{query.isError ? error : "…"}</span>;

  const validation = {
    legacy: fa ? "قدیمی" : "Legacy", pending: fa ? "در انتظار" : "Pending",
    failed: fa ? "ناموفق" : "Failed", passed: fa ? "موفق" : "Passed"
  };
  const blocked = !status.enabled && (status.validation === "pending" || status.validation === "failed" || status.online === false);

  async function change() {
    if (!target || busy) return;
    setBusy(true);
    try {
      await apiClient.put("/api/v1/admin/network/" + path, {enabled: !target.enabled, reason});
      await query.refetch();
      setTarget(undefined);
      await refresh();
    } catch { setFailed(true); }
    finally { setBusy(false); }
  }

  return <div className="grid gap-1 text-sm" dir={fa ? "rtl" : "ltr"}>
    <strong>{status.enabled ? (fa ? "فعال" : "Enabled") : (fa ? "غیرفعال" : "Disabled")}</strong>
    <span>{status.eligible ? (fa ? "قابل تخصیص" : "Eligible") : (fa ? "غیرقابل تخصیص" : "Unavailable")}
      {" · "}{fa ? "نشست‌ها" : "Sessions"} {status.sessions}</span>
    {status.validation && <>
      <span>{status.registered ? (fa ? "ثبت شده" : "Registered") : (fa ? "ثبت نشده" : "Unregistered")}
        {" · "}{status.online ? (fa ? "آنلاین" : "Online") : (fa ? "آفلاین" : "Offline")}
        {" · "}{status.healthy ? (fa ? "سالم" : "Healthy") : (fa ? "ناسالم" : "Unhealthy")}</span>
      <span>{fa ? "اعتبارسنجی" : "Validation"} · {validation[status.validation]}</span>
      {blocked && manage && <small>{fa ? "اتصال و اعتبارسنجی را در پلتفرم بررسی کنید." : "Check connectivity and complete validation on Platform."}</small>}
    </>}
    {status.changed && <small>{new Date(status.changed).toLocaleString(locale)}</small>}
    {status.reason && <bdi className="max-w-60 whitespace-normal break-words">{status.reason}</bdi>}
    {status.pending && <small>{fa ? "همگام‌سازی تأیید نشده" : "Sync unconfirmed"}</small>}
    {manage && <Button variant="outline" size="sm" disabled={blocked || busy || query.isError}
      onClick={async () => {
        setFailed(false); setReason("");
        const result = await query.refetch();
        if (result.isSuccess) setTarget(result.data); else setFailed(true);
      }}>{status.enabled ? disable : enable}</Button>}
    {!target && (failed || query.isError) && <span role="alert">{error}</span>}
    <Dialog open={!!target} onOpenChange={open => {if (!busy && !open) setTarget(undefined);}}>
      {target && <DialogContent dir={fa ? "rtl" : "ltr"}>
        <DialogTitle>{target.enabled ? disable : enable} · {kind} · <bdi>{id}</bdi></DialogTitle>
        <DialogDescription>
          {fa ? "نشست‌ها" : "Sessions"} {target.sessions} · {fa ? "مسیرها" : "Routes"} {target.routes} · {fa ? "تخصیص‌ها" : "Allocations"} {target.allocations}
        </DialogDescription>
        {target.enabled && <>
          <p>{fa ? "ممکن است سرویس قطع شود و اتصال مجدد لازم باشد." : "Service may be interrupted. Clients may need to reconnect."}</p>
          {!target.alternative && <strong>{fa ? "جایگزین آماده‌ای یافت نشد." : "No ready replacement found."}</strong>}
          <label>{fa ? "دلیل اختیاری" : "Reason (optional)"}
            <textarea className="w-full rounded border bg-background p-2" maxLength={500} value={reason} onChange={e=>setReason(e.target.value)} />
          </label>
        </>}
        {failed && <span role="alert">{error}</span>}
        <Button disabled={busy} onClick={change}>{target.enabled ? disable : enable}</Button>
      </DialogContent>}
    </Dialog>
  </div>;
}
