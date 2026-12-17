import { useQuery } from "@tanstack/react-query";
import {
  Server,
  Mail,
  MessagesSquare,
  CreditCard,
  Wallet,
  Inbox,
  MailWarning,
  TriangleAlert,
} from "lucide-react";
import { apiClient } from "@/lib/api/client";
import { useAdminCapabilities } from "./adminCapabilities";

export const endpoint = "/api/v1/admin/access/operations";
export const queueInfo = {
  agents: [
    Server,
    "Offline agents",
    "عامل‌های آفلاین",
    "network/infrastructure?status=offline",
    "network_monitor",
    2,
  ],
  delivery: [
    MailWarning,
    "Failed email deliveries",
    "ارسال ایمیل ناموفق",
    "email-notifications?status=failed#deliveries",
    "email_notifications",
    1,
  ],
  receipts: [
    CreditCard,
    "Order receipts to verify",
    "رسیدهای سفارش در انتظار بررسی",
    "payment-reviews",
    "payment_review",
    1,
  ],
  wallet: [
    Wallet,
    "Wallet receipts to verify",
    "رسیدهای کیف پول در انتظار بررسی",
    "payment-reviews#wallet",
    "payment_review",
    1,
  ],
  tickets: [
    MessagesSquare,
    "Open support tickets",
    "تیکت‌های باز",
    "support?status=open",
    "support",
    1,
  ],
  failed: [
    TriangleAlert,
    "Failed payments · 24h",
    "پرداخت ناموفق · ۲۴ ساعت",
    "orders?queue=failed",
    "orders",
    1,
  ],
  contacts: [
    Inbox,
    "Contact messages requiring attention",
    "پیام‌های تماس نیازمند رسیدگی",
    "contact-messages?status=actionable",
    "contact_messages",
    1,
  ],
  mail: [
    Mail,
    "Unread inbox messages",
    "ایمیل‌های خوانده‌نشده",
    "mail?unread=1",
    "mail_center",
    0,
  ],
} as const;
export type Key = keyof typeof queueInfo;
export type Queue = {
  count: number;
  firstReply?: number;
  version: string;
  oldest?: string;
  latest?: string;
};
export type Queues = Partial<Record<Key, Queue | null>> & {
  reads?: Record<string, string>;
};
export const keys = Object.keys(queueInfo) as Key[];
export const refresh = {
  refetchInterval: 120000,
  staleTime: 30000,
  retry: 1,
} as const;
export function useQueues() {
  const caps = useAdminCapabilities();
  const q = useQuery({
    queryKey: ["operations"],
    queryFn: async ({ signal }) =>
      (await apiClient.get<Queues>(endpoint, { signal })).data,
    ...refresh,
  });
  const mail = useQuery({
    queryKey: ["admin-unread"],
    enabled: caps.includes("mail_center"),
    queryFn: async ({ signal }) =>
      (await apiClient.get<Queue>("/api/v1/admin/mail/unread", { signal }))
        .data,
    ...refresh,
  });
  const data: Queues = {
    ...(q.isError ? {} : q.data),
    mail: mail.isError ? null : mail.data,
  };
  const visible = keys.filter((k) => caps.includes(queueInfo[k][4]));
  const pending = visible.filter((k) => (data[k]?.count ?? 0) > 0);
  return {
    data,
    pending,
    updated: q.dataUpdatedAt,
    loading:
      q.isPending ||
      (caps.includes("mail_center") && mail.isPending && !pending.length),
    missing: visible.filter(
      (k) => !data[k] && (k !== "mail" || !mail.isPending),
    ),
    unread: pending.filter((k) => data.reads?.[k] !== data[k]?.version),
    retry: () => {
      void q.refetch();
      if (caps.includes("mail_center")) void mail.refetch();
    },
  };
}
