import type { AdminCapability } from "@/lib/api/admin";
import {
  Activity,
  LayoutDashboard,
  Server,
  ShieldCheck,
  SlidersHorizontal,
  Users,
  ShoppingBag,
  Settings,
  MessagesSquare,
  Network,
  Layers,
  Mail,
  KeyRound,
  Lock,
  Receipt,
  CreditCard,
  Gift,
  Inbox,
  BadgePercent,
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
export const adminGroups = [
  {
    icon: LayoutDashboard,
    en: "Overview",
    fa: "نمای کلی",
    items: [item("", LayoutDashboard, "Admin Home", "خانه مدیریت")],
  },
  {
    icon: Users,
    en: "Users",
    fa: "کاربران",
    items: [
      item("users", Users, "User management", "مدیریت کاربران", "users"),
      item("access", KeyRound, "Permissions", "مجوزها", "access"),
      item(
        "authentication",
        Lock,
        "Authentication",
        "احراز هویت",
        "authentication",
      ),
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
        "payment-reviews",
        Receipt,
        "Payment reviews",
        "بررسی پرداخت‌ها",
        "payment_review",
      ),
    ],
  },
  {
    icon: Layers,
    en: "Plans",
    fa: "پلن‌ها",
    items: [
      item("plans", Layers, "Plan management", "مدیریت پلن‌ها", "plans"),
      item(
        "starter-plans",
        Gift,
        "Starter plans",
        "پلن‌های شروع رایگان",
        "starter_plans",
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
        "network_monitor",
      ),
      item(
        "network/dns-queries",
        Activity,
        "DNS queries",
        "درخواست‌های DNS",
        "network_monitor",
      ),
      item(
        "network/infrastructure",
        Server,
        "Agents",
        "عامل‌ها و زیرساخت",
        "network_monitor",
      ),
      item(
        "domain-policies",
        SlidersHorizontal,
        "Domain policies",
        "سیاست‌های دامنه",
        "domain_policies",
      ),
      item(
        "network/content-protection",
        ShieldCheck,
        "Content protection",
        "محافظت محتوا",
        "domain_policies",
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
        "support",
      ),
      item(
        "contact-messages",
        MessageSquare,
        "Contact messages",
        "پیام‌های تماس",
        "contact_messages",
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
        "email-notifications",
        MailCheck,
        "Email notifications",
        "اعلان‌های ایمیلی",
        "email_notifications",
      ),
      item(
        "payment-methods",
        CreditCard,
        "Payment methods",
        "روش‌های پرداخت",
        "payment_methods",
      ),
      item(
        "discounts",
        BadgePercent,
        "Discounts",
        "تخفیف‌ها",
        "discount_admin",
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
  const path = pathname
    .replace(/^\/(?:en\/|fa\/)?admin(?:\/|$)/, "")
    .replace(/\/+$/, "");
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
        entry.permissions.every((permission) => caps.includes(permission)),
      ),
    }))
    .filter((group) => group.items.length);
  const active = groups.find((group) =>
    group.items.some((entry) => entry === current),
  );
  return { groups, active, current };
}
