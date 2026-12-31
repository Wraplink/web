import type { AdminCapability } from "@/lib/api/admin";
import {
  Activity,
  Timer,
  LayoutDashboard,
  Server,
  ShieldCheck,
  SlidersHorizontal,
  Users,
  ShoppingBag,
  Settings,
  MessagesSquare,
  Network,
  Globe,
  Layers,
  Mail,
  KeyRound,
  Lock,
  Receipt,
  CreditCard,
  Gift,
  Inbox,
  BadgePercent,
  RotateCcw,
  MailCheck,
  MessageSquare,
  Ticket,
  type LucideIcon,
} from "lucide-react";

function item(
  path: string,
  icon: LucideIcon,
  en: string,
  fa: string,
  ...permissions: AdminCapability[]
) {
  return {
    path,
    icon,
    en,
    fa,
    permissions,
    href: path ? "/admin/" + path : "/admin",
  };
}
export type AdminItem = ReturnType<typeof item>;
export const inherited: Partial<Record<AdminCapability, AdminCapability[]>> = {
  payment_review: ["receipts_view", "receipts_decide", "wallet_decide"],
  discount_admin: [
    "discounts_view",
    "discounts_create",
    "discounts_disable",
    "discounts_email",
  ],
  receipts_decide: ["receipts_view"],
  wallet_decide: ["receipts_view"],
  discounts_create: ["discounts_view"],
  discounts_disable: ["discounts_view"],
  discounts_email: ["discounts_view"],
  plans: ["plans_view", "plans_save", "plans_retire"],
  starter_plans: ["starter_view", "starter_create", "starter_update"],
  support: ["tickets_view", "tickets_reply", "tickets_status"],
  contact_messages: ["contacts_view", "contacts_update"],
  authentication: ["auth_view", "auth_update"],
  network_manage: [
    "network_monitor",
    "sessions_disconnect",
    "dns_clear",
    "nodes_delete",
    "ip_release",
    "lifecycle_manage",
    "usage_reconcile",
    "proxy_update",
    "proxy_revoke",
  ],
  network_monitor: ["sessions_view", "dns_view", "proxy_view"],
  domains_save: ["domains_view"],
  domains_delete: ["domains_view"],
  domain_policies: [
    "domains_view",
    "domains_save",
    "domains_delete",
    "protection_view",
    "protection_manage",
    "blocked_manage",
  ],
  payment_methods: [
    "methods_view",
    "methods_update",
    "cards_create",
    "cards_update",
  ],
  email_notifications: [
    "email_view",
    "email_settings",
    "email_test",
    "email_publish",
    "email_message",
  ],
  plans_save: ["plans_view"],
  plans_retire: ["plans_view"],
  starter_create: ["starter_view"],
  starter_update: ["starter_view"],
  tickets_reply: ["tickets_view"],
  tickets_status: ["tickets_view"],
  contacts_update: ["contacts_view"],
  auth_update: ["auth_view"],
  sessions_disconnect: ["sessions_view"],
  dns_clear: ["dns_view"],
  nodes_delete: ["network_monitor"],
  ip_release: ["network_monitor"],
  lifecycle_manage: ["network_monitor"],
  usage_reconcile: ["network_monitor"],
  proxy_update: ["proxy_view"],
  proxy_revoke: ["proxy_view"],
  protection_manage: ["protection_view"],
  blocked_manage: [],
  currencies_manage: ["currencies_view"],
  rates_manage: ["currencies_view"],
  methods_update: ["methods_view"],
  cards_create: ["methods_view"],
  cards_update: ["methods_view"],
  email_settings: ["email_view"],
  email_test: ["email_view"],
  email_publish: ["email_view"],
  email_message: ["email_view"],
};
export function effectiveGrants(direct: readonly AdminCapability[]) {
  const result = new Set(direct);
  for (const grant of result)
    for (const child of inherited[grant] ?? []) result.add(child);
  if (result.size) result.add("dashboard_view");
  return result;
}

