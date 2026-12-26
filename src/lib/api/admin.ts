import { apiClient } from "@/lib/api/client";

export type AdminUser = {
  id: string;
  email: string;
  name: string;
  status: string;
  emailVerified: boolean;
  emailReleased?: boolean;
  createdAt: string;
};
export type AdminOrder = {
  id: string;
  userId: string;
  email: string;
  status: string;
  amountMinor: number;
  currency: string;
  receiptStatus: string;
  createdAt: string;
};
export type AdminSectionPermission =
  | "receipts_view"
  | "receipts_decide"
  | "wallet_decide"
  | "discounts_view"
  | "discounts_create"
  | "discounts_disable"
  | "discounts_email"
  | "domains_view"
  | "domains_save"
  | "domains_delete"
  | "dashboard_view"
  | "plans_view"
  | "plans_save"
  | "plans_retire"
  | "starter_view"
  | "starter_create"
  | "starter_update"
  | "tickets_view"
  | "tickets_reply"
  | "tickets_status"
  | "contacts_view"
  | "contacts_update"
  | "auth_view"
  | "auth_update"
  | "sessions_disconnect"
  | "dns_clear"
  | "nodes_delete"
  | "ip_release"
  | "lifecycle_manage"
  | "usage_reconcile"
  | "proxy_update"
  | "proxy_revoke"
  | "sessions_view"
  | "dns_view"
  | "proxy_view"
  | "protection_view"
  | "protection_manage"
  | "blocked_manage"
  | "currencies_view"
  | "currencies_manage"
  | "rates_manage"
  | "tax_manage"
  | "fees_manage"
  | "financial_reports_view"
  | "methods_view"
  | "methods_update"
  | "cards_create"
  | "cards_update"
  | "email_view"
  | "email_settings"
  | "email_test"
  | "email_publish"
  | "email_message"
  | "users"
  | "orders"
  | "payment_methods"
  | "plans"
  | "starter_plans"
  | "support"
  | "contact_messages"
  | "network_monitor"
  | "network_manage"
  | "domain_policies"
  | "authentication"
  | "email_notifications"
  | "mail_center"
  | "mail_manage"
  | "mail_delete";
export type GrantableAdminPermission =
  AdminSectionPermission | "payment_review" | "discount_admin";
export type AdminCapability = GrantableAdminPermission | "access";
export type AdminPermission = {
  name: string;
  userId: string;
  email: string;
  paymentReview: boolean;
  discountAdmin: boolean;
  sections: AdminSectionPermission[];
};

export async function adminCapabilities(): Promise<AdminCapability[]> {
  const { data } = await apiClient.get<{ permissions: AdminCapability[] }>(
    "/api/v1/admin/access/me",
  );
  return data.permissions;
}

export async function adminUsers(search = ""): Promise<AdminUser[]> {
  const { data } = await apiClient.get<{ users: AdminUser[] }>(
    "/api/v1/admin/access/users",
    { params: { search, limit: 100 } },
  );
  return data.users;
}
export async function adminOrders(queue = ""): Promise<AdminOrder[]> {
  const { data } = await apiClient.get<{ orders: AdminOrder[] }>(
    "/api/v1/admin/access/orders",
    { params: { queue, limit: 100 } },
  );
  return data.orders;
}
export async function administratorDirectory(
  scope: "admins" | "eligible",
  search: string,
  page: number,
  signal: AbortSignal,
) {
  const { data } = await apiClient.get<{ users: AdminPermission[]; hasMore: boolean }>(
    "/api/v1/admin/access/permissions",
    { params: { scope, search, page, limit: 10 }, signal },
  );
  if (typeof data.hasMore !== "boolean") throw Error("Directory unavailable");
  return data;
}

export async function adminPermissions(
  userId?: string,
): Promise<AdminPermission[]> {
  const { data } = await apiClient.get<{ users: AdminPermission[] }>(
    "/api/v1/admin/access/permissions",
    { params: { userId } },
  );
  return data.users;
}
export async function updateAdminPermission(
  userId: string,
  permission: GrantableAdminPermission,
  enabled: boolean,
): Promise<void> {
  await apiClient.put(
    `/api/v1/admin/access/users/${encodeURIComponent(userId)}/permissions/${permission}`,
    { enabled },
  );
}

export async function updateAdminUserStatus(
  userId: string,
  action: "suspend" | "restore" | "delete" | "release_email",
): Promise<void> {
  await apiClient.patch(
    `/api/v1/admin/access/users/${encodeURIComponent(userId)}/status`,
    { action },
  );
}

export async function saveAdminPermissions(
  userId: string,
  expected: GrantableAdminPermission[],
  assigned: GrantableAdminPermission[],
) {
  await apiClient.put(
    "/api/v1/admin/access/users/" + encodeURIComponent(userId) + "/permissions",
    { expected, assigned },
  );
}
