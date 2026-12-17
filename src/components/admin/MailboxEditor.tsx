"use client";
import { useEffect, useState, useRef } from "react";
import { isAxiosError } from "axios";
import {
  X,
  Plus,
  Inbox,
  HardDrive,
  Forward,
  Users,
  PenLine,
  Mail,
  Check,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import {
  Dialog,
  DialogContent,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog";
import { apiClient } from "@/lib/api/client";
import type { Account } from "./MailCenter";

const base = "/api/v1/admin/mail/";
const units = { MiB: 2 ** 20, GiB: 2 ** 30 };
type Unit = keyof typeof units;
type Admin = { id: string; name: string; email: string };
const errors: Record<string, [string, string]> = {
  invalid_address: [
    "Enter a valid mailbox address.",
    "نشانی معتبر صندوق را وارد کنید.",
  ],
  unsupported_address: [
    "Choose a configured domain and avoid the reserved transactional address.",
    "دامنهٔ پیکربندی‌شده را انتخاب کنید و از نشانی رزروشده استفاده نکنید.",
  ],
  address_taken: [
    "This address is already assigned or retired.",
    "این نشانی قبلاً ثبت یا حذف شده است.",
  ],
  invalid_name: [
    "Remove line breaks from the display name.",
    "خط جدید را از نام نمایشی حذف کنید.",
  ],
  invalid_quota: [
    "Enter a positive quota that converts to a whole number of bytes.",
    "سهمیه باید مثبت و معادل تعداد صحیحی بایت باشد.",
  ],
  invalid_alias: [
    "Use valid aliases on configured domains.",
    "نام‌های مستعار معتبر با دامنهٔ پیکربندی‌شده وارد کنید.",
  ],
  duplicate_alias: [
    "Each alias must be unique and different from the mailbox address.",
    "نام‌های مستعار باید یکتا و متفاوت از نشانی صندوق باشند.",
  ],
  alias_unavailable: [
    "An alias is taken or its domain has not been added.",
    "نام مستعار تکراری است یا دامنهٔ آن افزوده نشده است.",
  ],
  invalid_forward: [
    "Choose a different active local mailbox. Forwarding chains are unavailable.",
    "صندوق محلی فعال دیگری انتخاب کنید. بازارسال زنجیره‌ای مجاز نیست.",
  ],
  invalid_admin: [
    "Select an active administrator with Mail Center access.",
    "مدیر فعال دارای دسترسی به مرکز ایمیل انتخاب کنید.",
  ],
  duplicate_admin: [
    "Select each administrator only once.",
    "هر مدیر را فقط یک بار انتخاب کنید.",
  ],
  missing_account: [
    "This mailbox no longer exists. Refresh the list.",
    "این صندوق دیگر موجود نیست. فهرست را بازخوانی کنید.",
  ],
  confirmation: [
    "Type the exact mailbox address to retire it.",
    "برای حذف، نشانی دقیق صندوق را وارد کنید.",
  ],
  forbidden: [
    "You do not have permission to make this change.",
    "اجازهٔ این تغییر را ندارید.",
  ],
  invalid_request: [
    "Check the form values and shorten long entries.",
    "مقادیر فرم را بررسی و ورودی‌های طولانی را کوتاه کنید.",
  ],
  failed: [
    "Mailbox changes could not be saved. Retry or check the service.",
    "ذخیرهٔ تغییرات صندوق ناموفق بود. دوباره تلاش کنید یا سرویس را بررسی کنید.",
  ],
};
const validAddress = (v: string) =>
  /^[a-z0-9][a-z0-9._+-]{0,63}@[a-z0-9][a-z0-9.-]*[.][a-z]{2,}$/.test(v) &&
  !v.includes("..") &&
  !v.includes(".@");
// Decimal input must also round-trip byte-sized legacy quotas below 0.000001 GiB.
function quotaText(bytes: number, unit: Unit) {
  const value = bytes / units[unit];
  return value > 0 && value < 0.000001
    ? value.toFixed(30).replace(/0+$/, "")
    : String(value);
}
function quotaBytes(value: string, unit: Unit) {
  const normalized = value
    .trim()
    .replace(/[۰-۹٠-٩]/g, (c) => String(c.charCodeAt(0) & 15))
    .replace("٫", ".");
  const bytes = Number(normalized) * units[unit];
  return /^(?:\d+\.?\d*|\.\d+)$/.test(normalized) &&
    Number.isSafeInteger(bytes) &&
    bytes > 0
    ? bytes
    : 0;
}
const fieldCodes: Record<string, string[]> = {
  address: ["invalid_address", "unsupported_address", "address_taken"],
  name: ["invalid_name"],
  quota: ["invalid_quota"],
  aliases: ["invalid_alias", "duplicate_alias", "alias_unavailable"],
  forward: ["invalid_forward"],
  admins: ["invalid_admin", "duplicate_admin"],
  confirm: ["confirmation"],
};
const selectClass =
  "mt-1 min-w-0 rounded-lg border border-input bg-popover px-2 text-base md:text-sm h-11 sm:h-10";
export default function MailboxEditor({
  fa,
  initial,
  canDelete,
  onClose,
  accounts,
  domains,
  used,
}: {
  accounts: Account[];
  domains: { configured: string[]; active: Record<string, boolean> };
  used?: number;
  fa: boolean;
  initial: Account;
  canDelete: boolean;
  onClose: (saved: boolean) => void;
}) {
  const t = (en: string, ir: string) => (fa ? ir : en);
  const [edit, set] = useState(initial);
  const [unit, changeUnit] = useState<Unit>(
    initial.quota % units.GiB === 0 ? "GiB" : "MiB",
  );
  const [amount, changeAmount] = useState(quotaText(initial.quota, unit));
  const configured = domains.configured.filter(Boolean);
  const [domain, setDomain] = useState(
    initial.address.split("@")[1] || configured[0] || "",
  );
  const [pending, enter] = useState("");
  const address = initial.id
    ? initial.address
    : edit.address.trim().toLowerCase() + "@" + domain;
  const occupied = new Set(
    accounts
      .filter((a) => a.id !== initial.id)
      .flatMap((a) => [a.address, ...a.aliases]),
  );
  const targets = accounts.filter(
    (a) =>
      a.enabled &&
      !a.forward &&
      a.id !== initial.id &&
      domains.active[a.address.split("@")[1]],
  );
  const chained =
    !!initial.id && accounts.some((a) => a.forward === initial.address);
  const lock = useRef(false);
  const body = useRef<HTMLDivElement>(null);
  const [confirm, verify] = useState("");
  const [query, search] = useState("");
  const [results, found] = useState<Admin[] | null>(null);
  const [lookupFailed, lookupError] = useState(false);
  const [attempt, retry] = useState(0);
  const [busy, wait] = useState(false);
  const [error, fail] = useState("");
  useEffect(() => {
    let active = true;
    const controller =
      typeof AbortController === "undefined"
        ? undefined
        : new AbortController();
    const timer = setTimeout(async () => {
      try {
        const { data } = await apiClient.post<Admin[]>(
          base + "administrators",
          { search: query.trim() },
          { signal: controller?.signal },
        );
        if (active) {
          if (!Array.isArray(data))
            throw new Error("Invalid directory response");
          found(data);
          lookupError(false);
        }
      } catch {
        if (active) lookupError(true);
      }
    }, 250);
    return () => {
      active = false;
      clearTimeout(timer);
      controller?.abort();
    };
  }, [query, attempt]);
  const available = results?.filter(
    (a) => !edit.grants.some((g) => g.user === a.id),
  );
  const quota = quotaBytes(amount, unit);
  const dirty =
    JSON.stringify(edit) !== JSON.stringify(initial) ||
    !!pending ||
    !!confirm ||
    quota !== initial.quota ||
    (!initial.id && domain !== configured[0]);
  useEffect(() => {
    if (!dirty) return;
    const warn = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = "";
    };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);
  function close() {
    if (
      !lock.current &&
      (!dirty ||
        window.confirm(
          t(
            "Discard unsaved mailbox changes?",
            "تغییرات ذخیره‌نشده کنار گذاشته شوند؟",
          ),
        ))
    )
      onClose(false);
  }
  const field = Object.keys(fieldCodes).find((k) =>
    fieldCodes[k].includes(error),
  );
  function message(k: string) {
    return field === k ? (
      <p
        id={"error-" + k}
        role="alert"
        className="mt-1 text-sm text-destructive"
      >
        {errors[error][fa ? 1 : 0]}
      </p>
    ) : null;
  }
  function attrs(k: string) {
    return {
      "aria-invalid": field === k,
      "aria-describedby": field === k ? "error-" + k : undefined,
    };
  }
  function report(code: string) {
    fail(code);
    requestAnimationFrame(() => {
      const el = body.current?.querySelector<HTMLElement>(
        '[aria-invalid="true"]',
      );
      el?.focus();
      el?.scrollIntoView({ block: "center" });
    });
  }
  function aliasList() {
    const list = [
      ...edit.aliases,
      ...(pending.trim()
        ? pending
            .split(/[,،;\s]+/)
            .filter(Boolean)
            .map((a) => a.toLowerCase())
        : []),
    ];
    if (
      list.some(
        (a) => !validAddress(a) || !configured.includes(a.split("@")[1]),
      )
    ) {
      report("invalid_alias");
      return;
    }
    if (new Set([address, ...list]).size !== list.length + 1) {
      report("duplicate_alias");
      return;
    }
    if (list.some((a) => occupied.has(a))) {
      report("alias_unavailable");
      return;
    }
    return list;
  }
  function add() {
    const aliases = aliasList();
    if (aliases) {
      set({ ...edit, aliases });
      enter("");
      fail("");
    }
  }
  async function save(remove = false) {
    if (lock.current) return;
    const forward = edit.forward || "";
    if (!remove) {
      if (!validAddress(address)) return report("invalid_address");
      if (occupied.has(address)) return report("address_taken");
      if (!quota) return report("invalid_quota");
      if (
        forward !== initial.forward &&
        forward &&
        (chained || !targets.some((a) => a.address === forward))
      )
        return report("invalid_forward");
      if (new Set(edit.grants.map((g) => g.user)).size !== edit.grants.length)
        return report("duplicate_admin");
    }
    const list = remove ? [] : aliasList();
    if (!list) return;
    lock.current = true;
    wait(true);
    fail("");
    try {
      if (remove)
        await apiClient.delete(base + "manage", {
          data: { id: edit.id, address, confirm },
        });
      else
        await apiClient.post(base + "manage", {
          id: edit.id,
          address,
          name: edit.name,
          forward,
          quota,
          aliases: list,
          enabled: edit.enabled,
          signature: edit.signature,
          rotate: !!edit.rotate,
          grants: edit.grants.map(({ user, send }) => ({ user, send })),
        });
      onClose(true);
    } catch (err) {
      const response = isAxiosError(err) ? err.response : undefined;
      const code = response?.data?.code;
      report(
        response?.status === 403
          ? "forbidden"
          : typeof code === "string" && Array.isArray(errors[code])
            ? code
            : "failed",
      );
    } finally {
      lock.current = false;
      wait(false);
    }
  }
  return (
    <Dialog
      open
      onOpenChange={(v) => {
        if (!v) close();
      }}
    >
      <DialogContent
        dir={fa ? "rtl" : "ltr"}
        lang={fa ? "fa" : "en"}
        showCloseButton={false}
        style={fa ? { fontFamily: "var(--font-persian)" } : undefined}
        className="wraplink-user-dialog mailbox-editor flex h-screen max-w-full rounded-none flex-col gap-0 overflow-hidden p-0 text-start text-foreground sm:h-auto sm:max-h-[92vh] sm:max-w-[860px] sm:rounded-2xl max-sm:supports-[height:100dvh]:h-[100dvh]"
      >
        <header className="flex shrink-0 items-center gap-3 border-b border-border p-4">
          <Mail className="shrink-0 text-primary" />
          <div className="min-w-0 grow">
            <DialogTitle>
              {edit.id
                ? t("Edit mailbox", "ویرایش صندوق")
                : t("Create mailbox", "افزودن صندوق")}
            </DialogTitle>
            <DialogDescription>
              {t("Mail Center", "مرکز ایمیل")}
            </DialogDescription>
          </div>
          <Button
            variant="ghost"
            size="icon"
            disabled={busy}
            aria-label={t("Close", "بستن")}
            onClick={close}
          >
            <X />
          </Button>
        </header>
        <div
          ref={body}
          className="min-h-0 grow overflow-y-auto overscroll-contain px-4 sm:px-6"
        >
          <fieldset
            disabled={busy}
            onChange={() => fail("")}
            className="min-w-0 divide-y divide-border [&_section]:space-y-3 [&_section]:py-5 [&_h3]:flex [&_h3]:items-center [&_h3]:gap-2 [&_h3]:font-semibold [&_h3_svg]:size-5 [&_h3_svg]:text-primary [&_small]:block [&_small]:pt-1 [&_small]:text-xs [&_small]:text-muted-foreground [&_input]:mt-1 [&_input:not([type=checkbox])]:h-11 sm:[&_input:not([type=checkbox])]:h-10 [&_input[type=checkbox]]:size-5 [&_input[type=checkbox]]:accent-primary"
          >
            <section>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3>
                  <Inbox />
                  {t("General information", "اطلاعات عمومی")}
                </h3>
                <label className="flex min-h-11 items-center gap-2">
                  <input
                    type="checkbox"
                    checked={edit.enabled}
                    onChange={(e) =>
                      set({ ...edit, enabled: e.target.checked })
                    }
                  />
                  {edit.enabled
                    ? t("Active", "فعال")
                    : t("Inactive", "غیرفعال")}
                </label>
              </div>
              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label htmlFor="mail-local">
                    {t("Email address", "نشانی ایمیل")}
                  </label>
                  <div className="flex items-center gap-2" dir="ltr">
                    <Input
                      id="mail-local"
                      autoCapitalize="none"
                      autoComplete="off"
                      readOnly={!!edit.id}
                      {...attrs("address")}
                      value={
                        edit.id ? edit.address.split("@")[0] : edit.address
                      }
                      onChange={(e) =>
                        set({ ...edit, address: e.target.value })
                      }
                    />
                    @
                    <select
                      className={selectClass + " w-1/2 shrink-0"}
                      aria-label={t("Domain", "دامنه")}
                      disabled={!!edit.id}
                      value={domain}
                      onChange={(e) => setDomain(e.target.value)}
                    >
                      {(edit.id ? [domain] : configured).map((d) => (
                        <option key={d}>{d}</option>
                      ))}
                    </select>
                  </div>
                  {message("address")}
                  <small>
                    {domains.active[domain] === false
                      ? t(
                          "Delivery is disabled for this domain.",
                          "دریافت برای این دامنه غیرفعال است.",
                        )
                      : edit.id
                        ? t(
                            "The address cannot be changed.",
                            "نشانی قابل تغییر نیست.",
                          )
                        : t(
                            "Enter the part before @ and select a domain.",
                            "بخش قبل از @ را وارد و دامنه را انتخاب کنید.",
                          )}
                  </small>
                </div>
                <div>
                  <label>
                    {t("Display name", "نام نمایشی")}
                    <Input
                      {...attrs("name")}
                      dir="auto"
                      value={edit.name}
                      onChange={(e) => set({ ...edit, name: e.target.value })}
                    />
                  </label>
                  {message("name")}
                  <small>
                    {t("Shown to recipients.", "گیرندگان این نام را می‌بینند.")}
                  </small>
                </div>
              </div>
            </section>
            <section>
              <h3>
                <HardDrive />
                {t("Storage and quota", "فضا و سهمیه")}
              </h3>
              <div className="grid items-center gap-4 sm:grid-cols-2">
                <div>
                  <label htmlFor="mail-quota">{t("Quota", "سهمیه")}</label>
                  <div className="flex gap-2" dir="ltr">
                    <Input
                      {...attrs("quota")}
                      id="mail-quota"
                      inputMode="decimal"
                      value={amount}
                      onChange={(e) => changeAmount(e.target.value)}
                    />
                    <select
                      aria-label={t("Quota unit", "واحد سهمیه")}
                      className={selectClass + " shrink-0"}
                      value={unit}
                      onChange={(e) => {
                        const next = e.target.value as Unit;
                        if (quota) changeAmount(quotaText(quota, next));
                        changeUnit(next);
                      }}
                    >
                      <option>MiB</option>
                      <option>GiB</option>
                    </select>
                  </div>
                  {message("quota")}
                </div>
                <div>
                  {used !== undefined ? (
                    <>
                      <small>
                        {t("Used", "مصرف‌شده")} ·{" "}
                        <bdi>{(used / units.MiB).toFixed(2)} MiB</bdi>
                      </small>
                      {quota > 0 && (
                        <progress
                          aria-label={t("Storage used", "فضای مصرف‌شده")}
                          className="h-2 w-full accent-primary"
                          value={Math.min(used, quota)}
                          max={quota}
                        />
                      )}
                    </>
                  ) : (
                    <small>
                      {edit.id ? (
                        t("Usage unavailable", "مصرف نامشخص")
                      ) : (
                        <bdi>1 GiB = 1,024 MiB</bdi>
                      )}
                    </small>
                  )}
                </div>
              </div>
            </section>
            <section>
              <h3>
                <Forward />
                {t("Aliases and forwarding", "نام‌های مستعار و بازارسال")}
              </h3>
              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label htmlFor="alias-entry">
                    {t("Aliases", "نام‌های مستعار")}
                  </label>
                  <div
                    className="mt-1 flex flex-wrap items-center gap-1 rounded-lg border border-input p-1"
                    dir="ltr"
                  >
                    {edit.aliases.map((alias) => (
                      <Button
                        key={alias}
                        variant="secondary"
                        className="h-auto max-w-full whitespace-normal break-all"
                        aria-label={t("Remove", "حذف") + " " + alias}
                        onClick={() => {
                          fail("");
                          set({
                            ...edit,
                            aliases: edit.aliases.filter((a) => a !== alias),
                          });
                        }}
                      >
                        {alias}
                        <X />
                      </Button>
                    ))}
                    <Input
                      id="alias-entry"
                      {...attrs("aliases")}
                      autoCapitalize="none"
                      inputMode="email"
                      className="basis-32 grow border-none"
                      value={pending}
                      placeholder="help@example.org"
                      onChange={(e) => enter(e.target.value)}
                      onKeyDown={(e) => {
                        if (
                          !e.nativeEvent.isComposing &&
                          ["Enter", ",", "،"].includes(e.key)
                        ) {
                          e.preventDefault();
                          add();
                        }
                      }}
                    />
                    <Button
                      size="icon"
                      variant="ghost"
                      disabled={!pending.trim()}
                      onClick={add}
                      aria-label={t("Add alias", "افزودن نام مستعار")}
                    >
                      <Plus />
                    </Button>
                  </div>
                  {message("aliases")}
                  <small>
                    {t(
                      "Press Enter or + to add an address.",
                      "برای افزودن نشانی، Enter یا + را بزنید.",
                    )}
                  </small>
                </div>
                <div>
                  <label>
                    {t("Forward a copy to", "ارسال رونوشت به")}
                    <select
                      {...attrs("forward")}
                      className={selectClass + " block w-full"}
                      value={edit.forward || ""}
                      onChange={(e) =>
                        set({ ...edit, forward: e.target.value })
                      }
                    >
                      <option value="">{t("Off", "خاموش")}</option>
                      {initial.forward &&
                        !targets.some((a) => a.address === initial.forward) && (
                          <option value={initial.forward}>
                            {initial.forward} ·{" "}
                            {t("Unavailable", "در دسترس نیست")}
                          </option>
                        )}
                      {!chained &&
                        targets.map((a) => (
                          <option key={a.id}>{a.address}</option>
                        ))}
                    </select>
                  </label>
                  {message("forward")}
                  <small>
                    {chained
                      ? t(
                          "This mailbox receives forwarded mail. Chains are disabled.",
                          "این صندوق رونوشت دریافت می‌کند و بازارسال زنجیره‌ای مجاز نیست.",
                        )
                      : t(
                          "The original stays here. Only active local mailboxes can receive copies.",
                          "نسخهٔ اصلی در این صندوق می‌ماند. فقط صندوق محلی فعال می‌تواند رونوشت دریافت کند.",
                        )}
                  </small>
                </div>
              </div>
            </section>
            <section>
              <h3>
                <Users />
                {t("Administrator access", "دسترسی مدیران")} (
                {edit.grants.length})
              </h3>
              <small>
                {t(
                  "Assignment grants read access. Enable Send separately.",
                  "مدیر انتخاب‌شده دسترسی خواندن دارد. ارسال را جداگانه فعال کنید.",
                )}
              </small>
              {edit.grants.map((g) => (
                <div
                  key={g.user}
                  className="flex flex-wrap items-center gap-2 rounded-lg border border-border p-2"
                >
                  <span
                    aria-hidden
                    className="grid size-9 place-items-center rounded-full bg-secondary text-primary"
                  >
                    {(g.name || g.email || "?").slice(0, 1).toUpperCase()}
                  </span>
                  <div className="min-w-0 grow basis-40 break-all">
                    <bdi>{g.name || t("Administrator", "مدیر")}</bdi>
                    <br />
                    <bdi className="text-xs text-muted-foreground">
                      {g.email ||
                        t("Profile unavailable", "نمایه در دسترس نیست")}
                    </bdi>
                  </div>
                  <span className="flex items-center gap-1">
                    <Check className="size-4 text-primary" />
                    {t("Read", "خواندن")}
                  </span>
                  <label className="flex min-h-11 items-center gap-2">
                    <input
                      type="checkbox"
                      aria-label={
                        t("Send as mailbox", "ارسال از صندوق") +
                        " " +
                        (g.email || g.name || t("Administrator", "مدیر"))
                      }
                      checked={g.send}
                      onChange={(e) =>
                        set({
                          ...edit,
                          grants: edit.grants.map((x) =>
                            x.user === g.user
                              ? { ...x, send: e.target.checked }
                              : x,
                          ),
                        })
                      }
                    />
                    {t("Send", "ارسال")}
                  </label>
                  <Button
                    variant="ghost"
                    size="icon"
                    aria-label={
                      t("Remove", "حذف") +
                      " " +
                      (g.email || g.name || t("Administrator", "مدیر"))
                    }
                    onClick={() =>
                      set({
                        ...edit,
                        grants: edit.grants.filter((x) => x.user !== g.user),
                      })
                    }
                  >
                    <X />
                  </Button>
                </div>
              ))}
              {message("admins")}
              <Input
                {...attrs("admins")}
                type="search"
                dir="auto"
                maxLength={128}
                aria-label={t("Find administrator", "جستجوی مدیر")}
                placeholder={t(
                  "Search by name or email",
                  "جستجو با نام یا ایمیل",
                )}
                value={query}
                onChange={(e) => {
                  search(e.target.value);
                  found(null);
                  lookupError(false);
                }}
              />
              {lookupFailed ? (
                <p role="alert">
                  {t(
                    "Administrator search failed.",
                    "جستجوی مدیران ناموفق بود.",
                  )}{" "}
                  <Button
                    variant="outline"
                    onClick={() => {
                      lookupError(false);
                      retry((x) => x + 1);
                    }}
                  >
                    {t("Retry", "تلاش دوباره")}
                  </Button>
                </p>
              ) : !available ? (
                <p role="status">{t("Searching…", "در حال جستجو…")}</p>
              ) : !available.length ? (
                <p role="status">
                  {t(
                    "No other matching administrators.",
                    "مدیر دیگری یافت نشد.",
                  )}
                </p>
              ) : (
                <div className="max-h-40 divide-y divide-border overflow-y-auto rounded-lg border border-border">
                  {available.map((a) => (
                    <Button
                      key={a.id}
                      variant="ghost"
                      className="h-auto w-full justify-start whitespace-normal py-2 text-start"
                      onClick={() => {
                        set({
                          ...edit,
                          grants: [
                            ...edit.grants,
                            {
                              user: a.id,
                              name: a.name,
                              email: a.email,
                              send: false,
                            },
                          ],
                        });
                        if (query) {
                          search("");
                          found(null);
                        }
                      }}
                    >
                      <Plus />
                      <span className="min-w-0 break-all">
                        <bdi>{a.name}</bdi>
                        <br />
                        <bdi className="text-xs text-muted-foreground">
                          {a.email}
                        </bdi>
                      </span>
                    </Button>
                  ))}
                </div>
              )}
            </section>
            <section>
              <h3>
                <PenLine />
                <label htmlFor="mail-signature">
                  {t("Email signature", "امضای ایمیل")}
                </label>
              </h3>
              <Textarea
                className="min-h-32 resize-y"
                id="mail-signature"
                dir="auto"
                rows={5}
                value={edit.signature}
                onChange={(e) => set({ ...edit, signature: e.target.value })}
              />
              <small>
                {t(
                  "Plain text added to outgoing messages.",
                  "متن ساده به انتهای پیام‌های ارسالی افزوده می‌شود.",
                )}
              </small>
            </section>
            {edit.id && (
              <section>
                <h3>{t("Advanced settings", "تنظیمات پیشرفته")}</h3>
                <label className="flex items-center gap-2 py-4">
                  <input
                    type="checkbox"
                    checked={!!edit.rotate}
                    onChange={(e) => set({ ...edit, rotate: e.target.checked })}
                  />
                  {t(
                    "Rotate mailbox credentials on save",
                    "تغییر رمز صندوق هنگام ذخیره",
                  )}
                </label>
              </section>
            )}
            {edit.id && canDelete && (
              <details className="py-4">
                <summary className="cursor-pointer text-destructive">
                  {t("Retire account", "حذف حساب")}
                </summary>
                <label>
                  {t(
                    "Type the address to confirm. Stored mail is retained.",
                    "نشانی را وارد کنید. پیام‌ها حفظ می‌شوند.",
                  )}
                  <Input
                    {...attrs("confirm")}
                    dir="ltr"
                    value={confirm}
                    onChange={(e) => verify(e.target.value)}
                  />
                </label>
                {message("confirm")}
                <Button
                  variant="destructive"
                  disabled={busy || confirm !== edit.address}
                  onClick={() => void save(true)}
                >
                  {t("Confirm", "تأیید")}
                </Button>
              </details>
            )}
          </fieldset>
        </div>
        <footer className="shrink-0 space-y-2 border-t border-border bg-background p-4 pb-[max(1rem,env(safe-area-inset-bottom))] max-sm:[&_button]:h-11 max-sm:[&_button]:flex-1">
          {error && !field && (
            <p role="alert" className="text-destructive">
              {errors[error][fa ? 1 : 0]}
            </p>
          )}
          <div className="flex justify-end gap-2">
            <Button disabled={busy} variant="outline" onClick={close}>
              {t("Cancel", "انصراف")}
            </Button>
            <Button disabled={busy} onClick={() => void save()}>
              {busy ? t("Saving…", "در حال ذخیره…") : t("Save", "ذخیره")}
            </Button>
          </div>
        </footer>
      </DialogContent>
    </Dialog>
  );
}