export const adminGroups = [
  {
    icon: LayoutDashboard,
    en: "Overview",
    fa: "نمای کلی",
    items: [
      item("", LayoutDashboard, "Admin Home", "خانه مدیریت", "dashboard_view"),
    ],
  },
  {
    icon: Users,
    en: "Users",
    fa: "کاربران",
    items: [
      item("users", Users, "User management", "مدیریت کاربران", "users"),
      item("access", KeyRound, "Permissions", "مجوزها", "access"),
      item("authentication", Lock, "Authentication", "احراز هویت", "auth_view"),
    ],
  },
  {
    icon: ShoppingBag,
    en: "Orders",
    fa: "سفارش‌ها",
    items: [
      item(
        "orders",
        ShoppingBag,
        "Order management",
        "مدیریت سفارش‌ها",
        "orders",
      ),
      item(
        "crypto-transactions", Receipt, "Crypto Transactions", "تراکنش‌های رمزارز", "receipts_view",
      ),
      item(
        "payment-reviews",
        Receipt,
        "Payment reviews",
        "بررسی پرداخت‌ها",
        "receipts_view",
      ),
    ],
  },
  {
    icon: Layers,
    en: "Plans",
    fa: "پلن‌ها",
    items: [
      item("plans", Layers, "Plan management", "مدیریت پلن‌ها", "plans_view"),
      item(
        "starter-plans",
        Gift,
        "Starter plans",
        "پلن‌های شروع رایگان",
        "starter_view",
      ),
    ],
  },
  {
    icon: Network,
    en: "Network",
    fa: "شبکه",
    network: true,
    items: [
      item(
        "network",
        LayoutDashboard,
        "Network overview",
        "نمای کلی شبکه",
        "network_monitor",
      ),
      item(
        "network/online-users",
        Users,
        "Online users",
        "کاربران آنلاین",
        "sessions_view",
      ),
      item(
        "network/dns-queries",
        Activity,
        "DNS queries",
        "درخواست‌های DNS",
        "dns_view",
      ),
      item(
        "network/infrastructure",
        Server,
        "Agents",
        "عامل‌ها و زیرساخت",
        "network_monitor",
      ),
      item(
        "network/public-ip-inventory",
        Globe,
        "Public IP inventory",
        "فهرست IP عمومی",
        "network_monitor",
      ),
      item(
        "network/ip-reservations",
        Users,
        "User IP reservations",
        "رزروهای آی‌پی کاربران",
        "network_monitor",
      ),
      item("network/proxy", Server, "Proxy", "پروکسی", "proxy_view"),
      item(
        "network/blocked",
        ShieldCheck,
        "Blocked networks",
        "شبکه‌های مسدود",
        "blocked_manage",
      ),
      item(
        "domain-policies",
        SlidersHorizontal,
        "Domain policies",
        "سیاست‌های دامنه",
        "domains_view",
      ),
      item(
        "network/content-protection",
        ShieldCheck,
        "Content protection",
        "محافظت محتوا",
        "protection_view",
      ),
    ],
  },
  {
    icon: MessagesSquare,
    en: "Tickets",
    fa: "تیکت‌ها",
    items: [
      item(
        "support",
        Ticket,
        "Support tickets",
        "تیکت‌های پشتیبانی",
        "tickets_view",
      ),
      item(
        "contact-messages",
        MessageSquare,
        "Contact messages",
        "پیام‌های تماس",
        "contacts_view",
      ),
    ],
  },
  {
    icon: Mail,
    en: "Mail",
    fa: "ایمیل",
    items: [
      item("mail", Inbox, "Inbox", "صندوق ورودی", "mail_center"),
      item(
        "mail?manage=1",
        Settings,
        "Accounts & domains",
        "حساب‌ها و دامنه‌ها",
        "mail_center",
        "mail_manage",
      ),
    ],
  },
  {
    icon: Settings,
    en: "Config",
    fa: "تنظیمات",
    items: [
      item(
        "network/connection-lifecycle",
        Timer,
        "Connection lifecycle",
        "چرخه عمر اتصال",
        "lifecycle_manage",
      ),
      item(
        "gaming-dns-strategy",
        Network,
        "Gaming DNS strategy",
        "راهبرد DNS گیمینگ",
        "domains_view",
      ),
      item("edge-selection", Layers, "Edge selection strategy", "راهبرد انتخاب نود", "domains_view"),
      item("edge-failover", Activity, "Edge failover", "جایگزینی نود", "domains_view"),
      item("cname-affinity", Layers, "CNAME-Aware Session Affinity", "وابستگی نشست با CNAME", "domains_view"),
      item(
        "email-notifications",
        MailCheck,
        "Email notifications",
        "اعلان‌های ایمیلی",
        "email_view",
      ),
      item(
        "crypto-payments", CreditCard, "Crypto Payments", "پرداخت رمزارزی", "methods_view",
      ),
      item(
        "payment-methods",
        CreditCard,
        "Payment methods",
        "روش‌های پرداخت",
        "methods_view",
      ),
      item("currencies", CreditCard, "Currencies", "ارزها", "currencies_view"),
      item("tax", BadgePercent, "Tax", "مالیات", "tax_manage"),
      item("transaction-fees", Receipt, "Transaction Fees", "کارمزد تراکنش‌ها", "fees_manage"),
      item("financial-reports", LayoutDashboard, "Financial reports", "گزارش مالی", "financial_reports_view"),
      item(
        "discounts",
        BadgePercent,
        "Discounts",
        "تخفیف‌ها",
        "discounts_view",
      ),
      item(
        "factory-reset",
        RotateCcw,
        "Factory reset",
        "بازنشانی کارخانه",
        "access",
      ),
    ],
  },
];

// Prefer a descendant over its index and a query-specific view over its base page.
const routes = adminGroups
  .flatMap((group) =>
    group.items.map((entry) => {
      const [slug, query] = entry.path.split("?");
      return { entry, slug, params: Array.from(new URLSearchParams(query)) };
    }),
  )
  .sort(
    (a, b) =>
      b.slug.length - a.slug.length || b.params.length - a.params.length,
  );

export function adminNavigation(
  pathname: string,
  search: Pick<URLSearchParams, "get">,
  caps: readonly AdminCapability[],
) {
  const effective = effectiveGrants(caps);
  const path = pathname
    .replace(/^\/(?:en\/|fa\/)?admin(?:\/|$)/, "")
    .replace(/\/+$/, "")
    .replace(/^dns\/domains$/, "domain-policies");
  // Match before filtering so restricted children cannot fall back to an allowed ancestor.
  const current = routes.find(
    ({ slug, params }) =>
      (path === slug || (slug !== "" && path.startsWith(slug + "/"))) &&
      params.every(([key, value]) => search.get(key) === value),
  )?.entry;
  const groups = adminGroups
    .map((group) => ({
      ...group,
      hasSubmenus: group.items.length > 1,
      items: group.items.filter((entry) =>
        entry.permissions.every((permission) => effective.has(permission)),
      ),
    }))
    .filter((group) => group.items.length);
  const active = groups.find((group) =>
    group.items.some((entry) => entry === current),
  );
  return { groups, active, current };
}
