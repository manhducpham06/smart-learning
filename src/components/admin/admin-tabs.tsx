"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { cn } from "@/lib/utils";

const TABS = [
  { href: "/admin", label: "Tổng quan" },
  { href: "/admin/members", label: "Học viên" },
  { href: "/admin/curriculum", label: "Chương trình" },
  { href: "/admin/access", label: "Yêu cầu mở khóa" },
  { href: "/admin/documents", label: "Tài liệu chung" },
  { href: "/admin/announcements", label: "Thông báo & đếm ngược" },
  { href: "/admin/contact", label: "Liên hệ hỗ trợ" },
];

export function AdminTabs({ pending = 0 }: { pending?: number }) {
  const path = usePathname();
  return (
    <nav aria-label="Quản trị" className="mb-6 flex gap-1 overflow-x-auto border-b">
      {TABS.map((t) => {
        const active = t.href === "/admin" ? path === "/admin" : path.startsWith(t.href) || (t.href === "/admin/curriculum" && path.startsWith("/admin/lessons"));
        return (
          <Link key={t.href} href={t.href} aria-current={active ? "page" : undefined}
            className={cn("-mb-px shrink-0 border-b-2 px-4 py-2.5 text-sm font-medium", active ? "border-primary text-primary" : "border-transparent text-muted-foreground hover:text-foreground")}>
            {t.label}
            {t.href === "/admin/access" && pending > 0 && <span className="ml-1.5 rounded-full bg-primary px-1.5 py-0.5 text-[11px] text-primary-foreground">{pending}</span>}
          </Link>
        );
      })}
    </nav>
  );
}
