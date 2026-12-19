"use client";
import { useEffect, useState } from "react";
import { useLocale } from "next-intl";
import { Search, UserPlus } from "lucide-react";
import { administratorDirectory, type AdminPermission } from "@/lib/api/admin";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { assigned } from "./permissionMatrix";

const button =
  "min-h-10 rounded-lg border border-border px-3 py-2 text-sm font-medium hover:bg-muted disabled:opacity-50";
type Props = {
  busy: boolean;
  select: (row: AdminPermission, eligible: boolean) => void;
};
function Directory({
  busy,
  select,
  eligible = false,
}: Props & { eligible?: boolean }) {
  const fa = useLocale() === "fa",
    t = (en: string, ir: string) => (fa ? ir : en);
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const [data, setData] =
    useState<Awaited<ReturnType<typeof administratorDirectory>>>();
  const [error, setError] = useState(false);
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    const controller = new AbortController();
    const timer = setTimeout(
      () => {
        administratorDirectory(
          eligible ? "eligible" : "admins",
          search.trim(),
          page,
          controller.signal,
        ).then(
          (result) => {
            if (!controller.signal.aborted) setData(result);
          },
          () => {
            if (!controller.signal.aborted) setError(true);
          },
        );
      },
      search ? 250 : 0,
    );
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [eligible, search, page, attempt]);
  function change(next: number) {
    setPage(next);
    setData(undefined);
    setError(false);
  }
  const rows = data?.users ?? [];
  const label = eligible
    ? t("Search registered users", "جستجوی کاربران ثبت‌نام‌شده")
    : t("Search administrators", "جستجوی مدیران");
  return (
    <div className="min-w-0 space-y-3">
      <label className="flex items-center gap-2 rounded-xl border border-border bg-background px-3 focus-within:ring-2 focus-within:ring-ring">
        <Search aria-hidden className="size-4 shrink-0 text-muted-foreground" />
        <input
          type="search"
          dir="auto"
          aria-label={label}
          placeholder={t(
            "Email, username or display name",
            "ایمیل، نام کاربری یا نام نمایشی",
          )}
          className="min-h-12 w-full min-w-0 bg-transparent text-sm outline-none placeholder:text-muted-foreground"
          maxLength={254}
          value={search}
          onChange={(e) => {
            setSearch(e.target.value);
            change(1);
          }}
        />
      </label>
      <div className="overflow-hidden rounded-xl border border-border bg-background">
        <table
          className="w-full table-fixed text-start text-sm"
          aria-label={
            eligible
              ? t("Eligible users", "کاربران واجد شرایط")
              : t("Administrators", "مدیران")
          }
        >
          <thead className="bg-muted text-muted-foreground">
            <tr>
              <th className="p-3 text-start">{t("Account", "حساب کاربری")}</th>
              {!eligible && (
                <th className="hidden w-36 p-3 text-start sm:table-cell">
                  {t("Direct grants", "مجوزهای مستقیم")}
                </th>
              )}
              <th className="w-24 p-3 text-end sm:w-32">
                {t("Action", "عملیات")}
              </th>
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => {
              const action = eligible
                ? t("Select", "انتخاب")
                : t("Edit", "ویرایش");
              return (
                <tr
                  key={row.userId}
                  className="border-t border-border hover:bg-muted"
                >
                  <td className="break-words p-3">
                    <bdi className="block font-semibold">{row.name}</bdi>
                    <bdi className="break-all text-muted-foreground">
                      {row.email}
                    </bdi>
                    {!eligible && (
                      <span className="block text-xs sm:hidden">
                        {assigned(row).length}{" "}
                        {t("direct grants", "مجوز مستقیم")}
                      </span>
                    )}
                  </td>
                  {!eligible && (
                    <td className="hidden p-3 sm:table-cell">
                      {assigned(row).length}
                    </td>
                  )}
                  <td className="p-2 text-end">
                    <button
                      className={button}
                      disabled={busy}
                      aria-label={action + " " + row.email}
                      onClick={() => select(row, eligible)}
                    >
                      {action}
                    </button>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
        {!rows.length && (
          <div
            role="status"
            className="p-6 text-center text-sm text-muted-foreground"
          >
            {error ? (
              <>
                <p>
                  {t("Unable to load accounts.", "دریافت حساب‌ها ناموفق بود.")}
                </p>
                <button
                  className={button}
                  onClick={() => {
                    setError(false);
                    setAttempt((a) => a + 1);
                  }}
                >
                  {t("Retry", "تلاش مجدد")}
                </button>
              </>
            ) : !data ? (
              t("Loading…", "در حال دریافت…")
            ) : (
              t("No matching accounts", "حسابی یافت نشد")
            )}
          </div>
        )}
      </div>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <button
          className={button}
          disabled={page === 1 || busy}
          onClick={() => change(page - 1)}
        >
          {t("Previous", "قبلی")}
        </button>
        <span className="text-sm text-muted-foreground" aria-live="polite">
          {t("Page", "صفحه")} {page}
        </span>
        <button
          className={button}
          disabled={!data?.hasMore || busy}
          onClick={() => change(page + 1)}
        >
          {t("Next", "بعدی")}
        </button>
      </div>
    </div>
  );
}

export default function AdministratorDirectory(props: Props) {
  const [adding, setAdding] = useState(false);
  const fa = useLocale() === "fa",
    t = (en: string, ir: string) => (fa ? ir : en);
  const title = t("Add Administrator", "افزودن مدیر");
  return (
    <section className="space-y-4 rounded-2xl border border-border bg-card p-3 text-card-foreground sm:p-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-lg font-semibold">
          {t("Administrators", "مدیران")}
        </h2>
        <button
          className="inline-flex min-h-11 items-center gap-2 rounded-lg bg-primary px-4 py-2 font-semibold text-primary-foreground"
          disabled={props.busy}
          onClick={() => setAdding(true)}
        >
          <UserPlus aria-hidden className="size-4" />
          {title}
        </button>
      </div>
      <Directory {...props} />
      <Dialog open={adding} onOpenChange={setAdding}>
        <DialogContent
          dir={fa ? "rtl" : "ltr"}
          className="wraplink-user-dialog max-h-[85vh] overflow-y-auto sm:max-w-2xl"
        >
          <DialogHeader>
            <DialogTitle className="px-6">{title}</DialogTitle>
            <DialogDescription>
              {t(
                "Choose a verified user without admin access. Access starts only after you confirm permissions.",
                "یک کاربر تأییدشده بدون دسترسی مدیریت انتخاب کنید. دسترسی پس از تأیید مجوزها فعال می‌شود.",
              )}
            </DialogDescription>
          </DialogHeader>
          {adding && (
            <Directory
              eligible
              busy={props.busy}
              select={(row, eligible) => {
                setAdding(false);
                props.select(row, eligible);
              }}
            />
          )}
        </DialogContent>
      </Dialog>
    </section>
  );
}
