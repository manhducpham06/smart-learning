import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, ListVideo } from "lucide-react";
import { Brand } from "@/components/brand";
import { LessonSidebar } from "@/components/learn/lesson-sidebar";
import { LessonWorkspace, type WFile, type WVideo } from "@/components/learn/lesson-workspace";
import { isMember, requireUser } from "@/lib/auth";
import { ClassLockPanel } from "@/components/courses/class-lock-panel";
import { flattenLessons, getAccessStates, getClassTree } from "@/lib/curriculum";
import { createClient } from "@/lib/supabase/server";
import { formatDate } from "@/lib/utils";

export const metadata = { title: "Bài giảng" };

export default async function LearnPage({ params }: { params: Promise<{ lessonId: string }> }) {
  const { lessonId } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(lessonId)) notFound();
  const { user, profile } = await requireUser();
  const member = isMember(profile);
  const supabase = await createClient();

  const { data: lesson } = await supabase.from("lessons").select("id,title,description,lesson_date,chapter_id,chapters(name,class_id,classes(name))").eq("id", lessonId).maybeSingle();
  if (!lesson) notFound();
  const chapter = lesson.chapters as unknown as { name: string; class_id: string; classes: { name: string } | null } | null;
  if (!chapter) notFound();

  const [tree] = await getClassTree({ classId: chapter.class_id });
  if (!tree) notFound();
  // Khóa học bị khóa: chỉ người đã được admin duyệt mới xem được nội dung bài giảng
  if (member && tree.is_locked && profile.role !== "admin") {
    const { data: allowed } = await supabase.rpc("has_class_access", { p_class_id: chapter.class_id });
    if (allowed !== true) {
      const status = (await getAccessStates([tree], { userId: user.id, isAdmin: false, member })).get(tree.id);
      return (
        <>
          <header className="sticky top-0 z-30 flex h-14 items-center gap-3 border-b bg-sidebar px-4 text-sidebar-foreground">
            <Link href={`/courses/${chapter.class_id}`} className="inline-flex items-center gap-1.5 rounded-md px-2 py-1.5 text-sm hover:bg-white/10"><ArrowLeft className="h-4 w-4" aria-hidden />Về khóa học</Link>
            <div className="ml-auto"><Brand href="/dashboard" tone="light" className="[&>span:last-child]:hidden sm:[&>span:last-child]:inline" /></div>
          </header>
          <main className="mx-auto max-w-xl px-4 py-12">
            <ClassLockPanel classId={chapter.class_id} className={tree.name} status={status === "pending" || status === "rejected" ? status : "none"} />
          </main>
        </>
      );
    }
  }

  const flat = flattenLessons(tree);
  const idx = flat.findIndex((l) => l.id === lessonId);

  let videos: WVideo[] = [];
  let files: WFile[] = [];
  let doneIds: string[] = [];
  let mark = { completed: false, needs_review: false };

  if (member) {
    const [v, f, marks, prog] = await Promise.all([
      supabase.from("lesson_videos").select("id,kind,title,duration_seconds,storage_path,position,created_at").eq("lesson_id", lessonId).order("position").order("created_at"),
      supabase.from("lesson_files").select("id,kind,title,file_ext,file_size,position,created_at").eq("lesson_id", lessonId).order("position").order("created_at"),
      supabase.from("lesson_marks").select("lesson_id,completed,needs_review").in("lesson_id", flat.map((l) => l.id)),
      supabase.from("video_progress").select("video_id,last_position,watched_seconds,completed").eq("lesson_id", lessonId),
    ]);
    const progMap = new Map((prog.data ?? []).map((p) => [p.video_id as string, p]));
    const vrows = v.data ?? [];
    const { data: rends } = vrows.length
      ? await supabase.from("lesson_video_renditions").select("video_id,label,storage_path").in("video_id", vrows.map((r) => r.id as string))
      : { data: [] as { video_id: string; label: string; storage_path: string }[] };
    const sign = async (path: string) => (await supabase.storage.from("videos").createSignedUrl(path, 4 * 3600)).data?.signedUrl ?? null;
    const ORDER = ["1080p", "720p", "480p", "360p", "240p"];
    videos = await Promise.all(vrows.map(async (row) => {
      const p = progMap.get(row.id as string);
      const mine = (rends ?? []).filter((r) => r.video_id === row.id).sort((a, b) => ORDER.indexOf(a.label) - ORDER.indexOf(b.label));
      const orig = await sign(row.storage_path as string);
      const qualities: { label: string; url: string }[] = [];
      if (orig) qualities.push({ label: "Gốc", url: orig });
      for (const r of mine) { const u = await sign(r.storage_path); if (u) qualities.push({ label: r.label, url: u }); }
      return {
        id: row.id as string, kind: row.kind as "lecture" | "solution", title: row.title as string,
        duration_seconds: (row.duration_seconds as number | null) ?? null, position: row.position as number,
        qualities,
        progress: p ? { last_position: p.last_position as number, watched_seconds: p.watched_seconds as number, completed: p.completed as boolean } : null,
      };
    }));
    files = (f.data ?? []) as WFile[];
    doneIds = (marks.data ?? []).filter((m) => m.completed).map((m) => m.lesson_id as string);
    const mine = (marks.data ?? []).find((m) => m.lesson_id === lessonId);
    if (mine) mark = { completed: mine.completed as boolean, needs_review: mine.needs_review as boolean };
  }

  const sidebar = (
    <LessonSidebar
      chapters={tree.chapters.map((c) => ({ id: c.id, name: c.name, lessons: c.lessons.map((l) => ({ id: l.id, title: l.title })) }))}
      currentId={lessonId} doneIds={doneIds} locked={!member}
    />
  );

  return (
    <>
      <header className="sticky top-0 z-30 flex h-14 items-center gap-3 border-b bg-sidebar px-4 text-sidebar-foreground">
        <Link href={`/courses/${chapter.class_id}`} className="inline-flex items-center gap-1.5 rounded-md px-2 py-1.5 text-sm hover:bg-white/10"><ArrowLeft className="h-4 w-4" aria-hidden />Về khóa học</Link>
        <span className="hidden h-5 w-px bg-white/20 sm:block" />
        <span className="hidden truncate text-sm font-medium sm:block">{tree.name}</span>
        <div className="ml-auto"><Brand href="/dashboard" tone="light" className="[&>span:last-child]:hidden sm:[&>span:last-child]:inline" /></div>
      </header>
      <div className="lg:grid lg:grid-cols-[340px_1fr]">
        <aside className="hidden h-[calc(100vh-3.5rem)] border-r bg-card lg:sticky lg:top-14 lg:block">{sidebar}</aside>
        <main className="min-w-0 px-4 py-6 sm:px-8">
          <div className="mx-auto max-w-4xl">
            <details className="mb-5 rounded-lg border bg-card lg:hidden">
              <summary className="flex cursor-pointer items-center gap-2 px-4 py-3 text-sm font-medium"><ListVideo className="h-4 w-4" aria-hidden />Danh sách bài giảng</summary>
              <div className="max-h-80 overflow-y-auto border-t">{sidebar}</div>
            </details>
            <LessonWorkspace
              key={lessonId}
              userId={user.id} member={member}
              lesson={{ id: lessonId, title: lesson.title as string, description: (lesson.description as string | null) ?? null, chapterName: chapter.name, className: tree.name, classId: chapter.class_id, dateLabel: lesson.lesson_date ? formatDate(lesson.lesson_date as string) : null }}
              videos={videos} files={files} mark={mark}
              prevId={idx > 0 ? flat[idx - 1].id : null} nextId={idx >= 0 && idx < flat.length - 1 ? flat[idx + 1].id : null}
            />
          </div>
        </main>
      </div>
    </>
  );
}
