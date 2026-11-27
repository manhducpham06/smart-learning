import "server-only";
import { createClient } from "@/lib/supabase/server";
import type { ChapterRow, ClassRow, LessonRow } from "@/lib/types";

export type ChapterNode = ChapterRow & { lessons: LessonRow[] };
export type ClassNode = ClassRow & { chapters: ChapterNode[] };

const byPos = <T extends { position: number; created_at?: string }>(a: T, b: T) =>
  a.position - b.position || (a.created_at ?? "").localeCompare(b.created_at ?? "");

/** Đọc toàn bộ cây Lớp > Chương > Bài (RLS tự ẩn nội dung chưa công khai với học viên). */
export async function getClassTree(opts: { classId?: string } = {}): Promise<ClassNode[]> {
  const supabase = await createClient();
  let cq = supabase.from("classes").select("*");
  if (opts.classId) cq = cq.eq("id", opts.classId);
  const { data: classes } = await cq;
  const ids = (classes ?? []).map((c) => c.id as string);
  if (ids.length === 0) return [];
  const { data: chapters } = await supabase.from("chapters").select("*").in("class_id", ids);
  const chapterIds = (chapters ?? []).map((c) => c.id as string);
  const { data: lessons } = chapterIds.length
    ? await supabase.from("lessons").select("*").in("chapter_id", chapterIds)
    : { data: [] as LessonRow[] };

  return ((classes ?? []) as ClassRow[]).sort(byPos).map((c) => ({
    ...c,
    chapters: ((chapters ?? []) as ChapterRow[])
      .filter((ch) => ch.class_id === c.id).sort(byPos)
      .map((ch) => ({
        ...ch,
        lessons: ((lessons ?? []) as LessonRow[]).filter((l) => l.chapter_id === ch.id).sort(byPos),
      })),
  }));
}

/** Làm phẳng các bài theo đúng thứ tự học của một lớp. */
export function flattenLessons(cls: ClassNode) {
  return cls.chapters.flatMap((ch) => ch.lessons.map((l) => ({ ...l, chapterName: ch.name })));
}
