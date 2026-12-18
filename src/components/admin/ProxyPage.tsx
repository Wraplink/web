"use client";
import AdminProxyNodes from "./AdminProxyNodes";
import { useAdminCapabilities } from "./adminCapabilities";
export default function ProxyPage() {
  const caps = useAdminCapabilities();
  return (
    <main>
      <AdminProxyNodes canManage={caps.includes("proxy_update")} />
    </main>
  );
}
