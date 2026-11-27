import { BookOpenCheck, FileText, Home, Megaphone, NotebookPen, ShieldCheck, Timer, type LucideIcon } from "lucide-react";

export type NavItem = { href: string; label: string; icon: LucideIcon; adminOnly?: boolean; section: "main" | "tools" | "admin" };

export const NAV_ITEMS: NavItem[] = [
  { href: "/dashboard", label: "Trang chủ", icon: Home, section: "main" },
  { href: "/courses", label: "Khóa học", icon: BookOpenCheck, section: "main" },
  { href: "/documents", label: "Tài liệu chung", icon: FileText, section: "main" },
  { href: "/announcements", label: "Thông báo", icon: Megaphone, section: "main" },
  { href: "/timer", label: "Bấm giờ thi", icon: Timer, section: "tools" },
  { href: "/notebook", label: "Sổ tay", icon: NotebookPen, section: "tools" },
  { href: "/admin", label: "Quản trị", icon: ShieldCheck, adminOnly: true, section: "admin" },
];
