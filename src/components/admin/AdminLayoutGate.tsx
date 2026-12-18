"use client";

import { useEffect, useState, type ReactNode } from "react";
import { usePathname } from "next/navigation";
import { effectiveGrants } from "./adminNavigation";
import AdminShell from "./AdminShell";
import { useLocale } from "next-intl";
import { adminCapabilities, type AdminCapability } from "@/lib/api/admin";
import { AdminCapabilitiesContext } from "./adminCapabilities";

export default function AdminLayoutGate({ children }: { children: ReactNode }) {
  const fa = useLocale() === "fa";
  const pathname = usePathname();
  const [permissions, setPermissions] = useState<AdminCapability[] | null>(
    null,
  );
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let active = true;
    const refresh = () =>
      adminCapabilities().then(
        (result) => {
          if (active) {
            setFailed(false);
            setPermissions(Array.from(effectiveGrants(result)));
          }
        },
        () => {
          if (active) setFailed(true);
        },
      );
    void refresh();
    window.addEventListener("focus", refresh);
    return () => {
      active = false;
      window.removeEventListener("focus", refresh);
    };
  }, [pathname]);

  if (failed)
    return (
      <p className="p-10" role="alert">
        {fa
          ? "سرویس مدیریت در دسترس نیست."
          : "The administration service is unavailable."}
      </p>
    );
  if (!permissions)
    return (
      <p className="p-10" role="status">
        {fa ? "در حال بررسی دسترسی مدیریت…" : "Checking administrator access…"}
      </p>
    );
  if (!permissions.length)
    return (
      <main className="p-10">
        <h1 className="text-2xl font-bold">
          {fa
            ? "حساب شما مجوز مدیریت ندارد"
            : "Your account has no administrator permissions"}
        </h1>
      </main>
    );

  return (
    <AdminCapabilitiesContext.Provider value={permissions}>
      <AdminShell key={permissions.join(",")} pathname={pathname} fa={fa}>
        {children}
      </AdminShell>
    </AdminCapabilitiesContext.Provider>
  );
}
