"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireRole } from "@/lib/auth";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";
import { DOCUMENT_TYPES, getExt, VIDEO_TYPES } from "@/lib/files";
import { verifyUploadedObject } from "@/lib/upload-server";
import { normalizeFacebook, normalizeZalo } from "@/lib/support-links";
import type { ActionResult } from "@/lib/types";
import { announcementSchema, chapterSchema, classSchema, countdownSchema, lessonSchema } from "@/lib/validation/content";

type R = ActionResult;
const ok = (): R => ({ ok: true });
const fail = (error: string): R => ({ ok: false, error });
const uuid = z.string().uuid();
const refresh = () => revalidatePath("/", "layout");

async function ctx() {
  await requireRole(["admin"]);
  return createClient();
}
const firstError = (e: z.ZodError) => e.issues[0]?.message ?? "Dữ liệu không hợp lệ";

/** Gỡ file trong storage theo bucket. Lỗi dọn file không làm hỏng thao tác chính (cron sẽ dọn tiếp). */
async function removeFiles(bucket: string, paths: string[]) {
  if (!paths.length) return;
  const sb = await createClient();
  await sb.storage.from(bucket).remove(paths);
}

async function lessonPaths(lessonIds: string[]) {
  const sb = await createClient();
  if (!lessonIds.length) return { videos: [] as string[], files: [] as string[] };
  const [v, f] = await Promise.all([
    sb.from("lesson_videos").select("id,storage_path").in("lesson_id", lessonIds),
    sb.from("lesson_files").select("storage_path").in("lesson_id", lessonIds),
  ]);
  const videoIds = (v.data ?? []).map((x) => x.id as string);
  const r = videoIds.length ? await sb.from("lesson_video_renditions").select("storage_path").in("video_id", videoIds) : { data: [] as { storage_path: string }[] };
  return {
    videos: [...(v.data ?? []).map((x) => x.storage_path as string), ...(r.data ?? []).map((x) => x.storage_path as string)],
    files: (f.data ?? []).map((x) => x.storage_path as string),
  };
}

async function nextPosition(sb: Awaited<ReturnType<typeof createClient>>, table: string, col: string, val: string | null, extra?: [string, string]) {
  let q = sb.from(table).select("position").order("position", { ascending: false }).limit(1);
  if (val !== null) q = q.eq(col, val);
  if (extra) q = q.eq(extra[0], extra[1]);
  const { data } = await q;
  return ((data?.[0]?.position as number | undefined) ?? 0) + 1;
}

// ---------- Học viên ----------
export async function setApprovedAction(userId: string, approved: boolean): Promise<R> {
  const sb = await ctx();
  if (!uuid.safeParse(userId).success) return fail("Mã không hợp lệ");
  const { error } = await sb.from("profiles").update({ is_approved: approved }).eq("id", userId).eq("role", "student");
  if (error) return fail("Không cập nhật được");
  refresh(); return ok();
}
export async function setActiveAction(userId: string, active: boolean): Promise<R> {
  const { user } = await requireRole(["admin"]);
  if (user.id === userId) return fail("Không thể tự khóa tài khoản của mình");
  const sb = await createClient();
  const { error } = await sb.from("profiles").update({ is_active: active }).eq("id", userId);
  if (error) return fail("Không cập nhật được");
  refresh(); return ok();
}
export async function approveManyAction(ids: string[]): Promise<R> {
  const sb = await ctx();
  const parsed = z.array(uuid).max(200).safeParse(ids);
  if (!parsed.success) return fail("Dữ liệu không hợp lệ");
  const { error } = await sb.from("profiles").update({ is_approved: true }).in("id", parsed.data).eq("role", "student");
  if (error) return fail("Không cập nhật được");
  refresh(); return ok();
}

