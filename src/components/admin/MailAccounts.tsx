"use client";
import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import {
  Dialog,
  DialogContent,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog";
import { apiClient } from "@/lib/api/client";
import { useAdminCapabilities } from "./adminCapabilities";
import type { Account } from "./MailCenter";
const url = "/api/v1/admin/mail/manage";
const blank: Account = {
  id: "",
  address: "",
  name: "",
  quota: 1073741824,
  enabled: true,
  canSend: false,
  signature: "",
  grants: [],
  aliases: [],
};
export default function MailAccounts({ fa }: { fa: boolean }) {
  const t = (en: string, ir: string) => (fa ? ir : en),
    permissions = useAdminCapabilities();
  const [items, set] = useState<Account[]>(),
    [edit, open] = useState<Account>(),
    [confirm, verify] = useState(""),
    [error, fail] = useState(false),
    [version, reload] = useState(0),
    [busy, wait] = useState(false);
  const [usage, stats] = useState<
    Record<string, { bytes: number; unread: number }>
  >({});
  const [domains, update] = useState<{
    configured: string[];
    active: Record<string, boolean>;
  }>();
  const base = "/api/v1/admin/mail/";
  useEffect(() => {
    let active = true;
    apiClient
      .get(base + "domains")
      .then(({ data }) => {
        if (active) update(data);
      })
      .catch(() => {
        if (active) fail(true);
      });
    apiClient
      .get(base + "usage")
      .then(({ data }) => {
        if (active) stats(data);
      })
      .catch(() => {
        if (active) fail(true);
      });
    apiClient
      .get<Account[]>(url)
      .then((r) => {
        if (active) {
          set(r.data);
          fail(false);
        }
      })
      .catch(() => {
        if (active) fail(true);
      });
    return () => {
      active = false;
    };
  }, [version]);
  async function save(remove = false) {
    wait(true);
    try {
      if (remove) await apiClient.delete(url, { data: { ...edit, confirm } });
      else await apiClient.post(url, edit);
      open(undefined);
      reload((v) => v + 1);
    } catch {
      fail(true);
    } finally {
      wait(false);
    }
  }
  const warning = (
    <p role="alert">
      {t(
        "Check permissions, addresses and administrator IDs.",
        "مجوزها، نشانی‌ها و شناسه‌های مدیران را بررسی کنید.",
      )}
    </p>
  );
  return (
    <>
      <Button
        onClick={() => {
          verify("");
          open(blank);
        }}
      >
        {t("Add account", "افزودن حساب")}
      </Button>
      <div className="flex flex-wrap gap-2">
        {domains?.configured.map((name) => (
          <Button
            key={name}
            variant="outline"
            onClick={async () => {
              if (
                !window.confirm(
                  t(
                    "Change mail delivery for this domain?",
                    "وضعیت دریافت این دامنه تغییر کند؟",
                  ) +
                    " " +
                    name,
                )
              )
                return;
              try {
                const r = await apiClient.post(base + "domains", {
                  name,
                  enabled: !domains.active[name],
                });
                update(r.data);
              } catch {
                fail(true);
              }
            }}
          >
            {name} ·{" "}
            {domains.active[name]
              ? t("Enabled", "فعال")
              : t("Enable domain", "فعال‌سازی دامنه")}
          </Button>
        ))}
      </div>
      {error && !edit && (
        <>
          {warning}
          <Button onClick={() => reload((v) => v + 1)}>
            {t("Retry", "تلاش دوباره")}
          </Button>
        </>
      )}
      {!items && !error && <p>{t("Loading…", "در حال بارگذاری…")}</p>}
      {items?.map((a) => (
        <Card key={a.id}>
          <CardContent className="flex flex-wrap items-center gap-3">
            <div className="min-w-0 grow break-words">
              <b>
                {a.name} · <bdi>{a.address}</bdi>
              </b>
              <p>
                {a.enabled ? t("Active", "فعال") : t("Disabled", "غیرفعال")} ·{" "}
                {usage[a.id] ? (
                  <>
                    {" "}
                    {usage[a.id].unread} {t("unread", "خوانده نشده")} ·{" "}
                    {(usage[a.id].bytes / 1048576).toFixed(2)} /{" "}
                  </>
                ) : (
                  t("Usage unavailable · ", "مصرف نامشخص · ")
                )}
                {Math.round(a.quota / 1048576)} MiB · {t("Admins", "مدیران")}{" "}
                {a.grants.length}
              </p>
              <p>{a.aliases.join(", ")}</p>
              {a.forward}
            </div>
            <Button
              variant="outline"
              onClick={() => {
                verify("");
                open(a);
              }}
            >
              {t("Edit", "ویرایش")}
            </Button>
          </CardContent>
        </Card>
      ))}
      <Dialog
        open={!!edit}
        onOpenChange={(v) => {
          if (!v) open(undefined);
        }}
      >
        <DialogContent
          dir={fa ? "rtl" : "ltr"}
          className="wraplink-user-dialog max-h-[85vh] overflow-y-auto"
        >
          <DialogTitle>{t("Mail account", "حساب ایمیل")}</DialogTitle>
          <DialogDescription>
            {t(
              "Grant access only to authorized administrator IDs.",
              "فقط به شناسه‌های مدیران مجاز دسترسی بدهید.",
            )}
          </DialogDescription>
          {edit && (
            <>
              {(["address", "name", "forward"] as const).map((k, i) => (
                <label key={k}>
                  {
                    (fa
                      ? ["نشانی", "نام نمایشی", "بازارسال به"]
                      : ["Address", "Display name", "Forward to"])[i]
                  }
                  <Input
                    disabled={k === "address" && !!edit.id}
                    value={edit[k] || ""}
                    onChange={(e) => open({ ...edit, [k]: e.target.value })}
                  />
                </label>
              ))}
              <label>
                {t("Quota", "سهمیه")} (MiB)
                <Input
                  type="number"
                  min={1}
                  value={edit.quota / 1048576}
                  onChange={(e) =>
                    open({ ...edit, quota: Number(e.target.value) * 1048576 })
                  }
                />
              </label>
              <label>
                {t("Aliases (comma separated)", "نام‌های مستعار با ویرگول")}
                <Input
                  value={edit.aliases.join(",")}
                  onChange={(e) =>
                    open({
                      ...edit,
                      aliases: e.target.value
                        ? e.target.value.split(",").map((x) => x.trim())
                        : [],
                    })
                  }
                />
              </label>
              <label>
                {t("Signature", "امضا")}
                <Textarea
                  value={edit.signature}
                  onChange={(e) => open({ ...edit, signature: e.target.value })}
                />
              </label>
              <label>
                <input
                  type="checkbox"
                  checked={edit.enabled}
                  onChange={(e) => open({ ...edit, enabled: e.target.checked })}
                />{" "}
                {t("Enabled", "فعال")}
              </label>
              {edit.grants.map((g, i) => (
                <div className="flex items-center gap-2" key={i}>
                  <Input
                    aria-label="UUID"
                    dir="ltr"
                    value={g.user}
                    onChange={(e) =>
                      open({
                        ...edit,
                        grants: edit.grants.map((x, j) =>
                          i === j ? { ...x, user: e.target.value } : x,
                        ),
                      })
                    }
                  />
                  <label>
                    <input
                      type="checkbox"
                      checked={g.send}
                      onChange={(e) =>
                        open({
                          ...edit,
                          grants: edit.grants.map((x, j) =>
                            i === j ? { ...x, send: e.target.checked } : x,
                          ),
                        })
                      }
                    />
                    {t("Send", "ارسال")}
                  </label>
                  <Button
                    variant="outline"
                    onClick={() =>
                      open({
                        ...edit,
                        grants: edit.grants.filter((_, j) => j !== i),
                      })
                    }
                  >
                    ×
                  </Button>
                </div>
              ))}
              <Button
                variant="outline"
                onClick={() =>
                  open({
                    ...edit,
                    grants: [...edit.grants, { user: "", send: false }],
                  })
                }
              >
                {t("Add administrator", "افزودن مدیر")}
              </Button>
              {error && warning}
              <Button disabled={busy} onClick={() => void save()}>
                {t("Save", "ذخیره")}
              </Button>
              {edit.id && (
                <label>
                  <input
                    type="checkbox"
                    checked={!!edit.rotate}
                    onChange={(e) =>
                      open({ ...edit, rotate: e.target.checked })
                    }
                  />{" "}
                  {t(
                    "Rotate mailbox credentials on save",
                    "تغییر رمز صندوق هنگام ذخیره",
                  )}
                </label>
              )}
              {edit.id && permissions.includes("mail_delete") && (
                <details>
                  <summary>{t("Retire account", "حذف حساب")}</summary>
                  <label>
                    {t(
                      "Type address to confirm. Stored mail is retained.",
                      "نشانی را وارد کنید. پیام‌ها حفظ می‌شوند.",
                    )}
                    <Input
                      value={confirm}
                      onChange={(e) => verify(e.target.value)}
                    />
                  </label>
                  <Button
                    variant="destructive"
                    disabled={busy || confirm !== edit.address}
                    onClick={() => void save(true)}
                  >
                    {t("Confirm", "تأیید")}
                  </Button>
                </details>
              )}
            </>
          )}
        </DialogContent>
      </Dialog>
    </>
  );
}
