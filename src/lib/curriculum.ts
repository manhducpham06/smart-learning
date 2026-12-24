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

/** open: xem được; none/pending/rejected: khóa học bị khóa và học viên chưa được duyệt. */
export type AccessState = "open" | "none" | "pending" | "rejected";

export async function getAccessStates(
  classes: { id: string; is_locked?: boolean }[],
  opts: { userId: string; isAdmin: boolean; member: boolean },
): Promise<Map<string, AccessState>> {
  const map = new Map<string, AccessState>(classes.map((c) => [c.id, "open"]));
  const locked = classes.filter((c) => c.is_locked);
  // Admin và tài khoản chưa duyệt không cần xét: admin luôn xem được, tài khoản chưa duyệt đã có thông báo riêng
  if (!locked.length || opts.isAdmin || !opts.member) return map;
  const supabase = await createClient();
  const { data } = await supabase.from("class_access").select("class_id,status").eq("user_id", opts.userId).in("class_id", locked.map((c) => c.id));
  for (const c of locked) {
    const row = (data ?? []).find((r) => r.class_id === c.id);
    map.set(c.id, !row ? "none" : row.status === "approved" ? "open" : (row.status as AccessState));
  }
  return map;
}