// ---------- Lớp / chương / bài ----------
export async function createClassAction(input: { name: string; description?: string }): Promise<R & { id?: string }> {
  const sb = await ctx();
  const p = classSchema.safeParse(input);
  if (!p.success) return fail(firstError(p.error));
  const pos = await nextPosition(sb, "classes", "", null);
  const { data, error } = await sb.from("classes").insert({ ...p.data, position: pos }).select("id").single();
  if (error) return fail(error.code === "23505" ? "Tên lớp đã tồn tại" : "Không tạo được lớp");
  refresh(); return { ok: true, id: data.id as string };
}
export async function updateClassAction(id: string, input: { name: string; description?: string; is_published?: boolean; is_locked?: boolean }): Promise<R> {
  const sb = await ctx();
  const p = classSchema.safeParse(input);
  if (!p.success || !uuid.safeParse(id).success) return fail(p.success ? "Mã không hợp lệ" : firstError(p.error));
  const patch: Record<string, unknown> = { ...p.data };
  if (typeof input.is_published === "boolean") patch.is_published = input.is_published;
  if (typeof input.is_locked === "boolean") patch.is_locked = input.is_locked;
  const { error } = await sb.from("classes").update(patch).eq("id", id);
  if (error) return fail(error.code === "23505" ? "Tên lớp đã tồn tại" : "Không lưu được");
  refresh(); return ok();
}
export async function deleteClassAction(id: string): Promise<R> {
  const sb = await ctx();
  if (!uuid.safeParse(id).success) return fail("Mã không hợp lệ");
  const { data: chs } = await sb.from("chapters").select("id").eq("class_id", id);
  const { data: ls } = await sb.from("lessons").select("id").in("chapter_id", (chs ?? []).map((c) => c.id as string));
  const paths = await lessonPaths((ls ?? []).map((l) => l.id as string));
  const { error } = await sb.from("classes").delete().eq("id", id);
  if (error) return fail("Không xóa được lớp");
  await Promise.all([removeFiles("videos", paths.videos), removeFiles("lesson-files", paths.files)]);
  refresh(); return ok();
}

export async function createChapterAction(classId: string, input: { name: string }): Promise<R> {
  const sb = await ctx();
  const p = chapterSchema.safeParse(input);
  if (!p.success || !uuid.safeParse(classId).success) return fail(p.success ? "Mã không hợp lệ" : firstError(p.error));
  const pos = await nextPosition(sb, "chapters", "class_id", classId);
  const { error } = await sb.from("chapters").insert({ class_id: classId, name: p.data.name, position: pos });
  if (error) return fail("Không tạo được chương");
  refresh(); return ok();
}
export async function renameChapterAction(id: string, input: { name: string }): Promise<R> {
  const sb = await ctx();
  const p = chapterSchema.safeParse(input);
  if (!p.success || !uuid.safeParse(id).success) return fail(p.success ? "Mã không hợp lệ" : firstError(p.error));
  const { error } = await sb.from("chapters").update({ name: p.data.name }).eq("id", id);
  if (error) return fail("Không lưu được");
  refresh(); return ok();
}
export async function deleteChapterAction(id: string): Promise<R> {
  const sb = await ctx();
  if (!uuid.safeParse(id).success) return fail("Mã không hợp lệ");
  const { data: ls } = await sb.from("lessons").select("id").eq("chapter_id", id);
  const paths = await lessonPaths((ls ?? []).map((l) => l.id as string));
  const { error } = await sb.from("chapters").delete().eq("id", id);
  if (error) return fail("Không xóa được chương");
  await Promise.all([removeFiles("videos", paths.videos), removeFiles("lesson-files", paths.files)]);
  refresh(); return ok();
}

export async function createLessonAction(chapterId: string, input: { title: string }): Promise<R & { id?: string }> {
  const sb = await ctx();
  const p = lessonSchema.pick({ title: true }).safeParse(input);
  if (!p.success || !uuid.safeParse(chapterId).success) return fail(p.success ? "Mã không hợp lệ" : firstError(p.error));
  const pos = await nextPosition(sb, "lessons", "chapter_id", chapterId);
  const { data, error } = await sb.from("lessons").insert({ chapter_id: chapterId, title: p.data.title, position: pos }).select("id").single();
  if (error) return fail("Không tạo được bài giảng");
  refresh(); return { ok: true, id: data.id as string };
}
export async function updateLessonAction(id: string, input: { title: string; description?: string; lesson_date?: string | null }): Promise<R> {
  const sb = await ctx();
  const p = lessonSchema.safeParse(input);
  if (!p.success || !uuid.safeParse(id).success) return fail(p.success ? "Mã không hợp lệ" : firstError(p.error));
  const { error } = await sb.from("lessons").update(p.data).eq("id", id);
  if (error) return fail("Không lưu được");
  refresh(); return ok();
}
export async function setLessonPublishedAction(id: string, published: boolean): Promise<R> {
  const sb = await ctx();
  if (!uuid.safeParse(id).success) return fail("Mã không hợp lệ");
  const { error } = await sb.from("lessons").update({ is_published: published }).eq("id", id);
  if (error) return fail("Không cập nhật được");
  refresh(); return ok();
}
/** Chuyển bài sang chương khác (đặt cuối chương đó). */
export async function moveLessonAction(id: string, chapterId: string): Promise<R> {
  const sb = await ctx();
  if (!uuid.safeParse(id).success || !uuid.safeParse(chapterId).success) return fail("Mã không hợp lệ");
  const pos = await nextPosition(sb, "lessons", "chapter_id", chapterId);
  const { error } = await sb.from("lessons").update({ chapter_id: chapterId, position: pos }).eq("id", id);
  if (error) return fail("Không chuyển được bài");
  refresh(); return ok();
}
export async function deleteLessonAction(id: string): Promise<R> {
  const sb = await ctx();
  if (!uuid.safeParse(id).success) return fail("Mã không hợp lệ");
  const paths = await lessonPaths([id]);
  const { error } = await sb.from("lessons").delete().eq("id", id);
  if (error) return fail("Không xóa được bài giảng");
  await Promise.all([removeFiles("videos", paths.videos), removeFiles("lesson-files", paths.files)]);
  refresh(); return ok();
}

