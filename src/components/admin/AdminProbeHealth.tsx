"use client";

export type ProbeHealth = {
  kind: "gaming_dns" | "developer_dns" | "origin_dns" | "sni";
  targetIp: string;
  domain: string;
  agentId: string;
  status: string;
  latencyMs: number | null;
  lastCheckedAt: string | null;
  lastSuccessAt: string | null;
  failureReason: string;
};

const kinds = [
  ["gaming_dns", "Gaming DNS", "DNS بازی"],
  ["developer_dns", "Developer DNS", "DNS برنامه‌نویس"],
  ["origin_dns", "Origin HTTPS", "حل‌کننده مبدأ HTTPS"],
  ["sni", "SNI forwarding", "هدایت SNI"],
] as const;

export default function AdminProbeHealth({measurements, locale, error, loading}: {
  measurements: ProbeHealth[];
  locale: string;
  error: boolean;
  loading: boolean;
}) {
  const fa = locale === "fa";
  const labels: Record<string, [string, string, string]> = {
    healthy: ["Healthy", "سالم", "text-green-400"],
    degraded: ["Degraded", "ناپایدار", "text-amber-300"],
    unhealthy: ["Unhealthy", "ناسالم", "text-red-400"],
    unverified: ["Unverified", "تأیید نشده", "text-gray-400"],
  };
  return <section className="mt-8 rounded-xl border border-white/15 p-5" dir={fa ? "rtl" : "ltr"}>
    <h2 className="font-semibold">{fa ? "سلامت مستقل سرویس‌های شبکه" : "Independent service health"}</h2>
    <p className="mt-2 text-sm text-gray-400">{fa ? "نتایج آزمون واقعی، مستقل از ضربان حیات نودها." : "Active probe results, independent of node heartbeats."}</p>
    {error ? <p role="alert" className="mt-4 text-amber-300">{fa ? "دریافت نتایج آزمون ممکن نیست." : "Probe results unavailable."}</p> :
      loading ? <p className="mt-4 text-sm">{fa ? "در حال بارگذاری…" : "Loading probes…"}</p> :
      <div className="mt-4 grid gap-3 md:grid-cols-2">
        {kinds.map(([kind, en, persian]) => {
          const rows = measurements.filter(m => m.kind === kind);
          return <div key={kind} className="min-w-0 rounded-lg border border-white/10 p-4">
            <h3 className="font-medium">{fa ? persian : en}</h3>
            {rows.length === 0 && <p className="mt-2 text-sm text-gray-400">{fa ? "آزمونی پیکربندی نشده" : "No configured probes"}</p>}
            {rows.map(m => {
              const age = m.lastCheckedAt ? Date.now() - Date.parse(m.lastCheckedAt) : Infinity;
              const status = age <= 120000 && age >= -30000 ? m.status : "unverified";
              const label = labels[status] || labels.unverified;
              return <div key={JSON.stringify([m.targetIp,m.domain,m.agentId])} className="mt-3 border-t border-white/10 pt-3 text-sm">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="break-all font-medium" dir="ltr">{m.targetIp}</span>
                  <span className={label[2]}>{label[fa ? 1 : 0]}</span>
                </div>
                <p className="break-all text-gray-400" dir="ltr">{m.agentId ? m.agentId + " · " : ""}{m.domain}</p>
                <p className="mt-1 text-xs text-gray-400">{fa ? "آخرین آزمون: " : "Last check: "}{m.lastCheckedAt ? new Date(m.lastCheckedAt).toLocaleString(locale) : "—"}{status !== "unverified" && m.latencyMs != null && <span dir="ltr"> · {m.latencyMs.toFixed(1)} ms</span>}</p>
                {status !== "unverified" && m.failureReason && <p className="mt-1 break-words text-xs text-amber-300" dir="auto">{m.failureReason}</p>}
              </div>;
            })}
          </div>;
        })}
      </div>}
  </section>;
}
