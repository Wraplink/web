"use client";
import {useAdminCapabilities} from "@/components/admin/adminCapabilities";

import { useState, type FormEvent } from "react";
import { useSearchParams } from "next/navigation";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { apiClient } from "@/lib/api/client";

const url = "/api/v1/admin/contact-messages";
const statuses = ["new", "in_progress", "answered", "closed"] as const;
type Status = (typeof statuses)[number];
type Message = {
  id: string;
  name: string;
  email: string;
  subject: string;
  message: string;
  createdAt: string;
  status: Status;
  version: number;
  changedAt: string | null;
  changedBy: string | null;
  changedByName: string | null;
};
type Result = {
  messages: Message[];
  total: number;
  page: number;
  limit: number;
};

export default function AdminContactMessagesContent({
  locale,
}: {
  locale: string;
}) {
  const params = useSearchParams();
  return (
    <ContactList
      key={params.toString()}
      locale={locale}
      initial={params.get("status") || ""}
      day={params.get("period") === "day"}
    />
  );
}

function ContactList({
  locale,
  initial,
  day,
}: {
  locale: string;
  initial: string;
  day: boolean;
}) {
 const caps=useAdminCapabilities();

  const fa = locale === "fa",
    t = (en: string, ir: string) => (fa ? ir : en);
  const labels: Record<Status, string> = {
    new: t("New", "جدید"),
    in_progress: t("In Progress", "در حال پیگیری"),
    answered: t("Answered", "پاسخ داده شده"),
    closed: t("Closed", "بسته شده"),
  };
  const [status, filter] = useState(
    ["actionable", ...statuses].includes(initial) ? initial : "",
  );
  const [recent, setRecent] = useState(day);
  const [query, type] = useState(""),
    [search, find] = useState(""),
    [page, go] = useState(1);
  const client = useQueryClient();
  const list = useQuery({
    queryKey: ["contacts", status, recent, search, page],
    queryFn: async ({ signal }) =>
      (
        await apiClient.get<Result>(url, {
          params: {
            status,
            period: recent ? "day" : undefined,
            search,
            page,
            limit: 20,
          },
          signal,
        })
      ).data,
    retry: false,
  });
  const save = useMutation({
    mutationFn: ({ item, next }: { item: Message; next: Status }) =>
      apiClient.patch(url + "/" + item.id + "/status", {
        status: next,
        version: item.version,
      }),
    onSuccess: (_, { next }) => {
      const leaves =
        status === "actionable"
          ? next === "closed" || next === "answered"
          : !!status && status !== next;
      if (leaves && page > 1 && list.data?.messages.length === 1) go(page - 1);
    },
    onSettled: async () => {
      await Promise.all(
        ["contacts", "operations"].map((key) =>
          client.invalidateQueries({ queryKey: [key] }),
        ),
      );
    },
  });
  const conflict =
    (save.error as { response?: { status?: number } } | null)?.response
      ?.status === 409;
  const submit = (e: FormEvent) => {
    e.preventDefault();
    go(1);
    find(query.trim());
  };
  const pages = Math.max(1, Math.ceil((list.data?.total ?? 0) / 20));
  const control =
    "min-h-11 rounded-lg border border-border bg-background px-3 py-2 disabled:opacity-50";
  return (
    <main className="wraplink-connection min-h-screen bg-background text-foreground p-4 sm:p-8">
      <div className="mx-auto max-w-5xl space-y-5">
        <h1 className="text-2xl font-bold">
          {t("Contact messages", "پیام‌های تماس")}
        </h1>
        <p className="text-muted-foreground">
          {t(
            "New and in-progress messages need attention. Marking a message answered does not send an email.",
            "پیام‌های جدید و در حال پیگیری نیازمند رسیدگی هستند. ثبت وضعیت پاسخ داده شده، ایمیل ارسال نمی‌کند.",
          )}
        </p>
        <form onSubmit={submit} role="search" className="flex flex-wrap gap-3">
          <input
            aria-label={t("Search messages", "جستجوی پیام‌ها")}
            value={query}
            maxLength={200}
            onChange={(e) => type(e.target.value)}
            placeholder={t(
              "Name, email, subject or message",
              "نام، ایمیل، موضوع یا متن پیام",
            )}
            className={control + " min-w-0 grow"}
          />
          <button className={control}>{t("Search", "جستجو")}</button>
          {search && (
            <button
              type="button"
              onClick={() => {
                type("");
                find("");
                go(1);
              }}
              className={control}
            >
              {t("Clear", "پاک کردن")}
            </button>
          )}
          <select
            className={control + " max-w-full"}
            aria-label={t("Filter by status", "فیلتر وضعیت")}
            value={status}
            onChange={(e) => {
              filter(e.target.value);
              setRecent(false);
              go(1);
              save.reset();
            }}
          >
            <option value="">{t("All statuses", "همه وضعیت‌ها")}</option>
            <option value="actionable">
              {t("Requires attention", "نیازمند رسیدگی")}
            </option>
            {statuses.map((s) => (
              <option key={s} value={s}>
                {labels[s]}
              </option>
            ))}
          </select>
        </form>
        {recent && (
          <button
            className={control}
            onClick={() => {
              setRecent(false);
              go(1);
            }}
          >
            {t("Last 24 hours · Show all dates", "۲۴ ساعت اخیر · همه تاریخ‌ها")}
          </button>
        )}
        <div className="flex items-center justify-between gap-3 text-sm">
          <span>
            {list.data &&
              t(
                list.data.total + " messages",
                "تعداد پیام‌ها: " + list.data.total,
              )}
          </span>
          <button
            type="button"
            onClick={() => void list.refetch()}
            disabled={list.isFetching}
            className={control}
          >
            {t("Refresh", "بازخوانی")}
          </button>
        </div>
        {list.isPending && (
          <p role="status">{t("Loading…", "در حال بارگذاری…")}</p>
        )}
        {list.isError && (
          <p role="alert">
            {t(
              "Unable to load contact messages. Refresh to retry.",
              "دریافت پیام‌ها ناموفق بود. دوباره تلاش کنید.",
            )}
          </p>
        )}
        {save.isError && (
          <p role="alert">
            {conflict
              ? t(
                  "Another administrator changed this message. The list has been refreshed.",
                  "مدیر دیگری وضعیت را تغییر داده است. فهرست بازخوانی شد.",
                )
              : t(
                  "Could not save status. Please retry.",
                  "ذخیره وضعیت ناموفق بود. دوباره تلاش کنید.",
                )}
          </p>
        )}
        {save.isSuccess && (
          <p role="status">
            {t("Status saved", "وضعیت ذخیره شد")} ·{" "}
            {labels[save.variables.next]}
          </p>
        )}
        {list.data?.messages.length === 0 && (
          <p>{t("No messages found.", "پیامی یافت نشد.")}</p>
        )}
        {list.data?.messages.map((item) => (
          <article
            key={item.id}
            className="rounded-2xl border border-border bg-card p-4 sm:p-6 space-y-3"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="font-bold break-all">{item.subject}</h2>
              <time
                className="text-sm text-muted-foreground"
                dateTime={item.createdAt}
              >
                {new Date(item.createdAt).toLocaleString(locale)}
              </time>
            </div>
            <p className="break-all">
              {item.name} ·{" "}
              <a href={"mailto:" + item.email} className="underline">
                {item.email}
              </a>
            </p>
            <p className="whitespace-pre-wrap break-words" dir="auto">
              {item.message}
            </p>
            <form
              key={item.version}
              className="flex flex-wrap items-center gap-3 border-t border-border pt-3"
              onSubmit={(e) => {
                e.preventDefault();
                const next = new FormData(e.currentTarget).get(
                  "status",
                ) as Status;
                if (next !== item.status) save.mutate({ item, next });
              }}
            >
              <strong>{labels[item.status]}</strong>
              <select
                name="status"
                aria-label={t("Status for ", "وضعیت ") + item.subject}
                className={control + " max-w-full"}
                defaultValue={item.status}
                disabled={!caps.includes("contacts_update")||save.isPending}
              >
                {statuses.map((s) => (
                  <option key={s} value={s}>
                    {labels[s]}
                  </option>
                ))}
              </select>
              <button
                disabled={!caps.includes("contacts_update")||save.isPending || list.isFetching}
                className={control}
              >
                {t("Save status", "ذخیره وضعیت")}
              </button>
            </form>
            {item.changedAt && (
              <p className="text-sm text-muted-foreground break-all">
                {t("Updated by ", "آخرین تغییر توسط ")}
                <bdi>{item.changedByName || item.changedBy}</bdi> ·{" "}
                <time dateTime={item.changedAt}>
                  {new Date(item.changedAt).toLocaleString(locale)}
                </time>
              </p>
            )}
          </article>
        ))}
        {pages > 1 && (
          <nav
            aria-label={t("Message pagination", "صفحه‌بندی پیام‌ها")}
            className="flex items-center justify-center gap-4"
          >
            <button
              disabled={page <= 1}
              onClick={() => go(page - 1)}
              className={control}
            >
              {t("Previous", "قبلی")}
            </button>
            <span>
              {page} / {pages}
            </span>
            <button
              disabled={page >= pages}
              onClick={() => go(page + 1)}
              className={control}
            >
              {t("Next", "بعدی")}
            </button>
          </nav>
        )}
      </div>
    </main>
  );
}