/** Sắp xếp lại: danh sách id theo thứ tự mới. */
export async function reorderAction(table: "classes" | "chapters" | "lessons" | "lesson_videos" | "lesson_files", ids: string[]): Promise<R> {
  const sb = await ctx();
  const p = z.array(uuid).min(1).max(500).safeParse(ids);
  if (!p.success) return fail("Dữ liệu không hợp lệ");
  const { error } = await sb.rpc("admin_reorder", { p_table: table, p_ids: p.data });
  if (error) return fail("Không sắp xếp được");
  refresh(); return ok();
}

// ---------- Video & tệp của bài giảng ----------
const mediaBase = z.object({
  lessonId: uuid, path: z.string().min(3).max(500), fileName: z.string().min(1).max(255),
  mimeType: z.string().max(200), title: z.string().trim().min(1).max(200),
});

export async function addLessonVideoAction(input: z.input<typeof mediaBase> & { kind: "lecture" | "solution"; duration: number | null }): Promise<R> {
  const { user } = await requireRole(["admin"]);
  const p = mediaBase.extend({ kind: z.enum(["lecture", "solution"]), duration: z.number().int().min(0).nullable() }).safeParse(input);
  if (!p.success) return fail(firstError(p.error));
  const d = p.data;
  const sb = await createClient();
  const ext = getExt(d.fileName);
  if (!VIDEO_TYPES[ext] || !d.path.startsWith(`${user.id}/`)) return fail("Tệp không hợp lệ");
  const v = await verifyUploadedObject(sb, "videos", d.path, d.fileName);
  if (!v.ok) return fail(v.error);
  const pos = await nextPosition(sb, "lesson_videos", "lesson_id", d.lessonId, ["kind", d.kind]);
  const { error } = await sb.from("lesson_videos").insert({
    lesson_id: d.lessonId, kind: d.kind, title: d.title, storage_path: d.path, file_name: d.fileName,
    mime_type: d.mimeType || VIDEO_TYPES[ext][0], file_size: v.size, duration_seconds: d.duration, position: pos,
  });
  if (error) { await removeFiles("videos", [d.path]); return fail("Không lưu được video"); }
  refresh(); return ok();
}

export async function addRenditionAction(input: { videoId: string; label: string; path: string; fileName: string; mimeType: string }): Promise<R> {
  const { user } = await requireRole(["admin"]);
  const p = z.object({
    videoId: uuid, label: z.enum(["240p", "360p", "480p", "720p", "1080p"]),
    path: z.string().min(3).max(500), fileName: z.string().min(1).max(255), mimeType: z.string().max(200),
  }).safeParse(input);
  if (!p.success) return fail("Dữ liệu không hợp lệ");
  const d = p.data;
  const sb = await createClient();
  const ext = getExt(d.fileName);
  if (!VIDEO_TYPES[ext] || !d.path.startsWith(`${user.id}/`)) return fail("Tệp không hợp lệ");
  const v = await verifyUploadedObject(sb, "videos", d.path, d.fileName);
  if (!v.ok) return fail(v.error);
  const { error } = await sb.from("lesson_video_renditions").insert({
    video_id: d.videoId, label: d.label, storage_path: d.path, file_name: d.fileName,
    mime_type: d.mimeType || VIDEO_TYPES[ext][0], file_size: v.size,
  });
  if (error) { await removeFiles("videos", [d.path]); return fail(error.code === "23505" ? `Video này đã có bản ${d.label}` : "Không lưu được"); }
  refresh(); return ok();
}
export async function deleteRenditionAction(id: string): Promise<R> {
  const sb = await ctx();
  if (!uuid.safeParse(id).success) return fail("Mã không hợp lệ");
  const { data } = await sb.from("lesson_video_renditions").select("storage_path").eq("id", id).maybeSingle();
  const { error } = await sb.from("lesson_video_renditions").delete().eq("id", id);
  if (error) return fail("Không xóa được");
  if (data) await removeFiles("videos", [data.storage_path as string]);
  refresh(); return ok();
}

