"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireUser } from "@/lib/auth";
import { DOCUMENT_TYPES, getExt } from "@/lib/files";
import type { ActionResult } from "@/lib/types";
import { createClient } from "@/lib/supabase/server";
import { extractText, verifyUploadedObject } from "@/lib/upload-server";

const uuid = z.string().uuid();

/** Bất kỳ tài khoản đang hoạt động nào cũng đóng góp được tài liệu (file đã được tải lên thư mục riêng của họ). */
export async function addDocumentAction(input: {
  title: string; description?: string; subjectId: string; examId?: string | null; path: string; fileName: string; mimeType: string; chapter?: string;
}): Promise<ActionResult> {
  const { user, profile } = await requireUser();
  const p = z.object({
    title: z.string().trim().min(1, "Nhập tiêu đề").max(200),
    description: z.string().trim().max(2000).optional(),
    subjectId: uuid, examId: uuid.nullable().optional(),
    chapter: z.string().trim().max(150).optional(),
    path: z.string().min(3).max(500), fileName: z.string().min(1).max(255), mimeType: z.string().max(200),
  }).safeParse(input);
  if (!p.success) return { ok: false, error: p.error.issues[0]?.message ?? "Dữ liệu không hợp lệ" };
  const d = p.data;
  if (d.chapter && profile.role !== "admin") return { ok: false, error: "Chỉ quản trị viên được đăng đề thi" };
  const sb = await createClient();
  const ext = getExt(d.fileName);
  const def = DOCUMENT_TYPES[ext];
  if (!def || !d.path.startsWith(`${user.id}/`)) return { ok: false, error: "Tệp không hợp lệ" };

  const v = await verifyUploadedObject(sb, "documents", d.path, d.fileName);
  if (!v.ok) return { ok: false, error: v.error };
  const { text, pages } = await extractText(sb, "documents", d.path, ext);
  // Đề thi: tự đánh số tiếp theo trong cùng môn và chương
  let order: { chapter: string; sort_order: number } | undefined;
  if (d.chapter) {
    const { data: last } = await sb.from("documents").select("sort_order").eq("subject_id", d.subjectId).eq("chapter", d.chapter)
      .order("sort_order", { ascending: false, nullsFirst: false }).limit(1).maybeSingle();
    order = { chapter: d.chapter, sort_order: ((last?.sort_order as number | null) ?? 0) + 1 };
  }
  const { error } = await sb.from("documents").insert({
    ...order,
    title: d.title, description: d.description || null, subject_id: d.subjectId, exam_id: d.examId ?? null,
    storage_path: d.path, file_name: d.fileName, file_ext: ext, mime_type: d.mimeType || def.mime[0],
    file_size: v.size, page_count: pages, extracted_text: text, created_by: user.id,
  });
  if (error) {
    await sb.storage.from("documents").remove([d.path]);
    return { ok: false, error: "Không lưu được tài liệu" };
  }
  revalidatePath("/documents");
  revalidatePath("/dashboard");
  revalidatePath("/exams");
  return { ok: true };
}

/** Xóa tài liệu của chính mình (RLS cũng chỉ cho phép chủ sở hữu hoặc admin). */
export async function deleteDocumentAction(id: string): Promise<ActionResult> {
  await requireUser();
  if (!uuid.safeParse(id).success) return { ok: false, error: "Mã không hợp lệ" };
  const sb = await createClient();
  const { data } = await sb.from("documents").select("storage_path,answer_path").eq("id", id).maybeSingle();
  if (!data) return { ok: false, error: "Không tìm thấy tài liệu của bạn" };
  const { error } = await sb.from("documents").delete().eq("id", id);
  if (error) return { ok: false, error: "Không xóa được" };
  await sb.storage.from("documents").remove([data.storage_path, data.answer_path].filter(Boolean) as string[]);
  revalidatePath("/documents");
  revalidatePath("/exams");
  return { ok: true };
}

/** Admin sửa tên, chương và số thứ tự của một đề. */
export async function setExamPlaceAction(id: string, chapter: string, sortOrder: number | null, title: string): Promise<ActionResult> {
  const { profile } = await requireUser();
  if (profile.role !== "admin") return { ok: false, error: "Chỉ quản trị viên được sửa" };
  const p = z.object({ id: uuid, title: z.string().trim().min(1).max(200), chapter: z.string().trim().min(1).max(150), sortOrder: z.number().int().positive().max(100000).nullable() })
    .safeParse({ id, chapter, sortOrder, title });
  if (!p.success) return { ok: false, error: "Tên đề, số thứ tự hoặc tên chương không hợp lệ" };
  const sb = await createClient();
  const { error } = await sb.from("documents").update({ title: p.data.title, chapter: p.data.chapter, sort_order: p.data.sortOrder }).eq("id", id);
  if (error) return { ok: false, error: "Không lưu được" };
  revalidatePath("/exams");
  return { ok: true };
}

/** Admin tải lên hoặc thay file đáp án của một đề. */
export async function setAnswerAction(id: string, path: string, fileName: string): Promise<ActionResult> {
  const { user, profile } = await requireUser();
  if (profile.role !== "admin") return { ok: false, error: "Chỉ quản trị viên được đăng đáp án" };
  if (!uuid.safeParse(id).success || !path.startsWith(`${user.id}/`) || !DOCUMENT_TYPES[getExt(fileName)]) return { ok: false, error: "Tệp không hợp lệ" };
  const sb = await createClient();
  const v = await verifyUploadedObject(sb, "documents", path, fileName);
  if (!v.ok) return { ok: false, error: v.error };
  const { data: old } = await sb.from("documents").select("answer_path").eq("id", id).maybeSingle();
  const { data, error } = await sb.from("documents").update({ answer_path: path, answer_name: fileName.slice(0, 255) }).eq("id", id).select("id");
  if (error || !data?.length) {
    await sb.storage.from("documents").remove([path]);
    return { ok: false, error: "Không lưu được đáp án" };
  }
  if (old?.answer_path) await sb.storage.from("documents").remove([old.answer_path as string]);
  revalidatePath("/exams");
  return { ok: true };
}

/** Admin: tính lại số trang cho các PDF còn thiếu (mỗi lần tối đa 5 file để không quá thời gian). */
export async function backfillPageCountsAction(): Promise<{ ok: true; updated: number; remaining: number } | { ok: false; error: string }> {
  const { profile } = await requireUser();
  if (profile.role !== "admin") return { ok: false, error: "Chỉ quản trị viên được cập nhật" };
  const sb = await createClient();
  const { data, error } = await sb.from("documents").select("id,storage_path,extracted_text").eq("file_ext", "pdf").is("page_count", null).limit(5);
  if (error) return { ok: false, error: "Không đọc được danh sách tài liệu" };
  let updated = 0;
  for (const doc of data ?? []) {
    const { text, pages } = await extractText(sb, "documents", doc.storage_path as string, "pdf");
    if (pages == null) continue;
    const patch: { page_count: number; extracted_text?: string } = { page_count: pages };
    if (text && !doc.extracted_text) patch.extracted_text = text;
    const { error: e } = await sb.from("documents").update(patch).eq("id", doc.id);
    if (!e) updated++;
  }
  const { count } = await sb.from("documents").select("id", { count: "exact", head: true }).eq("file_ext", "pdf").is("page_count", null);
  revalidatePath("/exams");
  revalidatePath("/documents");
  return { ok: true, updated, remaining: count ?? 0 };
}
