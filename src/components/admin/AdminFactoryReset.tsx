"use client";

import { useEffect, useState } from "react";
import { useTranslations } from "next-intl";
import { isAxiosError } from "axios";
import { AlertTriangle, RotateCcw } from "lucide-react";
import { apiClient } from "@/lib/api/client";
import { useAdminCapabilities } from "./adminCapabilities";

type Scope = "all" | "network" | "payment_methods" | "email_marketing";
type SettingKey =
  | "gaming_dns_strategy" | "idle_enabled" | "idle_minutes"
  | "card" | "isp" | "crypto"
  | "inactivity_days" | "purchase_days" | "cooldown_days";
type Preview = {
  scope: Scope;
  availableScopes: Scope[];
  settings: { key: SettingKey; current: string; default: string }[];
  fingerprint: string;
};
type ResetResult = { changed: boolean; auditId?: string };

const endpoint = "/api/v1/admin/factory-reset";

export default function AdminFactoryReset() {
  const t = useTranslations("FactoryReset");
  const authorized = useAdminCapabilities().includes("access");
  const [scope, setScope] = useState<Scope>("all");
  const [preview, setPreview] = useState<Preview>();
  const [scopes, setScopes] = useState<Scope[]>(["all", "network", "payment_methods"]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [reload, setReload] = useState(0);
  const [password, setPassword] = useState("");
  const [confirmation, setConfirmation] = useState("");
  const [backupConfirmed, setBackupConfirmed] = useState(false);
  const [error, setError] = useState("");
  const [result, setResult] = useState<ResetResult>();

  useEffect(() => {
    if (!authorized) return;
    const controller = new AbortController();
    apiClient.get<Preview>(endpoint, { params: { scope }, signal: controller.signal })
      .then(({ data }) => {
        if (controller.signal.aborted) return;
        setPreview(data);
        setScopes(data.availableScopes);
      })
      .catch(() => {
        if (controller.signal.aborted) return;
        setPreview(undefined);
        setError(t("loadError"));
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, [scope, reload, authorized, t]);

  const changed = preview?.settings.filter((setting) => setting.current !== setting.default).length ?? 0;
  const ready = authorized && !loading && !saving && preview?.scope === scope &&
    changed > 0 && password.length > 0 && confirmation === "FACTORY RESET" && backupConfirmed;

  function clearConfirmation() {
    setPassword("");
    setConfirmation("");
    setBackupConfirmed(false);
  }

  function refresh() {
    clearConfirmation();
    setError("");
    setResult(undefined);
    setPreview(undefined);
    setLoading(true);
    setReload((value) => value + 1);
  }

  async function reset() {
    if (!ready || !preview) return;
    setSaving(true);
    setError("");
    setResult(undefined);
    try {
      const { data } = await apiClient.post<ResetResult>(endpoint, {
        scope, fingerprint: preview.fingerprint, password, confirmation, backupConfirmed,
      });
      setResult(data);
      setPreview(undefined);
      setLoading(true);
      setReload((value) => value + 1);
    } catch (failure) {
      // Refresh before allowing a retry: on a network timeout the outcome may
      // be unknown, and another administrator may have changed the settings.
      const status = isAxiosError(failure) ? failure.response?.status : undefined;
      setError(t(status === 409 ? "stale" : status === 403 ? "forbidden" : status === 429 ? "limited" : "resetError"));
      setPreview(undefined);
      setLoading(true);
      setReload((value) => value + 1);
    } finally {
      clearConfirmation();
      setSaving(false);
    }
  }

  function formatValue(value: string) {
    if (value === "true") return t("enabled");
    if (value === "false") return t("disabled");
    if (value === "selective") return t("selective");
    if (value === "hijack_all") return t("hijackAll");
    return value;
  }

  if (!authorized) {
    return <p role="alert" className="p-6 text-muted-foreground">{t("forbidden")}</p>;
  }

  return (
    <main className="mx-auto max-w-5xl space-y-5 p-4 text-foreground sm:p-8">
      <header className="space-y-1">
        <h1 className="text-xl font-bold">{t("title")}</h1>
        <p className="text-sm text-muted-foreground">{t("intro")}</p>
      </header>

      <section className="flex items-start gap-3 rounded-xl border border-amber-500/40 bg-amber-500/10 p-4">
        <AlertTriangle size={22} className="mt-0.5 shrink-0 text-amber-600 dark:text-amber-400" aria-hidden />
        <div className="space-y-1">
          <h2 className="font-semibold">{t("warningTitle")}</h2>
          <p className="text-sm leading-6">{t("warning")}</p>
          <p className="text-sm leading-6 text-muted-foreground">{t("preserved")}</p>
        </div>
      </section>

      <section className="space-y-4 rounded-xl border border-border bg-card p-4 sm:p-5">
        <div className="flex flex-wrap items-end gap-3">
          <label className="min-w-52 flex-1 space-y-1 text-sm font-medium">
            <span>{t("scope")}</span>
            <select className="block w-full rounded-lg border border-border bg-background px-3 py-2" value={scope} disabled={loading || saving} onChange={(event) => {
              clearConfirmation();
              setResult(undefined);
              setError("");
              setPreview(undefined);
              setLoading(true);
              setScope(event.target.value as Scope);
            }}>
              {scopes.map((value) => <option key={value} value={value}>{t(`scopes.${value}`)}</option>)}
            </select>
          </label>
          <button type="button" className="inline-flex items-center gap-2 rounded-lg border border-border px-3 py-2 text-sm disabled:opacity-50" onClick={refresh} disabled={loading || saving}>
            <RotateCcw size={15} aria-hidden />{t("refresh")}
          </button>
        </div>
        {loading && <p role="status" className="text-sm text-muted-foreground">{t("loading")}</p>}
        {error && <p role="alert" className="rounded-lg border border-destructive/40 p-3 text-sm text-destructive">{error}</p>}
        {result && (
          <div role="status" className="space-y-1 rounded-lg border border-green-500/40 bg-green-500/10 p-3 text-sm">
            <p className="font-medium">{t(result.changed ? "success" : "unchanged")}</p>
            {result.auditId && <p className="break-all text-muted-foreground">{t("auditId")} <code dir="ltr">{result.auditId}</code></p>}
          </div>
        )}
        {preview?.scope === scope && (
          <>
            <h2 className="text-sm font-semibold">{t("preview", { count: changed })}</h2>
            <div className="overflow-x-auto">
              <table className="w-full text-start text-sm">
                <thead className="border-b border-border text-muted-foreground">
                  <tr><th className="p-2 text-start">{t("setting")}</th><th className="p-2 text-start">{t("current")}</th><th className="p-2 text-start">{t("default")}</th></tr>
                </thead>
                <tbody>
                  {preview.settings.map((setting) => (
                    <tr key={setting.key} className="border-b border-border last:border-b-0">
                      <th scope="row" className="p-2 text-start font-medium">{t(`settings.${setting.key}`)}</th>
                      <td className="p-2 text-muted-foreground">{formatValue(setting.current)}</td>
                      <td className={`p-2 ${setting.current !== setting.default ? "font-semibold text-amber-700 dark:text-amber-300" : "text-muted-foreground"}`}>
                        {formatValue(setting.default)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            {changed === 0 && <p role="status" className="text-sm text-muted-foreground">{t("unchanged")}</p>}
          </>
        )}
      </section>

      {preview?.scope === scope && changed > 0 && (
        <form className="space-y-4 rounded-xl border border-destructive/40 bg-card p-4 sm:p-5" onSubmit={(event) => { event.preventDefault(); void reset(); }}>
          <h2 className="font-semibold text-destructive">{t("confirmTitle")}</h2>
          <fieldset disabled={saving || loading} className="space-y-4">
            <label className="flex gap-2 text-sm leading-6">
              <input type="checkbox" className="mt-1 h-4 w-4 shrink-0" checked={backupConfirmed} onChange={(event) => setBackupConfirmed(event.target.checked)} />
              <span>{t("backupConfirmed")}</span>
            </label>
            <div className="grid gap-3 sm:grid-cols-2">
              <label className="space-y-1 text-sm font-medium">
                <span>{t("password")}</span>
                <input type="password" autoComplete="current-password" maxLength={1024} required className="block w-full rounded-lg border border-border bg-background px-3 py-2" value={password} onChange={(event) => setPassword(event.target.value)} />
              </label>
              <label className="space-y-1 text-sm font-medium">
                <span>{t("confirmation")}</span>
                <input dir="ltr" type="text" autoComplete="off" spellCheck={false} required className="block w-full rounded-lg border border-border bg-background px-3 py-2" placeholder="FACTORY RESET" value={confirmation} onChange={(event) => setConfirmation(event.target.value)} />
              </label>
            </div>
            <button type="submit" disabled={!ready} className="inline-flex items-center gap-2 rounded-lg bg-destructive px-4 py-2 font-semibold text-white disabled:cursor-not-allowed disabled:opacity-50">
              <RotateCcw size={16} aria-hidden />{t(saving ? "resetting" : "reset")}
            </button>
          </fieldset>
        </form>
      )}
    </main>
  );
}
