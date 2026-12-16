"use client";

import {useEffect, useRef, useState} from "react";
import {useLocale} from "next-intl";
import {Dialog, DialogClose, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle} from "@/components/ui/dialog";
import {adminPermissions, updateAdminPermission, type AdminPermission, type GrantableAdminPermission} from "@/lib/api/admin";

const grantOptions: {id: GrantableAdminPermission; en: string; fa: string}[] = [
  {id: "payment_review", en: "Review payments", fa: "بررسی پرداخت‌ها"},
  {id: "payment_methods", en: "Manage payment methods", fa: "مدیریت روش‌های پرداخت"},
  {id: "discount_admin", en: "Manage discounts", fa: "مدیریت تخفیف‌ها"},
  {id: "plans", en: "Manage plans", fa: "مدیریت پلن‌ها"},
  {id: "starter_plans", en: "Manage starter plans", fa: "مدیریت پلن‌های شروع رایگان"},
  {id: "support", en: "Reply to and manage support tickets", fa: "پاسخ‌گویی و مدیریت تیکت‌ها"},
  {id: "contact_messages", en: "View contact messages", fa: "مشاهده پیام‌های تماس"},
  {id: "network_monitor", en: "Monitor network (read-only)", fa: "پایش شبکه (فقط خواندنی)"},
  {id: "network_manage", en: "Manage network (includes monitoring)", fa: "مدیریت شبکه (شامل پایش)"},
  {id: "domain_policies", en: "Manage domain policies", fa: "مدیریت سیاست‌های دامنه"},
  {id: "users", en: "View user directory", fa: "مشاهده فهرست کاربران"},
  {id: "orders", en: "View orders", fa: "مشاهده سفارش‌ها"},
  {id: "email_notifications", en: "Manage email notifications", fa: "مدیریت اعلان‌های ایمیلی"},
  {id:"mail_center",en:"Open Mail Center",fa:"دسترسی به مرکز ایمیل"},
  {id:"mail_manage",en:"Manage mail accounts",fa:"مدیریت حساب‌های ایمیل"},
  {id:"mail_delete",en:"Retire mail accounts",fa:"حذف حساب‌های ایمیل"},
  {id: "authentication", en: "Manage Google sign-in settings", fa: "مدیریت تنظیمات ورود با گوگل"},
];

type PermissionOption = typeof grantOptions[number];

type PermissionChange = {
  userId: string;
  options: PermissionOption[];
  enabled: boolean;
};

function hasGrant(user: AdminPermission, permission: GrantableAdminPermission) {
  if (permission === "payment_review") return user.paymentReview;
  if (permission === "discount_admin") return user.discountAdmin;
  return user.sections.includes(permission);
}

function PermissionChecklist({
  label, options, selected, disabled, fa, onToggle,
}: {
  label: string;
  options: PermissionOption[];
  selected: GrantableAdminPermission[];
  disabled: boolean;
  fa: boolean;
  onToggle: (id: GrantableAdminPermission) => void;
}) {
  return (
    <fieldset disabled={disabled} className="min-w-0">
      <legend className="mb-2 text-sm font-semibold">{label}</legend>
      <div className="grid gap-2 sm:grid-cols-2">
        {options.map(option => (
          <label key={option.id} className="flex min-h-11 items-center gap-3 rounded-lg border border-white/15 px-3 py-2 text-sm has-checked:border-cyan-400/60 has-checked:bg-cyan-500/10 has-disabled:opacity-60">
            <input
              type="checkbox"
              checked={selected.includes(option.id)}
              onChange={() => onToggle(option.id)}
              className="size-4 shrink-0 accent-cyan-500"
            />
            {fa ? option.fa : option.en}
          </label>
        ))}
      </div>
    </fieldset>
  );
}

function togglePermission(selected: GrantableAdminPermission[], id: GrantableAdminPermission) {
  return selected.includes(id) ? selected.filter(item => item !== id) : [...selected, id];
}

