"use client";

import { useEffect, useState } from "react";
import { useLocale, useTranslations } from "next-intl";
import { apiClient } from "@/lib/api/client";
import { useAdminCapabilities } from "./adminCapabilities";

type Strategy = "selective" | "hijack_all";
type Reading = { gaming_dns_strategy?: Strategy; revision: number };

const readStrategy = async (signal?: AbortSignal) =>
  (await apiClient.get<Reading>("/api/v1/admin/network/domains", {
    signal,
    params: { page: 1, pageSize: 10 },
  })).data;

export default function GamingDNSStrategy() {
  const fa = useLocale() === "fa";
  const t = useTranslations("Network");
  const canSave = useAdminCapabilities().includes("domains_save");
  const [reading, setReading] = useState<Reading>();
  const [selected, setSelected] = useState<Strategy>();
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [reload, setReload] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    readStrategy(controller.signal).then((data) => {
      if (controller.signal.aborted) return;
      setReading(data);
      setSelected(data.gaming_dns_strategy);
    }).catch(() => {
      if (!controller.signal.aborted) {
        setReading(undefined);
        setError(t("stale"));
      }
    }).finally(() => {
      if (!controller.signal.aborted) setLoading(false);
    });
    return () => controller.abort();
  }, [reload, t]);

  const supported = reading?.gaming_dns_strategy === "selective" ||
    reading?.gaming_dns_strategy === "hijack_all";

  async function save() {
    if (!canSave || !supported || !selected || saving || loading) return;
    setSaving(true);
    setError("");
    setMessage("");
    try {
      await apiClient.put("/api/v1/admin/network/gaming-dns-strategy", { strategy: selected });
    } catch {
      setError(t("saveError"));
      setSaving(false);
      return;
    }
    try {
      const confirmed = await readStrategy();
      setReading(confirmed);
      setSelected(confirmed.gaming_dns_strategy);
      if (confirmed.gaming_dns_strategy === selected) setMessage(t("saved"));
      else setError(t("stale"));
    } catch {
      setReading(undefined);
      setError(t("stale"));
    } finally {
      setSaving(false);
    }
  }

  return (
    <main dir={fa ? "rtl" : "ltr"} className="mx-auto max-w-6xl space-y-6 p-4 text-foreground sm:p-8">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-xl font-bold">{t("gamingStrategy")}</h1>
        <button type="button" className="rounded-lg border border-border px-3 py-2 disabled:opacity-50" disabled={loading || saving} onClick={() => {
          setLoading(true);
          setError("");
          setMessage("");
          setReload((current) => current + 1);
        }}>{t("refresh")}</button>
      </header>
      <section className="rounded-xl border border-border bg-background p-5">
        <p className="text-sm leading-6 text-muted-foreground">{t("gamingHelp")}</p>
        {loading && <p role="status" className="mt-3">{t("loading")}</p>}
        {error && <p role="alert" className="mt-3 text-red-500">{error}</p>}
        {!loading && reading && !supported && (
          <p role="status" className="mt-3 text-muted-foreground">
            {fa ? "نسخهٔ فعلی بک‌اند از این تنظیم پشتیبانی نمی‌کند." : "This setting is not supported by the current backend."}
          </p>
        )}
        {supported && (
          <form onSubmit={(event) => {
            event.preventDefault();
            void save();
          }}>
            <p className="mt-4 text-sm text-muted-foreground">{t("revision")} {reading?.revision}</p>
            <fieldset disabled={!canSave || saving || loading} className="mt-4 flex flex-wrap items-center gap-4">
              <legend className="sr-only">{t("gamingStrategy")}</legend>
              {(["selective", "hijack_all"] as const).map((value) => (
                <label key={value} className="flex items-center gap-2">
                  <input type="radio" name="strategy" value={value} checked={selected === value} onChange={() => setSelected(value)} />
                  {t(value === "selective" ? "selective" : "hijackAll")}
                </label>
              ))}
              {canSave && (
                <button className="rounded-lg bg-primary px-5 py-2 text-primary-foreground disabled:opacity-50">
                  {saving ? t("saving") : t("saveStrategy")}
                </button>
              )}
            </fieldset>
          </form>
        )}
        {message && <p role="status" className="mt-3 text-green-500">{message}</p>}
      </section>
    </main>
  );
}
