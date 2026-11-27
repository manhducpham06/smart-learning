import { Notebook, type NotebookNote } from "@/components/tools/notebook";
import { PageHeader } from "@/components/ui/misc";
import { requireUser } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";

export const metadata = { title: "Sổ tay" };

export default async function NotebookPage() {
  const { user } = await requireUser();
  const supabase = await createClient();
  const { data } = await supabase.from("notes").select("id,body,timestamp_sec,created_at,lesson_id,lessons(title)").order("created_at", { ascending: false }).limit(200);
  const notes: NotebookNote[] = ((data ?? []) as unknown as (Omit<NotebookNote, "lesson_title"> & { lessons: { title: string } | null })[])
    .map(({ lessons, ...n }) => ({ ...n, lesson_title: lessons?.title ?? null }));
  return (
    <div>
      <PageHeader title="Sổ tay" description="Ghi chú của riêng bạn, gồm cả ghi chú trong từng bài giảng." />
      <Notebook userId={user.id} initial={notes} />
    </div>
  );
}
