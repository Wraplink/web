import type {
  GrantableAdminPermission as Grant,
  AdminPermission,
} from "@/lib/api/admin";

export const resources = {
  "": ["dashboard_view"],
  users: ["users"],
  authentication: ["auth_view", "auth_update", "authentication"],
  orders: ["orders"],
  "crypto-transactions": [], // Uses receipts_view and receipts_decide.
  "crypto-payments": [], // Uses methods_view and methods_update.
  "payment-reviews": [
    "receipts_view",
    "receipts_decide",
    "wallet_decide",
    "payment_review",
  ],
  plans: ["plans_view", "plans_save", "plans_retire", "plans"],
  "starter-plans": [
    "starter_view",
    "starter_create",
    "starter_update",
    "starter_plans",
  ],
  network: ["network_monitor", "network_manage", "usage_reconcile"],
  "network/online-users": ["sessions_view", "sessions_disconnect"],
  "network/dns-queries": ["dns_view", "dns_clear"],
  "network/infrastructure": ["nodes_delete"],
  // Public IP inventory shares network_monitor, assigned in the Network overview.
  "network/public-ip-inventory": [],
  "network/ip-reservations": ["ip_release"],
  "network/proxy": ["proxy_view", "proxy_update", "proxy_revoke"],
  "network/blocked": ["blocked_manage"],
  "domain-policies": [
    "domains_view",
    "domains_save",
    "domains_delete",
    "domain_policies",
  ],
  "network/content-protection": ["protection_view", "protection_manage"],
  support: ["tickets_view", "tickets_reply", "tickets_status", "support"],
  "contact-messages": ["contacts_view", "contacts_update", "contact_messages"],
  mail: ["mail_center", "mail_delete"],
  "mail?manage=1": ["mail_manage"],
  "network/connection-lifecycle": ["lifecycle_manage"],
  // Gaming DNS strategy uses the existing domains_view and domains_save grants.
  "gaming-dns-strategy": [],
  "edge-selection": [],
  "edge-failover": [],
  "cname-affinity": [],
  "email-notifications": [
    "email_view",
    "email_settings",
    "email_test",
    "email_message",
    "email_publish",
    "email_notifications",
  ],
  currencies: ["currencies_view", "currencies_manage", "rates_manage"],
  tax: ["tax_manage"],
  "transaction-fees": ["fees_manage"],
  "financial-reports": ["financial_reports_view"],
  "payment-methods": [
    "methods_view",
    "methods_update",
    "cards_create",
    "cards_update",
    "payment_methods",
  ],
  // Factory reset is access-administrator only; never grant it separately.
  "factory-reset": [],
  discounts: [
    "discounts_view",
    "discounts_create",
    "discounts_disable",
    "discounts_email",
    "discount_admin",
  ],
} satisfies Record<string, Grant[]>;
export const all: Grant[] = Object.values(resources).flat();
export function assigned(user: AdminPermission): Grant[] {
  const ids: Grant[] = [...user.sections];
  if (user.paymentReview) ids.push("payment_review");
  if (user.discountAdmin) ids.push("discount_admin");
  return ids;
}
export function toggle(selected: Grant[], ids: Grant[]) {
  return ids.every((id) => selected.includes(id))
    ? selected.filter((id) => !ids.includes(id))
    : Array.from(new Set([...selected, ...ids]));
}
const manage = ["Manage all actions", "مدیریت همه عملیات"] as const;
export const descriptions: Record<Grant, readonly [string, string]> = {
  dashboard_view: [
    "Open dashboard · reports require their own permissions",
    "نمایش پیشخوان · گزارش‌ها نیاز به مجوز جداگانه دارند",
  ],
  users: [
    "View users · account changes reserved for access admins",
    "مشاهده کاربران · تغییر حساب فقط برای مدیر دسترسی",
  ],
  orders: ["View orders and payment status", "مشاهده سفارش‌ها و وضعیت پرداخت"],
  receipts_view: [
    "View order and wallet receipts and attachments",
    "مشاهده رسیدها و پیوست‌های سفارش و کیف پول",
  ],
  receipts_decide: [
    "Approve or reject order receipts",
    "تأیید یا رد رسیدهای سفارش",
  ],
  wallet_decide: [
    "Approve or reject wallet deposits",
    "تأیید یا رد واریز کیف پول",
  ],
  discounts_view: ["View discount codes", "مشاهده کدهای تخفیف"],
  discounts_create: [
    "Find customers and create discounts",
    "جستجوی مشتری و ایجاد تخفیف",
  ],
  discounts_disable: ["Disable discounts", "غیرفعال‌سازی تخفیف"],
  discounts_email: ["Email assigned discounts", "ارسال تخفیف اختصاصی"],
  payment_review: [
    "View receipts and approve or reject payments",
    "مشاهده رسید و تأیید یا رد پرداخت",
  ],
  discount_admin: [
    "View, create, disable and email discounts",
    "مشاهده، ایجاد، غیرفعال‌سازی و ارسال تخفیف",
  ],
  auth_view: ["View Google sign-in settings", "مشاهده تنظیمات ورود گوگل"],
  auth_update: ["Update Google sign-in", "ویرایش ورود گوگل"],
  authentication: manage,
  plans_view: ["View plan catalog", "مشاهده فهرست پلن‌ها"],
  plans_save: ["Create or update plans", "ایجاد یا ویرایش پلن"],
  plans_retire: ["Delete or archive plans", "حذف یا بایگانی پلن"],
  plans: manage,
  starter_view: ["View trial policies", "مشاهده سیاست‌های آزمایشی"],
  starter_create: [
    "Create policies · select View plan catalog for the form",
    "ایجاد سیاست · برای فرم مشاهده فهرست پلن‌ها را انتخاب کنید",
  ],
  starter_update: [
    "Enable or disable policies",
    "فعال یا غیرفعال‌سازی سیاست‌ها",
  ],
  starter_plans: manage,
  network_monitor: [
    "View infrastructure, public IP inventory, user IP reservations, sessions, DNS and proxy",
    "مشاهده زیرساخت، فهرست آی‌پی عمومی، رزروهای آی‌پی کاربران، نشست‌ها، دی‌ان‌اس و پروکسی",
  ],
  network_manage: [
    "Manage infrastructure, sessions, DNS and proxy",
    "مدیریت زیرساخت، نشست‌ها، دی‌ان‌اس و پروکسی",
  ],
  usage_reconcile: ["Reconcile usage holds", "تطبیق مصرف رزروشده"],
  sessions_view: ["View online sessions", "مشاهده نشست‌ها"],
  sessions_disconnect: ["Disconnect sessions", "قطع نشست‌ها"],
  dns_view: ["View query history", "مشاهده تاریخچه درخواست‌ها"],
  dns_clear: ["Delete query history", "حذف تاریخچه درخواست‌ها"],
  nodes_delete: ["Remove nodes", "حذف گره‌ها"],
  ip_release: ["Release IP reservations", "آزادسازی آی‌پی"],
  lifecycle_manage: ["Manage connection lifecycle", "مدیریت چرخه اتصال"],
  proxy_view: [
    "View nodes and IP authorizations",
    "مشاهده گره‌ها و مجوزهای آی‌پی",
  ],
  proxy_update: ["Update proxy configuration", "ویرایش تنظیمات پروکسی"],
  proxy_revoke: ["Revoke IP authorizations", "لغو مجوز آی‌پی"],
  blocked_manage: [
    "View and update blocked networks",
    "مشاهده و ویرایش شبکه‌های مسدود",
  ],
  domains_view: [
    "View DNS policies, Gaming DNS strategy and route inventory",
    "مشاهده سیاست‌های دامنه، راهبرد DNS گیمینگ و مسیرها",
  ],
  domains_save: [
    "Create or update domain policies and Gaming DNS strategy",
    "ایجاد یا ویرایش سیاست‌های دامنه و راهبرد DNS گیمینگ",
  ],
  domains_delete: ["Delete domain policies", "حذف سیاست‌های دامنه"],
  domain_policies: [
    "Manage domains, blocked networks and content protection",
    "مدیریت دامنه‌ها، شبکه‌های مسدود و محافظت محتوا",
  ],
  protection_view: ["View protection status", "مشاهده وضعیت محافظت"],
  protection_manage: [
    "Change sources, sync and roll back",
    "تغییر منابع، همگام‌سازی و بازگردانی",
  ],
  tickets_view: ["View conversations", "مشاهده گفتگوها"],
  tickets_reply: ["Reply to tickets", "پاسخ به تیکت‌ها"],
  tickets_status: ["Change ticket status", "تغییر وضعیت تیکت"],
  support: manage,
  contacts_view: ["View contact messages", "مشاهده پیام‌ها"],
  contacts_update: ["Change message status", "تغییر وضعیت پیام"],
  contact_messages: manage,
  mail_center: ["Open assigned mailboxes", "ورود به صندوق‌های واگذارشده"],
  mail_manage: [
    "Manage domains and accounts · requires Inbox",
    "مدیریت دامنه و حساب · نیازمند صندوق ورودی",
  ],
  mail_delete: [
    "Purge trash and retire managed accounts · requires Inbox",
    "پاک‌سازی زباله‌دان و حذف حساب مدیریت‌شده · نیازمند صندوق ورودی",
  ],
  email_view: [
    "View delivery history, settings and audit",
    "مشاهده تاریخچه ارسال، تنظیمات و رویدادها",
  ],
  email_settings: ["Update settings and events", "ویرایش تنظیمات و رویدادها"],
  email_test: ["Send test email", "ارسال ایمیل آزمایشی"],
  email_message: ["Send admin messages", "ارسال پیام مدیریت"],
  email_publish: [
    "Create, confirm or cancel announcements",
    "ایجاد، تأیید یا لغو اطلاعیه",
  ],
  email_notifications: manage,
  currencies_view: ["View currencies", "مشاهده ارزها"],
  currencies_manage: ["Manage currencies", "مدیریت ارزها"],
  rates_manage: ["Manage exchange rates", "مدیریت نرخ ارز"],
  tax_manage: ["Manage tax", "مدیریت مالیات"],
  fees_manage: ["Manage transaction fees", "مدیریت کارمزد تراکنش‌ها"],
  financial_reports_view: ["View financial reports", "مشاهده گزارش‌های مالی"],
  methods_view: ["View payment methods and cards", "مشاهده روش‌ها و کارت‌ها"],
  methods_update: ["Update payment availability", "ویرایش وضعیت پرداخت"],
  cards_create: ["Create destination cards", "افزودن کارت مقصد"],
  cards_update: ["Enable or disable cards", "فعال یا غیرفعال‌سازی کارت"],
  payment_methods: manage,
};
