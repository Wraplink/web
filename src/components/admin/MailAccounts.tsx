"use client";
import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import MailboxEditor from "./MailboxEditor";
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
    [error, fail] = useState(false),
    [version, reload] = useState(0);
  const [saved, success] = useState(false);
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
        }
      })
      .catch(() => {
        if (active) fail(true);
      });
    return () => {
      active = false;
    };
  }, [version]);
  const warning = (
    <p role="alert">
      {t(
        "Could not load or update mailbox settings.",
        "دریافت یا تغییر تنظیمات صندوق ناموفق بود.",
      )}
    </p>
  );
  return (
    <>
      {saved && (
        <p role="status">
          {t("Mailbox changes saved.", "تغییرات صندوق ذخیره شد.")}
        </p>
      )}
      <Button
        disabled={!items || !domains?.configured.some(Boolean)}
        onClick={() => {
          success(false);
          open(blank);
        }}
      >
        {t("Add account", "افزودن حساب")}
      </Button>
      <div className="flex flex-wrap gap-2">
        {domains && !domains.configured.some(Boolean) && (
          <p role="status">
            {t(
              "Configure a mail domain before adding a mailbox.",
              "ابتدا دامنهٔ ایمیل را تنظیم کنید.",
            )}
          </p>
        )}
        {domains?.configured.filter(Boolean).map((name) => (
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
          <Button
            onClick={() => {
              fail(false);
              reload((v) => v + 1);
            }}
          >
            {t("Retry", "تلاش دوباره")}
          </Button>
        </>
      )}
      {!items && !error && <p>{t("Loading…", "در حال بارگذاری…")}</p>}
      {items?.length === 0 && (
        <p>{t("No mailboxes yet.", "هنوز صندوقی ایجاد نشده است.")}</p>
      )}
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
              disabled={!domains}
              variant="outline"
              onClick={() => {
                success(false);
                open(a);
              }}
            >
              {t("Edit", "ویرایش")}
            </Button>
          </CardContent>
        </Card>
      ))}
      {edit && items && domains && (
        <MailboxEditor
          accounts={items}
          domains={domains}
          used={usage[edit.id]?.bytes}
          fa={fa}
          initial={edit}
          canDelete={permissions.includes("mail_delete")}
          onClose={(saved) => {
            open(undefined);
            if (saved) {
              success(true);
              fail(false);
              set(undefined);
              reload((v) => v + 1);
            }
          }}
        />
      )}
    </>
  );
}
