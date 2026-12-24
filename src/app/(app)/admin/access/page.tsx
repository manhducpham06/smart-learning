import { AccessRequestList, type AccessRow } from "@/components/admin/access-request-list";
import { PageHeader } from "@/components/ui/misc";
import { createClient } from "@/lib/supabase/server";
import { getEmails } from "../actions";

export const metadata = { title: "Yêu cầu mở khóa" };

export default async function AdminAccessPage() {
  const sb = await createClient();
  const { data, error } = await sb
    .from("class_access")
    .select("id,status,requested_at,user_id,classes(name),profiles(full_name)")
    .order("requested_at", { ascending: false })
    .limit(300);

  if (error) {
    return <p role="alert">Chưa đọc được dữ liệu. Hãy chạy file supabase/migrations/0014_course_lock.sql trong Supabase SQL Editor rồi tải lại trang.</p>;
  }
  const rows = (data ?? []) as unknown as { id: string; status: AccessRow["status"]; requested_at: string; user_id: string; classes: { name: string } | null; profiles: { full_name: string } | null }[];
  const emails = await getEmails([...new Set(rows.map((r) => r.user_id))]);
  const list: AccessRow[] = rows.map((r) => ({
    id: r.id, status: r.status, requestedAt: r.requested_at,
    className: r.classes?.name ?? "(khóa học đã xóa)", name: r.profiles?.full_name ?? "Học viên", email: emails[r.user_id] ?? "",
  }));

  return (
    <div>
      <PageHeader title="Yêu cầu mở khóa" description="Học viên gửi yêu cầu khi muốn xem khóa học đang bị khóa. Khóa hoặc mở khóa từng khóa học ở mục Chương trình." />
      <AccessRequestList rows={list} />
    </div>
  );
}
