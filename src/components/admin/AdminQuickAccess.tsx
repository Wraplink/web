"use client";
import { useEffect, useRef } from "react";
import { Link } from "@/i18n/navigation";
import type { AdminItem } from "./adminNavigation";

export default function AdminQuickAccess({
  items,
  current,
  label,
  fa,
}: {
  items: AdminItem[];
  current: AdminItem;
  label: string;
  fa: boolean;
}) {
  const nav = useRef<HTMLElement>(null);
  useEffect(() => {
    const bar = nav.current;
    const link = bar?.querySelector('[aria-current="page"]');
    if (!bar || !link) return;
    const bounds = bar.getBoundingClientRect(),
      rect = link.getBoundingClientRect();
    if (rect.left < bounds.left || rect.right > bounds.right)
      bar.scrollLeft +=
        (rect.left + rect.right - bounds.left - bounds.right) / 2;
  }, [current, fa]);
  return (
    <nav
      ref={nav}
      aria-label={label}
      className="wraplink-connection flex gap-1 overflow-x-auto border-b border-border"
    >
      {items.map(({ path, href, icon: Icon, en, fa: ir }) => (
        <Link
          key={path}
          href={href}
          aria-current={path === current.path ? "page" : undefined}
          className="inline-flex shrink-0 items-center gap-2 whitespace-nowrap border-b-2 border-transparent px-3 py-3 text-sm font-medium text-muted-foreground hover:bg-muted aria-[current=page]:border-[var(--connection-cyan)] aria-[current=page]:text-[var(--connection-cyan)]"
        >
          <Icon size={16} aria-hidden />
          {fa ? ir : en}
        </Link>
      ))}
    </nav>
  );
}
