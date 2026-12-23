"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { Bell, LogOut, Menu, MoreHorizontal, Settings, X } from "lucide-react";
import { Brand } from "@/components/brand";
import { cn } from "@/lib/utils";
import { NAV_ITEMS } from "./nav-config";
import type { Role } from "@/lib/auth";

type Props = {
  fullName: string;
  role: Role;
  approved: boolean;
  unread: number;
  logout: () => Promise<void>;
  children: React.ReactNode;
};

const SECTION_LABEL = { main: "Học tập", tools: "Công cụ", admin: "Quản lý" } as const;

export function AppShell({ fullName, role, approved, unread, logout, children }: Props) {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  useEffect(() => setOpen(false), [pathname]);

  const items = NAV_ITEMS.filter((i) => !i.adminOnly || role === "admin");
  const initials = fullName.split(" ").filter(Boolean).slice(-2).map((w) => w[0]).join("").toUpperCase() || "U";
  const status = role === "admin" ? "Quản trị viên" : approved ? "Học viên · Đã duyệt" : "Học viên · Chờ duyệt";

  const nav = (
    <nav aria-label="Điều hướng chính" className="flex flex-col gap-5 px-3">
      {(["main", "tools", "admin"] as const).map((sec) => {
        const list = items.filter((i) => i.section === sec);
        if (!list.length) return null;
        return (
          <div key={sec}>
            <p className="mb-1.5 px-3 text-[11px] font-semibold uppercase tracking-wider text-sidebar-foreground/50">{SECTION_LABEL[sec]}</p>
            <div className="flex flex-col gap-0.5">
              {list.map(({ href, label, icon: Icon }) => {
                const active = pathname === href || (href !== "/dashboard" && pathname.startsWith(href));
                return (
                  <Link
                    key={href} href={href} aria-current={active ? "page" : undefined}
                    className={cn(
                      "flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium transition-colors",
                      active ? "bg-white/15 text-white shadow-sm" : "text-sidebar-foreground/75 hover:bg-white/10 hover:text-white"
                    )}
                  >
                    <Icon className={cn("h-4 w-4", active && "text-gold")} aria-hidden />
                    <span className="flex-1">{label}</span>
                    {href === "/announcements" && unread > 0 && (
                      <span className="grid h-5 min-w-5 place-items-center rounded-full bg-gold px-1 text-[11px] font-bold text-gold-foreground">{unread > 9 ? "9+" : unread}</span>
                    )}
                  </Link>
                );
              })}
            </div>
          </div>
        );
      })}
    </nav>
  );

  const userBox = (
    <div className="border-t border-white/10 p-3">
      <div className="flex items-center gap-3 rounded-lg px-2 py-2">
        <span className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-gold text-xs font-bold text-gold-foreground">{initials}</span>
        <div className="min-w-0 flex-1 leading-tight">
          <p className="truncate text-sm font-medium text-white">{fullName}</p>
          <p className="truncate text-xs text-sidebar-foreground/60">{status}</p>
        </div>
      </div>
      <div className="mt-1 grid grid-cols-2 gap-1">
        <Link href="/settings" className="flex items-center justify-center gap-1.5 rounded-md px-2 py-2 text-xs text-sidebar-foreground/80 hover:bg-white/10 hover:text-white">
          <Settings className="h-3.5 w-3.5" aria-hidden /> Tài khoản
        </Link>
        <form action={logout}>
          <button type="submit" className="flex w-full items-center justify-center gap-1.5 rounded-md px-2 py-2 text-xs text-sidebar-foreground/80 hover:bg-white/10 hover:text-white">
            <LogOut className="h-3.5 w-3.5" aria-hidden /> Đăng xuất
          </button>
        </form>
      </div>
    </div>
  );

  const TAB_HREFS = ["/dashboard", "/courses", "/documents", "/exams"];
  const tabs = TAB_HREFS.map((h) => items.find((i) => i.href === h)).filter((i): i is NonNullable<typeof i> => !!i);
  const tabBar = (
    <nav aria-label="Menu nhanh" className="fixed inset-x-0 bottom-0 z-30 grid grid-cols-5 border-t bg-background/95 pb-[env(safe-area-inset-bottom)] shadow-[0_-4px_16px_rgb(0_0_0/0.06)] backdrop-blur lg:hidden">
      {tabs.map(({ href, label, icon: Icon }) => {
        const active = pathname === href || (href !== "/dashboard" && pathname.startsWith(href));
        return (
          <Link key={href} href={href} aria-current={active ? "page" : undefined} className={cn("flex h-16 flex-col items-center justify-center gap-1 text-[11px] font-medium", active ? "text-primary" : "text-muted-foreground")}>
            <span className={cn("grid h-7 w-12 place-items-center rounded-full transition-colors", active && "bg-accent")}><Icon className="h-5 w-5" aria-hidden /></span>
            <span className="max-w-full truncate px-1">{label.replace("Đề thi theo chương", "Đề thi").replace("Tài liệu chung", "Tài liệu")}</span>
          </Link>
        );
      })}
      <button type="button" onClick={() => setOpen(true)} className="flex h-16 flex-col items-center justify-center gap-1 text-[11px] font-medium text-muted-foreground">
        <span className="grid h-7 w-12 place-items-center rounded-full"><MoreHorizontal className="h-5 w-5" aria-hidden /></span>
        Thêm
      </button>
    </nav>
  );

  const panel = (
    <div className="flex h-full flex-col bg-sidebar text-sidebar-foreground">
      <div className="px-5 py-5"><Brand href="/dashboard" tone="light" /></div>
      <div className="flex-1 overflow-y-auto pb-4">{nav}</div>
      {userBox}
    </div>
  );

  return (
    <div className="min-h-screen lg:grid lg:grid-cols-[264px_1fr]">
      <aside className="sticky top-0 hidden h-screen lg:block">{panel}</aside>

      {open && (
        <div className="fixed inset-0 z-40 lg:hidden" role="dialog" aria-modal="true" aria-label="Menu">
          <button className="absolute inset-0 bg-black/50" aria-label="Đóng menu" onClick={() => setOpen(false)} />
          <div className="absolute inset-y-0 left-0 w-72 shadow-xl">
            {panel}
            <button onClick={() => setOpen(false)} className="absolute right-3 top-4 rounded-md p-2 text-white hover:bg-white/10" aria-label="Đóng menu"><X className="h-5 w-5" /></button>
          </div>
        </div>
      )}

      <div className="flex min-w-0 flex-col">
        <header className="sticky top-0 z-30 flex h-14 items-center gap-3 border-b bg-background/90 px-4 backdrop-blur lg:hidden">
          <button onClick={() => setOpen(true)} className="rounded-md p-2 hover:bg-secondary" aria-label="Mở menu"><Menu className="h-5 w-5" /></button>
          <Brand href="/dashboard" />
          <Link href="/announcements" aria-label="Thông báo" className="relative ml-auto rounded-full p-2 hover:bg-secondary">
            <Bell className="h-5 w-5" aria-hidden />
            {unread > 0 && <span className="absolute right-1 top-1 h-2.5 w-2.5 rounded-full bg-primary" />}
          </Link>
        </header>
        <main id="main" className="mx-auto w-full max-w-6xl flex-1 px-4 pb-28 pt-6 sm:px-6 lg:py-8">{children}</main>
      </div>
      {tabBar}
    </div>
  );
}
