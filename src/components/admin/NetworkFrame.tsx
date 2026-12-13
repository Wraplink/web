"use client";
import { useTranslations } from "next-intl";
import { useState, type ReactNode } from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  Activity,
  LayoutDashboard,
  Server,
  ShieldCheck,
  SlidersHorizontal,
  Users,
} from "lucide-react";
import { Link } from "@/i18n/navigation";
import { useAdminCapabilities } from "./adminCapabilities";

const sections = [
  ["overview", "network", LayoutDashboard],
  ["infra", "network/infrastructure", Server],
  ["policies", "domain-policies", SlidersHorizontal],
  ["sessions", "network/online-users", Users],
  ["monitor", "network/dns-queries", Activity],
  ["protect", "network/content-protection", ShieldCheck],
] as const;

export default function NetworkFrame({
  children,
  path,
}: {
  children: ReactNode;
  path: string;
}) {
  const t = useTranslations("Network");
  const permissions = useAdminCapabilities();
  const [client] = useState(
    () =>
      new QueryClient({
        defaultOptions: {
          queries: { retry: false, refetchInterval: 15000, gcTime: 0 },
        },
      }),
  );
  return (
    <QueryClientProvider client={client}>
      <div className="network-center wraplink-connection mx-auto max-w-7xl min-w-0 bg-background p-3 text-foreground sm:p-5">
        <nav
          aria-label={t("title")}
          className="mb-5 flex flex-wrap gap-1 border-b border-border"
        >
          {sections.map(([key, slug, Icon]) => {
            const href = "/admin/" + slug;
            if (
              !permissions.includes(
                key === "policies" || key === "protect"
                  ? "domain_policies"
                  : "network_monitor",
              )
            )
              return null;
            return (
              <Link
                key={key}
                href={href}
                aria-current={
                  path.replace(/\/$/, "").endsWith(href) ? "page" : undefined
                }
                className="inline-flex items-center gap-2 border-b-2 border-transparent px-3 py-3 text-sm font-medium text-muted-foreground hover:bg-muted aria-[current=page]:border-[var(--connection-cyan)] aria-[current=page]:text-[var(--connection-cyan)]"
              >
                <Icon size={16} aria-hidden />
                {t(key)}
              </Link>
            );
          })}
        </nav>
        {children}
      </div>
    </QueryClientProvider>
  );
}