export async function addLessonFileAction(input: z.input<typeof mediaBase> & { kind: "material" | "homework" }): Promise<R> {
  const { user } = await requireRole(["admin"]);
  const p = mediaBase.extend({ kind: z.enum(["material", "homework"]) }).safeParse(input);
  if (!p.success) return fail(firstError(p.error));
  const d = p.data;
  const sb = await createClient();
  const ext = getExt(d.fileName);
  const def = DOCUMENT_TYPES[ext];
  if (!def || !d.path.startsWith(`${user.id}/`)) return fail("Tệp không hợp lệ");
  const v = await verifyUploadedObject(sb, "lesson-files", d.path, d.fileName);
  if (!v.ok) return fail(v.error);
  const pos = await nextPosition(sb, "lesson_files", "lesson_id", d.lessonId, ["kind", d.kind]);
  const { error } = await sb.from("lesson_files").insert({
    lesson_id: d.lessonId, kind: d.kind, title: d.title, storage_path: d.path, file_name: d.fileName,
    file_ext: ext, mime_type: d.mimeType || def.mime[0], file_size: v.size, position: pos,
  });
  if (error) { await removeFiles("lesson-files", [d.path]); return fail("Không lưu được tệp"); }
  refresh(); return ok();
}

export async function renameMediaAction(table: "lesson_videos" | "lesson_files", id: string, title: string): Promise<R> {
  const sb = await ctx();
  const t = z.string().trim().min(1).max(200).safeParse(title);
  if (!t.success || !uuid.safeParse(id).success) return fail("Dữ liệu không hợp lệ");
  const { error } = await sb.from(table).update({ title: t.data }).eq("id", id);
  if (error) return fail("Không lưu được");
  refresh(); return ok();
}
export async function deleteMediaAction(table: "lesson_videos" | "lesson_files", id: string): Promise<R> {
  const sb = await ctx();
  if (!uuid.safeParse(id).success) return fail("Mã không hợp lệ");
  const { data } = await sb.from(table).select("storage_path").eq("id", id).maybeSingle();
  const extra = table === "lesson_videos"
    ? ((await sb.from("lesson_video_renditions").select("storage_path").eq("video_id", id)).data ?? []).map((x) => x.storage_path as string)
    : [];
  const { error } = await sb.from(table).delete().eq("id", id);
  if (error) return fail("Không xóa được");
  if (data) await removeFiles(table === "lesson_videos" ? "videos" : "lesson-files", [data.storage_path as string, ...extra]);
  refresh(); return ok();
}

// ---------- Tài liệu chung ----------
export async function setDocumentPublishedAction(id: string, published: boolean): Promise<R> {
  const sb = await ctx();
  if (!uuid.safeParse(id).success) return fail("Mã không hợp lệ");
  const { error } = await sb.from("documents").update({ is_published: published }).eq("id", id);
  if (error) return fail("Không cập nhật được");
  refresh(); return ok();
}
export async function deleteDocumentAction(id: string): Promise<R> {
  const sb = await ctx();
  if (!uuid.safeParse(id).success) return fail("Mã không hợp lệ");
  const { data } = await sb.from("documents").select("storage_path,answer_path").eq("id", id).maybeSingle();
  const { error } = await sb.from("documents").delete().eq("id", id);
  if (error) return fail("Không xóa được");
  if (data) await removeFiles("documents", [data.storage_path, data.answer_path].filter(Boolean) as string[]);
  refresh(); return ok();
}

