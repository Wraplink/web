"use client";

import NetworkFrame from "./NetworkFrame";
import {useEffect, useState, type ReactNode} from "react";
import {usePathname} from "next/navigation";
import AdminShell from "./AdminShell";
import {useLocale} from "next-intl";
import {adminCapabilities, type AdminCapability} from "@/lib/api/admin";
import {AdminCapabilitiesContext, adminSections} from "./adminCapabilities";

export default function AdminLayoutGate({children}: {children: ReactNode}) {
  const fa = useLocale() === "fa";
  const pathname = usePathname();
  const [permissions, setPermissions] = useState<AdminCapability[] | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let active = true;
    adminCapabilities().then(
      result => { if (active) setPermissions(result); },
      () => { if (active) setFailed(true); },
    );
    return () => { active = false; };
  }, []);

  if (failed) return <p className="p-10" role="alert">{fa ? "سرویس مدیریت در دسترس نیست." : "The administration service is unavailable."}</p>;
  if (!permissions) return <p className="p-10" role="status">{fa ? "در حال بررسی دسترسی مدیریت…" : "Checking administrator access…"}</p>;
  if (!permissions.length) return <main className="p-10"><h1 className="text-2xl font-bold">{fa ? "حساب شما مجوز مدیریت ندارد" : "Your account has no administrator permissions"}</h1></main>;

  const section = pathname.match(/^\/(?:en\/|fa\/)?admin\/([^/]+)/)?.[1];
  const required = section === "dns" || /\/admin\/network\/content-protection\/?$/.test(pathname) ? "domain_policies" : adminSections.find(tab => tab.path === section)?.permission;
  const allowed = !section || (required && permissions.includes(required));
  return <AdminCapabilitiesContext.Provider value={permissions}>
    <AdminShell pathname={pathname} fa={fa}>
    {allowed ? (section === "network" || section === "domain-policies" ? <NetworkFrame path={pathname}>{children}</NetworkFrame> : children) : <p className="p-10" role="alert">{fa ? "شما به این بخش دسترسی ندارید." : "You do not have permission to access this section."}</p>}
    </AdminShell>
  </AdminCapabilitiesContext.Provider>;
}
