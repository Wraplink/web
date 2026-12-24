"use client";

import {useState, type FormEvent} from "react";
import {useLocale} from "next-intl";
import {isAxiosError} from "axios";
import {apiClient} from "@/lib/api/client";
import { useAdminCapabilities } from "./adminCapabilities";

type Reservation = {
  id: string;
  userId: string;
  email: string;
  clientIp: string;
  lastActivityAt: string;
};

const endpoint = "/api/v1/admin/network/ip-reservations";

export default function AdminIPReservations() {
  const canRelease = useAdminCapabilities().includes("ip_release");
  const locale = useLocale();
  const fa = locale === "fa";
  const [query, setQuery] = useState("");
  const [reservation, setReservation] = useState<Reservation | null>(null);
  const [busy, setBusy] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [status, setStatus] = useState("");
  const [error, setError] = useState("");

  async function search(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy || !query.trim()) return;

    setBusy(true);
    setReservation(null);
    setConfirming(false);
    setStatus("");
    setError("");
    try {
      const {data} = await apiClient.get<{reservation: Reservation | null}>(endpoint, {
        params: {query: query.trim()},
      });
      setReservation(data.reservation);
      if (!data.reservation) {
        setStatus(fa ? "رزرو فعالی یافت نشد." : "No active IP reservation found.");
      }
    } catch {
      setError(fa ? "جست‌وجوی رزرو ناموفق بود." : "Could not look up the IP reservation.");
    } finally {
      setBusy(false);
    }
  }

  async function release() {
    if (!canRelease || !reservation || busy) return;

    setBusy(true);
    setError("");
    try {
      await apiClient.delete(`${endpoint}/${encodeURIComponent(reservation.id)}`);
      setReservation(null);
      setConfirming(false);
      setStatus(fa ? "رزرو آی‌پی آزاد شد." : "IP reservation released.");
    } catch (error) {
      if (isAxiosError(error) && error.response?.status === 404) {
        setReservation(null);
        setConfirming(false);
        setStatus(fa ? "این رزرو دیگر فعال نیست." : "This reservation is no longer active.");
      } else {
        setError(fa ? "آزادسازی رزرو ناموفق بود." : "Could not release the IP reservation.");
      }
    } finally {
      setBusy(false);
    }
  }

  const button = "rounded-lg border px-4 py-2 disabled:opacity-50";

  return (
    <main className="network-panel rounded-xl border border-border p-5" aria-labelledby="ip-reservations-title">
      <h1 id="ip-reservations-title" className="text-xl font-bold">
        {fa ? "رزروهای آی‌پی کاربران" : "User IP reservations"}
      </h1>
      <form onSubmit={search} className="mt-4 flex flex-wrap items-end gap-3">
        <label className="block min-w-0 flex-1 text-sm">
          {fa ? "آی‌پی عمومی، ایمیل حساب یا شناسه کاربر" : "Public IP, account email, or user ID"}
          <input
            type="search"
            dir="ltr"
            required
            maxLength={254}
            value={query}
            onChange={(event) => {
              setQuery(event.target.value);
              setReservation(null);
              setConfirming(false);
              setStatus("");
              setError("");
            }}
            disabled={busy}
            className="mt-2 block w-full rounded-lg border border-border bg-transparent p-2"
          />
        </label>
        <button type="submit" disabled={busy || !query.trim()} className={button}>
          {fa ? "جست‌وجو" : "Search"}
        </button>
      </form>
      {status && <p role="status" className="mt-4 text-sm">{status}</p>}
      {error && <p role="alert" className="mt-4 text-sm text-red-400">{error}</p>}
      {reservation && (
        <div className="mt-4 border-t border-border pt-4">
          <dl className="flex flex-wrap gap-x-6 gap-y-3 text-sm">
            <div><dt>{fa ? "آی‌پی عمومی" : "Public IP"}</dt><dd><bdi>{reservation.clientIp}</bdi></dd></div>
            <div><dt>{fa ? "ایمیل حساب" : "Account email"}</dt><dd><bdi>{reservation.email}</bdi></dd></div>
            <div><dt>{fa ? "شناسه کاربر" : "User ID"}</dt><dd><bdi>{reservation.userId}</bdi></dd></div>
            <div><dt>{fa ? "آخرین فعالیت" : "Last activity"}</dt><dd>{new Date(reservation.lastActivityAt).toLocaleString(locale)}</dd></div>
          </dl>
          {canRelease && (
            <div className="mt-4">
              {confirming ? (
                <>
                  <p className="mb-3 text-sm text-amber-200">
                    {fa ? "با آزادسازی این آی‌پی، دسترسی شبکه این حساب برای این نشانی لغو می‌شود." : "Releasing this IP revokes the account’s network access for this address."}
                  </p>
                  <div className="flex flex-wrap gap-3">
                    <button type="button" disabled={busy} onClick={() => setConfirming(false)} className={button}>
                      {fa ? "انصراف" : "Cancel"}
                    </button>
                    <button type="button" disabled={busy} onClick={release} className={`${button} bg-red-700 text-white`}>
                      {fa ? "تأیید آزادسازی" : "Confirm release"}
                    </button>
                  </div>
                </>
              ) : (
                <button type="button" onClick={() => setConfirming(true)} className={`${button} border-red-400/50 text-red-300`}>
                  {fa ? "آزاد کردن آی‌پی" : "Release IP"}
                </button>
              )}
            </div>
          )}
        </div>
      )}
    </main>
  );
}
