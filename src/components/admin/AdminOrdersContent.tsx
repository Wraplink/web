"use client";

import { useSearchParams } from "next/navigation";
import { useLocale } from "next-intl";
import { useQuery } from "@tanstack/react-query";
import { adminOrders } from "@/lib/api/admin";
import { Link } from "@/i18n/navigation";

export default function AdminOrdersContent() {
  const locale = useLocale(),
    fa = locale === "fa";
  const t = (en: string, ir: string) => (fa ? ir : en);
  const filter = useSearchParams().get("queue");
  const queue = filter === "pending" || filter === "failed" ? filter : "";
  const orders = useQuery({
    queryKey: ["admin-orders", queue],
    queryFn: () => adminOrders(queue),
    retry: false,
  });
  const fields = fa
    ? ["سفارش", "مشتری", "وضعیت", "رسید", "مبلغ (واحد خرد)", "تاریخ ثبت"]
    : ["Order", "Customer", "Status", "Receipt", "Amount (minor)", "Created"];
  const names: Record<string, string> = {
    pending_payment: "در انتظار پرداخت",
    confirmed: "تأیید شده",
    active: "فعال",
    expired: "منقضی",
    cancelled: "لغو شده",
    approved: "تأیید شده",
    pending_review: "در انتظار بررسی",
    rejected: "رد شده",
  };
  const status = (code: string) =>
    fa ? names[code] || code : code.replace(/_/g, " ");
  return (
    <main className="wraplink-connection min-h-screen bg-background text-foreground p-4 sm:p-8">
      <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-bold">
          {t("Order management", "مدیریت سفارش‌ها")}
        </h1>
        <button
          disabled={orders.isFetching}
          onClick={() => void orders.refetch()}
          className="rounded-lg border border-border px-4 py-2"
        >
          {t("Refresh", "به‌روزرسانی")}
        </button>
      </div>
      {queue && (
        <p className="mb-4">
          {queue === "pending"
            ? t("Pending payment", "در انتظار پرداخت")
            : t(
                "Failed payments in the last 24 hours",
                "پرداخت ناموفق در ۲۴ ساعت اخیر",
              )}{" "}
          ·{" "}
          <Link className="underline" href="/admin/orders">
            {t("All orders", "همه سفارش‌ها")}
          </Link>
        </p>
      )}
      {orders.isPending ? (
        <p role="status">{t("Loading orders…", "دریافت سفارش‌ها…")}</p>
      ) : orders.isError ? (
        <p role="alert" className="mb-4 text-destructive">
          {t("Unable to load orders", "دریافت سفارش‌ها ناموفق بود")}
        </p>
      ) : !orders.data.length ? (
        <p>{t("No matching orders", "سفارشی یافت نشد")}</p>
      ) : (
        <>
          <div className="overflow-x-auto rounded-xl border border-border">
            <table className="w-full text-start text-sm">
              <thead className="bg-muted">
                <tr>
                  {fields.map((field) => (
                    <th scope="col" key={field} className="p-3 text-start">
                      {field}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {orders.data.map((o) => (
                  <tr key={o.id} className="border-t border-border">
                    <td dir="ltr" className="p-3 font-mono text-xs">
                      {o.id}
                    </td>
                    <td dir="ltr" className="p-3">
                      {o.email}
                    </td>
                    <td className="p-3">{status(o.status)}</td>
                    <td className="p-3">{status(o.receiptStatus || "—")}</td>
                    <td dir="ltr" className="p-3">
                      {o.amountMinor} {o.currency}
                    </td>
                    <td className="p-3">
                      {new Date(o.createdAt).toLocaleDateString(locale)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="mt-3 text-xs text-muted-foreground">
            {t(
              "Latest 100 orders. Receipt decisions are available in Payment reviews.",
              "۱۰۰ سفارش آخر. برای تصمیم‌گیری درباره رسیدها به بررسی پرداخت‌ها بروید.",
            )}
          </p>
        </>
      )}
    </main>
  );
}
