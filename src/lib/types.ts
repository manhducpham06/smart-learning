export type ClassRow = { id: string; name: string; description: string | null; position: number; is_published: boolean; is_locked?: boolean };
export type ChapterRow = { id: string; class_id: string; name: string; position: number };
export type LessonRow = {
  id: string; chapter_id: string; title: string; description: string | null;
  lesson_date: string | null; position: number; is_published: boolean; created_at: string; updated_at: string;
};
export type LessonVideo = {
  id: string; lesson_id: string; kind: "lecture" | "solution"; title: string; storage_path: string;
  file_name: string; mime_type: string; file_size: number; duration_seconds: number | null; position: number;
};
export type LessonFile = {
  id: string; lesson_id: string; kind: "material" | "homework"; title: string; storage_path: string;
  file_name: string; file_ext: string; mime_type: string; file_size: number; position: number;
};
export type DocumentRow = {
  id: string; title: string; description: string | null; class_id: string | null; chapter_id: string | null;
  file_ext: string; file_size: number; page_count: number | null; download_count: number; created_at: string;
  is_published: boolean;
};
export type ActionResult<T = undefined> = { ok: true; data?: T } | { ok: false; error: string };
