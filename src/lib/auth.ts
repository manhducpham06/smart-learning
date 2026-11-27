import "server-only";
import { cache } from "react";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";

export type Role = "admin" | "student";

export type Profile = {
  id: string;
  full_name: string;
  avatar_url: string | null;
  bio: string | null;
  role: Role;
  is_active: boolean;
  is_approved: boolean;
  approved_at: string | null;
  announcements_seen_at: string;
  created_at: string;
};

/** Lấy người dùng đã xác thực + hồ sơ. Cache theo request. */
export const getCurrentUser = cache(async () => {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return null;
  const { data: profile } = await supabase.from("profiles").select("*").eq("id", user.id).single();
  if (!profile) return null;
  return { user, profile: profile as Profile };
});

export async function requireUser() {
  const ctx = await getCurrentUser();
  if (!ctx) redirect("/login");
  if (!ctx.profile.is_active) {
    const supabase = await createClient();
    await supabase.auth.signOut();
    redirect("/login?error=disabled");
  }
  return ctx;
}

/** Kiểm tra vai trò Ở SERVER. Ẩn nút ở UI chỉ là tiện ích, đây mới là chốt chặn. */
export async function requireRole(roles: Role[]) {
  const ctx = await requireUser();
  if (!roles.includes(ctx.profile.role)) redirect("/dashboard");
  return ctx;
}

/** Thành viên = admin hoặc học viên đã được duyệt: được xem video và tài liệu bài giảng. */
export const isMember = (p: Pick<Profile, "role" | "is_approved">) => p.role === "admin" || p.is_approved;
