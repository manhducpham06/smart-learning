import { BookOpenCheck, FileText, Calculator, Home, Table2, Megaphone, ShieldCheck, type LucideIcon, Video } from "lucide-react";

export type NavItem = { href: string; label: string; icon: LucideIcon; adminOnly?: boolean; section: "main" | "tools" | "admin" };

export const NAV_ITEMS: NavItem[] = [
  { href: "/dashboard", label: "Trang chủ", icon: Home, section: "main" },
  { href: "/courses", label: "Khóa học", icon: BookOpenCheck, section: "main" },
  { href: "/documents", label: "Tài liệu chung", icon: FileText, section: "main" },
  { href: "/exams", label: "Đề thi theo chương", icon: Table2, section: "main" },
  { href: "/rooms", label: "Học nhóm", icon: Video, section: "main" },
  { href: "/calculator", label: "Máy tính Casio", icon: Calculator, section: "main" },
  { href: "/announcements", label: "Thông báo", icon: Megaphone, section: "main" },
  { href: "/admin", label: "Quản trị", icon: ShieldCheck, adminOnly: true, section: "admin" },
];