// ---------- Thông báo & đếm ngược ----------
export async function createAnnouncementAction(input: { title: string; body: string; is_pinned: boolean }): Promise<R> {
  const { user } = await requireRole(["admin"]);
  const p = announcementSchema.safeParse(input);
  if (!p.success) return fail(firstError(p.error));
  const sb = await createClient();
  const { error } = await sb.from("announcements").insert({ ...p.data, created_by: user.id });
  if (error) return fail("Không đăng được thông báo");
  refresh(); return ok();
}
export async function deleteAnnouncementAction(id: string): Promise<R> {
  const sb = await ctx();
  if (!uuid.safeParse(id).success) return fail("Mã không hợp lệ");
  const { error } = await sb.from("announcements").delete().eq("id", id);
  if (error) return fail("Không xóa được");
  refresh(); return ok();
}
export async function createCountdownAction(input: { label: string; target_at: string }): Promise<R> {
  const sb = await ctx();
  const p = countdownSchema.safeParse(input);
  if (!p.success) return fail(firstError(p.error));
  const { error } = await sb.from("countdowns").insert({ label: p.data.label, target_at: new Date(p.data.target_at).toISOString() });
  if (error) return fail("Không tạo được");
  refresh(); return ok();
}
export async function deleteCountdownAction(id: string): Promise<R> {
  const sb = await ctx();
  if (!uuid.safeParse(id).success) return fail("Mã không hợp lệ");
  const { error } = await sb.from("countdowns").delete().eq("id", id);
  if (error) return fail("Không xóa được");
  refresh(); return ok();
}

// ---------- Email học viên (cần service role) ----------
export async function getEmails(ids: string[]): Promise<Record<string, string>> {
  await requireRole(["admin"]);
  const admin = createAdminClient();
  const out: Record<string, string> = {};
  await Promise.all(ids.slice(0, 100).map(async (id) => {
    const { data } = await admin.auth.admin.getUserById(id);
    if (data.user?.email) out[id] = data.user.email;
  }));
  return out;
}

// ---------- Danh mục tài liệu (môn, kỳ thi) ----------
export async function createCategoryAction(kind: "subject" | "exam", name: string): Promise<R> {
  const sb = await ctx();
  const p = z.object({ kind: z.enum(["subject", "exam"]), name: z.string().trim().min(1, "Nhập tên").max(80) }).safeParse({ kind, name });
  if (!p.success) return fail(firstError(p.error));
  const pos = await nextPosition(sb, "doc_categories", "kind", p.data.kind);
  const { error } = await sb.from("doc_categories").insert({ ...p.data, position: pos });
  if (error) return fail(error.code === "23505" ? "Danh mục này đã tồn tại" : "Không tạo được");
  refresh(); return ok();
}
export async function deleteCategoryAction(id: string): Promise<R> {
  const sb = await ctx();
  if (!uuid.safeParse(id).success) return fail("Mã không hợp lệ");
  const { error } = await sb.from("doc_categories").delete().eq("id", id);
  if (error) return fail("Không xóa được");
  refresh(); return ok();
}

/** Lưu link Facebook và Zalo hiển thị ở màn hình đăng nhập. */
export async function saveSupportLinksAction(facebook: string, zalo: string): Promise<R> {
  const sb = await ctx();
  const fb = normalizeFacebook(facebook);
  if (fb === null) return fail("Link Facebook không hợp lệ. Hãy dán link trang cá nhân dạng https://facebook.com/...");
  const zl = normalizeZalo(zalo);
  if (zl === null) return fail("Zalo không hợp lệ. Hãy nhập số điện thoại hoặc link dạng https://zalo.me/...");
  const now = new Date().toISOString();
  const { error } = await sb.from("site_settings").upsert([
    { key: "facebook_url", value: fb, updated_at: now },
    { key: "zalo_url", value: zl, updated_at: now },
  ]);
  if (error) return fail("Không lưu được. Hãy chắc chắn đã chạy file SQL 0013_site_settings.sql trong Supabase.");
  revalidatePath("/login");
  revalidatePath("/register");
  return ok();
}

/** Duyệt hoặc từ chối yêu cầu mở khóa của học viên. */
export async function decideClassAccessAction(id: string, decision: "approved" | "rejected"): Promise<R> {
  const sb = await ctx();
  if (!uuid.safeParse(id).success || (decision !== "approved" && decision !== "rejected")) return fail("Dữ liệu không hợp lệ");
  const { error } = await sb.from("class_access").update({ status: decision, decided_at: new Date().toISOString() }).eq("id", id);
  if (error) return fail("Không lưu được");
  revalidatePath("/courses");
  refresh(); return ok();
}

/** Thu hồi quyền xem (xóa dòng duyệt); học viên phải gửi yêu cầu lại. */
export async function revokeClassAccessAction(id: string): Promise<R> {
  const sb = await ctx();
  if (!uuid.safeParse(id).success) return fail("Dữ liệu không hợp lệ");
  const { error } = await sb.from("class_access").delete().eq("id", id);
  if (error) return fail("Không thu hồi được");
  revalidatePath("/courses");
  refresh(); return ok();
}
