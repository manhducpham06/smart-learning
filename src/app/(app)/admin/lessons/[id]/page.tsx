import Link from "next/link";
import { notFound } from "next/navigation";
import { ChevronLeft, ExternalLink } from "lucide-react";
import { LessonEditor } from "@/components/admin/lesson-editor";
import { PageHeader } from "@/components/ui/misc";
import { createClient } from "@/lib/supabase/server";

export const metadata = { title: "Soạn bài giảng" };

export default async function AdminLessonPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const supabase = await createClient();
  const { data: lesson } = await supabase.from("lessons").select("id,title,description,lesson_date,is_published,chapters(name,class_id,classes(name))").eq("id", id).maybeSingle();
  if (!lesson) notFound();
  const ch = lesson.chapters as unknown as { name: string; class_id: string; classes: { name: string } | null } | null;
  const [v, f] = await Promise.all([
    supabase.from("lesson_videos").select("id,kind,title,file_size,duration_seconds").eq("lesson_id", id).order("position").order("created_at"),
    supabase.from("lesson_files").select("id,kind,title,file_size,file_ext").eq("lesson_id", id).order("position").order("created_at"),
  ]);
  const vids = v.data ?? [];
  const { data: rend } = vids.length
    ? await supabase.from("lesson_video_renditions").select("id,video_id,label,file_size").in("video_id", vids.map((x) => x.id as string))
    : { data: [] as { id: string; video_id: string; label: string; file_size: number }[] };
  return (
    <div>
      <Link href={`/admin/curriculum?class=${ch?.class_id ?? ""}`} className="mb-3 inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-primary"><ChevronLeft className="h-4 w-4" aria-hidden />Về chương trình {ch?.classes?.name}</Link>
      <PageHeader title={lesson.title as string} description={`${ch?.classes?.name ?? ""} · ${ch?.name ?? ""}`}
        actions={<Link href={`/learn/${id}`} target="_blank" className="inline-flex items-center gap-1.5 rounded-md border bg-card px-3 py-2 text-sm hover:bg-secondary"><ExternalLink className="h-4 w-4" aria-hidden />Xem như học viên</Link>} />
      <LessonEditor
        lesson={{ id, title: lesson.title as string, description: (lesson.description as string | null) ?? "", lesson_date: (lesson.lesson_date as string | null) ?? "", is_published: lesson.is_published as boolean }}
        videos={vids as never} files={(f.data ?? []) as never} renditions={(rend ?? []) as never}
      />
    </div>
  );
}