export default function AdminAccessContent() {
  const fa = useLocale() === "fa";
  const [users, setUsers] = useState<AdminPermission[]>([]);
  const [target, setTarget] = useState("");
  const [grants, setGrants] = useState<GrantableAdminPermission[]>([]);
  const [revocations, setRevocations] = useState<Record<string, GrantableAdminPermission[]>>({});
  const [failures, setFailures] = useState<string[]>([]);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);
  const [pendingChange, setPendingChange] = useState<PermissionChange | null>(null);
  const targetInput = useRef<HTMLInputElement>(null);
  const grantLabel = fa ? "اعطای مجوزهای انتخاب‌شده" : "Grant selected permissions";
  const revokeLabel = fa ? "لغو مجوزهای انتخاب‌شده" : "Revoke selected permissions";
  const formatCount = new Intl.NumberFormat(fa ? "fa" : "en");
  const loadError = fa ? "بارگذاری مجوزها ناموفق بود." : "Unable to load permissions.";

  useEffect(() => {
    let active = true;
    adminPermissions().then(
      result => { if (active) setUsers(result); },
      () => { if (active) setError(loadError); },
    );
    return () => { active = false; };
  }, [loadError]);

  async function confirmChange() {
    if (!pendingChange || busy) return;
    const {userId, options, enabled} = pendingChange;
    setPendingChange(null);
    setBusy(true);
    setError("");
    setNotice("");
    setFailures([]);
    const succeeded = new Set<GrantableAdminPermission>();
    const rejected: string[] = [];
    try {
      for (const option of options) {
        try {
          await updateAdminPermission(userId, option.id, enabled);
          succeeded.add(option.id);
        } catch (err) {
          const detail = (err as {response?: {data?: {error?: string}}}).response?.data?.error;
          const name = fa ? option.fa : option.en;
          rejected.push(detail ? `${name} — ${detail}` : name);
        }
      }
      if (enabled) {
        setGrants(current => current.filter(id => !succeeded.has(id)));
      } else {
        setRevocations(current => ({
          ...current,
          [userId]: (current[userId] ?? []).filter(id => !succeeded.has(id)),
        }));
      }
      if (succeeded.size) {
        const count = formatCount.format(succeeded.size);
        setNotice(fa ? `${count} مجوز به‌روزرسانی شد.` : `Permissions updated: ${count}.`);
      }
      setFailures(rejected);
      await adminPermissions().then(setUsers, () => setError(loadError));
    } finally {
      setBusy(false);
    }
  }

  return <main className="mx-auto max-w-5xl px-6 py-12">
    <h1 className="text-3xl font-bold">{fa ? "مجوزهای مدیریت" : "Administrator permissions"}</h1>
    <p className="my-4 text-gray-400">{fa ? "مجوزها را برای هر کاربر انتخاب کنید. تغییرات ثبت می‌شوند." : "Grant or revoke permissions for a user. Changes are audited."}</p>
    {error && <p role="alert" className="mb-4 text-red-400">{error}</p>}
    {notice && <p role="status" className="mb-4 text-green-300">{notice}</p>}
    {failures.length > 0 && (
      <div role="alert" className="mb-4 rounded-lg border border-red-400/40 bg-red-500/10 p-3 text-red-200">
        <p>{fa ? "به‌روزرسانی این مجوزها ناموفق بود." : "These permissions could not be updated."}</p>
        <ul className="mt-1 list-disc ps-5">{failures.map(message => <li key={message}>{message}</li>)}</ul>
      </div>
    )}
    <form onSubmit={event => {
      event.preventDefault();
      const options = grantOptions.filter(option => grants.includes(option.id));
      if (!busy && options.length && target.trim()) {
        setPendingChange({userId: target.trim(), options, enabled: true});
      }
    }} className="mb-8 grid gap-4 rounded-xl border border-white/15 p-4">
      <label className="grid gap-2 text-sm font-semibold">
        {fa ? "شناسه کاربر" : "User UUID"}
        <input ref={targetInput} dir="ltr" required disabled={busy} value={target} onChange={event => {
          setTarget(event.target.value);
          setGrants([]);
        }} className="min-w-0 rounded-lg border border-white/25 bg-transparent p-3 font-normal" />
      </label>
      <PermissionChecklist
        label={fa ? "مجوزهای قابل اعطا" : "Permissions to grant"}
        options={grantOptions}
        selected={grants}
        disabled={busy}
        fa={fa}
        onToggle={id => setGrants(current => togglePermission(current, id))}
      />
      <button disabled={busy || !target.trim() || !grants.length} className="justify-self-start rounded-lg bg-cyan-700 px-4 py-2 font-medium disabled:opacity-50">
        {grantLabel}{grants.length > 0 && ` (${formatCount.format(grants.length)})`}
      </button>
    </form>
    <div className="space-y-3">
      {users.map(user => {
        const assigned = grantOptions.filter(option => hasGrant(user, option.id));
        const selected = revocations[user.userId] ?? [];
        const options = assigned.filter(option => selected.includes(option.id));
        return (
          <article key={user.userId} className="space-y-3 rounded-xl border border-white/15 p-4">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="min-w-0 font-semibold">
                <bdi className="break-all">{user.email}</bdi>
                <bdi dir="ltr" className="block break-all text-xs font-normal text-gray-400">{user.userId}</bdi>
              </div>
              <button type="button" disabled={busy} onClick={() => {
                if (target !== user.userId) setGrants([]);
                setTarget(user.userId);
                targetInput.current?.focus();
              }} className="rounded-lg border border-cyan-400/40 px-3 py-2 text-sm disabled:opacity-50">
                {fa ? "انتخاب کاربر" : "Select user"}
              </button>
            </div>
            {assigned.length > 0 && (
              <>
                <PermissionChecklist
                  label={fa ? "مجوزهای فعلی" : "Current permissions"}
                  options={assigned}
                  selected={selected}
                  disabled={busy}
                  fa={fa}
                  onToggle={id => setRevocations(current => ({
                    ...current,
                    [user.userId]: togglePermission(current[user.userId] ?? [], id),
                  }))}
                />
                <button
                  type="button"
                  disabled={busy || !options.length}
                  onClick={() => setPendingChange({userId: user.userId, options, enabled: false})}
                  className="rounded-lg border border-red-400/50 px-3 py-2 text-sm font-medium text-red-200 disabled:opacity-50"
                >
                  {revokeLabel}{options.length > 0 && ` (${formatCount.format(options.length)})`}
                </button>
              </>
            )}
          </article>
        );
      })}
    </div>
    <Dialog open={pendingChange !== null} onOpenChange={open => { if (!open) setPendingChange(null); }}>
      <DialogContent dir={fa ? "rtl" : "ltr"} showCloseButton={false} className="border border-white/15 bg-slate-950 text-white">
        {pendingChange && <>
          <DialogHeader>
            <DialogTitle>
              {pendingChange.enabled ? (fa ? "مجوزها اعطا شوند؟" : "Grant these permissions?") : (fa ? "مجوزها لغو شوند؟" : "Revoke these permissions?")}
            </DialogTitle>
            <DialogDescription className="text-gray-300">
              <bdi dir="ltr" className="mt-1 block break-all text-xs text-gray-400">{pendingChange.userId}</bdi>
            </DialogDescription>
          </DialogHeader>
          <ul className="max-h-52 list-disc space-y-1 overflow-auto ps-5 text-sm text-gray-200">
            {pendingChange.options.map(option => <li key={option.id}>{fa ? option.fa : option.en}</li>)}
          </ul>
          <DialogFooter className="border-white/15 bg-white/5">
            <DialogClose className="rounded-lg border border-white/20 px-4 py-2">{fa ? "انصراف" : "Cancel"}</DialogClose>
            <button type="button" onClick={() => void confirmChange()} className={`rounded-lg px-4 py-2 ${pendingChange.enabled ? "bg-cyan-700" : "bg-red-700"}`}>
              {pendingChange.enabled ? grantLabel : revokeLabel}
            </button>
          </DialogFooter>
        </>}
      </DialogContent>
    </Dialog>
  </main>;
}
