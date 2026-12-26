"use client";
import AdministratorDirectory from "./AdministratorDirectory";
import { useState, useEffect } from "react";
import { useAdminCapabilities } from "./adminCapabilities";
import { useLocale } from "next-intl";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  adminPermissions,
  saveAdminPermissions,
  type AdminPermission,
  type GrantableAdminPermission as Grant,
} from "@/lib/api/admin";
import { adminGroups, effectiveGrants, inherited } from "./adminNavigation";
import {
  all,
  assigned,
  descriptions,
  resources,
  toggle,
} from "./permissionMatrix";

const control =
  "rounded-lg border border-border bg-background px-3 py-2 text-sm disabled:opacity-50";
function Bulk({
  ids,
  value,
  label,
  onChange,
}: {
  ids: Grant[];
  value: Grant[];
  label: string;
  onChange: (value: Grant[]) => void;
}) {
  const count = ids.filter((id) => value.includes(id)).length;
  return (
    <label className="inline-flex min-h-10 items-center gap-2 text-sm font-medium">
      <input
        type="checkbox"
        className="size-4 accent-primary"
        checked={count === ids.length}
        ref={(el) => {
          if (el) el.indeterminate = count > 0 && count < ids.length;
        }}
        onChange={() => onChange(toggle(value, ids))}
      />
      {label}{" "}
      <bdi>
        {count}/{ids.length}
      </bdi>
    </label>
  );
}
export default function AdminAccessContent() {
  const caps = useAdminCapabilities();
  const finance: Grant[] = [
    "currencies_view", "currencies_manage", "rates_manage",
    "tax_manage", "fees_manage", "financial_reports_view",
  ];
  const allowed = (key: Grant) =>
    (!finance.includes(key) || caps.includes("payment_review")) &&
    (["payment_review", "discount_admin"] as const).every(
      (role) =>
        caps.includes(role) ||
        (key !== role && !inherited[role]?.includes(key)),
    );
  const fa = useLocale() === "fa",
    t = (en: string, ir: string) => (fa ? ir : en);
  const [revoking, setRevoking] = useState(false),
    [user, setUser] = useState<AdminPermission>(),
    [value, setValue] = useState<Grant[]>([]),
    [query, setQuery] = useState(""),
    [filter, setFilter] = useState("all"),
    [busy, setBusy] = useState(false),
    [confirm, setConfirm] = useState(false),
    [message, setMessage] = useState("");
  const initial = user ? assigned(user) : [],
    effective = effectiveGrants(value),
    changes = all.filter(
      (key) => initial.includes(key) !== value.includes(key),
    ),
    dirty = changes.length > 0;
  const warning = t(
    "Discard unsaved changes?",
    "تغییرات ذخیره‌نشده کنار گذاشته شود؟",
  );
  useEffect(() => {
    if (!dirty) return;
    const unload = (event: BeforeUnloadEvent) => {
      event.preventDefault();
      event.returnValue = true;
    };
    const navigate = (event: MouseEvent) => {
      if (
        event.target instanceof Element &&
        event.target.closest("a[href]") &&
        !window.confirm(warning)
      ) {
        event.preventDefault();
        event.stopPropagation();
      }
    };
    window.addEventListener("beforeunload", unload);
    document.addEventListener("click", navigate, true);
    return () => {
      window.removeEventListener("beforeunload", unload);
      document.removeEventListener("click", navigate, true);
    };
  }, [dirty, warning]);
  async function open(target: AdminPermission, eligible: boolean) {
    if (busy) return;
    setBusy(true);
    setMessage("");
    try {
      const [row] = await adminPermissions(target.userId);
      if (
        !row ||
        row.userId !== target.userId ||
        (assigned(row).length === 0) !== eligible
      )
        throw Error();
      setQuery("");
      setFilter("all");
      setUser(row);
      setValue(assigned(row));
    } catch {
      setMessage(
        t(
          "Account not found, protected or unavailable.",
          "حساب یافت نشد، محافظت‌شده یا در دسترس نیست.",
        ),
      );
    } finally {
      setBusy(false);
    }
  }
  async function save() {
    if (!user || busy) return;
    setBusy(true);
    setConfirm(false);
    try {
      await saveAdminPermissions(user.userId, initial, revoking ? [] : value);
      setUser(undefined);
      setValue([]);
      setMessage(
        revoking || !value.length
          ? t("Administrative access revoked.", "دسترسی مدیریت لغو شد.")
          : t("Permissions saved.", "مجوزها ذخیره شدند."),
      );
    } catch {
      setMessage(
        t(
          "Save failed. Reload the account to check for concurrent changes.",
          "ذخیره ناموفق بود. حساب را برای بررسی تغییرات هم‌زمان دوباره بارگذاری کنید.",
        ),
      );
    } finally {
      setBusy(false);
    }
  }
  const bulk = (ids: Grant[], label: string) => (
    <Bulk ids={ids} label={label} value={value} onChange={setValue} />
  );
  const groups = adminGroups
    .map((group) => {
      const rows = group.items.map((item) => {
        const ids: Grant[] = (
          resources[item.path as keyof typeof resources] ?? []
        ).filter(allowed);
        const matches = ids.filter(
          (key) =>
            [group.en, group.fa, item.en, item.fa, key, ...descriptions[key]]
              .join(" ")
              .toLowerCase()
              .includes(query.trim().toLowerCase()) &&
            (filter === "all" ||
              (filter === "assigned"
                ? value.includes(key)
                : filter === "inherited"
                  ? effective.has(key) && !value.includes(key)
                  : !effective.has(key))),
        );
        return { item, ids, matches };
      });
      return {
        group,
        rows: rows.filter((row) => row.matches.length),
        ids: rows.flatMap((row) => row.ids),
      };
    })
    .filter((group) => group.rows.length);
  return (
    <main
      dir={fa ? "rtl" : "ltr"}
      className="mx-auto max-w-6xl space-y-5 p-4 text-foreground sm:p-8"
    >
      <h1 className="text-2xl font-bold">
        {t("User permissions", "مجوزهای کاربران")}
      </h1>
      <p className="text-sm text-muted-foreground">
        {t(
          "Only access administrators can edit assignments. Protected accounts are excluded.",
          "فقط مدیران دسترسی می‌توانند مجوزها را ویرایش کنند. حساب‌های محافظت‌شده مستثنا هستند.",
        )}
      </p>
      {!user && <AdministratorDirectory busy={busy} select={open} />}
      <div role="status">{message}</div>
      {user && (
        <fieldset className="min-w-0 space-y-3" disabled={busy}>
          <legend className="mb-3 break-all font-semibold">
            <bdi className="block">{user.name}</bdi>
            <bdi>{user.email}</bdi>
          </legend>
          {initial.length > 0 && (
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-sm text-muted-foreground">
                {t("Assigned permissions", "مجوزهای اختصاص‌یافته")} ·{" "}
                {initial.length}
              </span>
              <button
                className={control + " text-destructive"}
                disabled={!initial.every(allowed)}
                onClick={() => {
                  setRevoking(true);
                  setConfirm(true);
                }}
              >
                {t("Revoke access", "لغو دسترسی")}
              </button>
              {!initial.every(allowed) && (
                <p className="text-sm">
                  {t(
                    "You cannot revoke grants outside your delegation scope.",
                    "لغو مجوزهای خارج از محدوده اختیار شما ممکن نیست.",
                  )}
                </p>
              )}
            </div>
          )}
          <div className="flex flex-wrap items-center gap-3">
            <input
              className={control + " min-w-0 flex-1"}
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={t("Search permissions", "جستجوی مجوزها")}
              aria-label={t("Search permissions", "جستجوی مجوزها")}
            />
            <select
              className={control}
              aria-label={t("Filter", "فیلتر")}
              value={filter}
              onChange={(e) => setFilter(e.target.value)}
            >
              <option value="all">{t("All", "همه")}</option>
              <option value="assigned">{t("Assigned", "مستقیم")}</option>
              <option value="inherited">{t("Inherited", "ارثی")}</option>
              <option value="none">{t("No access", "بدون دسترسی")}</option>
            </select>
            {bulk(all.filter(allowed), t("Select all", "انتخاب همه"))}
          </div>
          <p className="text-sm text-muted-foreground">
            {t(
              "Checkboxes edit direct grants. Inherited access comes from other grants. Bulk changes include filtered rows.",
              "گزینه‌ها مجوز مستقیم را تغییر می‌دهند. دسترسی ارثی ناشی از سایر مجوزهاست. انتخاب گروهی شامل ردیف‌های فیلترشده است.",
            )}
          </p>
          {!groups.length && <p>{t("No matches", "نتیجه‌ای یافت نشد")}</p>}
          {groups.map(({ group, rows, ids }) => (
            <details
              key={group.en}
              open
              className="rounded-xl border border-border bg-card text-card-foreground"
            >
              <summary className="cursor-pointer p-4 font-semibold">
                {t(group.en, group.fa)}{" "}
                <bdi className="ms-2 text-sm text-muted-foreground">
                  {ids.filter((key) => value.includes(key)).length}/{ids.length}
                </bdi>
              </summary>
              <div className="px-4">
                {bulk(ids, t("All in ", "همه در ") + t(group.en, group.fa))}
              </div>
              {rows.map(({ item, ids, matches }) => (
                <div
                  key={item.path}
                  className="grid gap-2 border-t border-border p-4 md:grid-cols-[14rem_1fr]"
                >
                  <div>{bulk(ids, t(item.en, item.fa))}</div>
                  <div className="grid gap-1">
                    {matches.map((key) => (
                      <label
                        key={key}
                        className="flex min-h-11 items-center gap-3 rounded-lg px-2 text-sm hover:bg-muted"
                      >
                        <input
                          type="checkbox"
                          className="size-4 shrink-0 accent-primary"
                          checked={value.includes(key)}
                          onChange={() => setValue(toggle(value, [key]))}
                        />
                        <span className="flex-1">
                          {descriptions[key][fa ? 1 : 0]}
                          <bdi className="block text-xs text-muted-foreground">
                            {key}
                          </bdi>
                        </span>
                        <span className="text-xs">
                          {value.includes(key)
                            ? t("Assigned", "مستقیم")
                            : effective.has(key)
                              ? t("Inherited", "ارثی")
                              : "—"}
                        </span>
                      </label>
                    ))}
                  </div>
                </div>
              ))}
            </details>
          ))}
          <footer className="sticky bottom-0 flex flex-wrap items-center gap-2 rounded-xl border border-border bg-card p-3 shadow-lg">
            <span className="me-auto text-sm" aria-live="polite">
              {value.length} {t("assigned", "مستقیم")} · {effective.size}{" "}
              {t("effective", "مؤثر")}{" "}
              {dirty && t("· Unsaved changes", "· تغییرات ذخیره‌نشده")}
            </span>
            <button
              className={control}
              disabled={!dirty}
              onClick={() => setValue(initial)}
            >
              {t("Reset", "بازنشانی")}
            </button>
            <button
              className={control}
              onClick={() => {
                if (!dirty || window.confirm(warning)) {
                  setUser(undefined);
                  setValue([]);
                  setMessage("");
                }
              }}
            >
              {t("Cancel", "انصراف")}
            </button>
            <button
              className="rounded-lg bg-primary px-5 py-2 text-primary-foreground disabled:opacity-50"
              disabled={!dirty}
              onClick={() => {
                setRevoking(false);
                setConfirm(true);
              }}
            >
              {t("Save", "ذخیره")} ({changes.length})
            </button>
          </footer>
        </fieldset>
      )}
      <Dialog open={confirm} onOpenChange={setConfirm}>
        <DialogContent
          className="wraplink-user-dialog max-h-[90vh] overflow-y-auto break-words"
          dir={fa ? "rtl" : "ltr"}
        >
          <DialogHeader>
            <DialogTitle>
              {revoking || !value.length
                ? t("Revoke administrative access?", "دسترسی مدیریت لغو شود؟")
                : t("Confirm access changes", "تأیید تغییرات دسترسی")}
            </DialogTitle>
            <DialogDescription>
              <bdi>{user?.email}</bdi> ·{" "}
              {t(
                "Changes apply on the next request.",
                "تغییرات در درخواست بعدی اعمال می‌شوند.",
              )}
            </DialogDescription>
          </DialogHeader>
          <ul className="max-h-60 overflow-auto">
            {(revoking ? initial : changes).map((key) => (
              <li key={key}>
                {!revoking && value.includes(key)
                  ? t("Grant", "اعطا")
                  : t("Revoke", "لغو")}{" "}
                <bdi>{key}</bdi>
              </li>
            ))}
          </ul>
          <DialogFooter>
            <DialogClose className={control}>
              {t("Cancel", "انصراف")}
            </DialogClose>
            <button className={control} onClick={() => void save()}>
              {revoking || !value.length
                ? t("Confirm revocation", "تأیید لغو دسترسی")
                : t("Confirm changes", "تأیید تغییرات")}
            </button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </main>
  );
}
