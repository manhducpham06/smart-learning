import { ExamTable, type Exam } from "@/components/documents/exam-table";
import { PageHeader } from "@/components/ui/misc";
import { isMember, requireUser } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";

export const metadata = { title: "Đề thi theo chương" };
export const maxDuration = 60;

export default async function ExamsPage() {
  const { user, profile } = await requireUser();
  if (!isMember(profile)) {
    return (
      <div>
        <PageHeader title="Đề thi theo chương" description="Chỉ tài khoản đã được duyệt mới xem được." />
        <p role="status" className="rounded-xl border bg-card p-8 text-center">Tài khoản của bạn đang chờ quản trị viên duyệt. Sau khi được duyệt, hãy tải lại trang.</p>
      </div>
    );
  }
  const sb = await createClient();
  const [docs, cats] = await Promise.all([
    sb.from("documents")
      .select("id,title,chapter,sort_order,file_ext,file_size,page_count,created_at,created_by,subject_id,exam_id,answer_path,answer_name")
      .eq("is_published", true).not("chapter", "is", null).order("created_at").limit(1000),
    sb.from("doc_categories").select("id,kind,name").order("position").order("name"),
  ]);
  if (docs.error) return <p role="alert">Không tải được đề thi. Hãy chạy file supabase/migrations/0012_exam_answers.sql trong Supabase SQL Editor rồi tải lại trang.</p>;
  return (
    <div>
      <PageHeader title="Đề thi theo chương" description="Đề do quản trị viên đăng, chỉ dành cho tài khoản đã được duyệt." />
      <ExamTable docs={(docs.data ?? []) as Exam[]} cats={cats.data ?? []} userId={user.id} isAdmin={profile.role === "admin"} />
    </div>
  );
}
