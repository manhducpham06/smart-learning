import { requireRole } from "@/lib/auth";
import { AdminTabs } from "@/components/admin/admin-tabs";
import { createClient } from "@/lib/supabase/server";

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  await requireRole(["admin"]);
  // Số yêu cầu mở khóa đang chờ (chưa chạy SQL thì bỏ qua, không báo lỗi)
  const sb = await createClient();
  const { count } = await sb.from("class_access").select("id", { count: "exact", head: true }).eq("status", "pending");
  return (
    <div>
      <AdminTabs pending={count ?? 0} />
      {children}
    </div>
  );
}
