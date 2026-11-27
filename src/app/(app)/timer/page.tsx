import { ExamTimer, type PastSession } from "@/components/tools/exam-timer";
import { PageHeader } from "@/components/ui/misc";
import { requireUser } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";

export const metadata = { title: "Bấm giờ thi" };

export default async function TimerPage() {
  const { user } = await requireUser();
  const supabase = await createClient();
  const { data } = await supabase.from("exam_sessions").select("id,title,planned_seconds,used_seconds,completed,created_at").order("created_at", { ascending: false }).limit(10);
  return (
    <div>
      <PageHeader title="Bấm giờ thi" description="Luyện làm đề trong thời gian quy định. Đồng hồ vẫn chạy đúng nếu bạn tải lại trang." />
      <ExamTimer userId={user.id} past={(data ?? []) as PastSession[]} />
    </div>
  );
}
