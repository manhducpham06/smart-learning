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
  title: string; description?: string; subjectId: string; examId?: string | null; path: string; fileName: string; mimeType: string;
}): Promise<ActionResult> {
  const { user } = await requireUser();
  const p = z.object({
    title: z.string().trim().min(1, "Nhập tiêu đề").max(200),
    description: z.string().trim().max(2000).optional(),
    subjectId: uuid, examId: uuid.nullable().optional(),
    path: z.string().min(3).max(500), fileName: z.string().min(1).max(255), mimeType: z.string().max(200),
  }).safeParse(input);
  if (!p.success) return { ok: false, error: p.error.issues[0]?.message ?? "Dữ liệu không hợp lệ" };
  const d = p.data;
  const sb = await createClient();
  const ext = getExt(d.fileName);
  const def = DOCUMENT_TYPES[ext];
  if (!def || !d.path.startsWith(`${user.id}/`)) return { ok: false, error: "Tệp không hợp lệ" };

  const v = await verifyUploadedObject(sb, "documents", d.path, d.fileName);
  if (!v.ok) return { ok: false, error: v.error };
  const { text, pages } = await extractText(sb, "documents", d.path, ext);
  const { error } = await sb.from("documents").insert({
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
  return { ok: true };
}

/** Xóa tài liệu của chính mình (RLS cũng chỉ cho phép chủ sở hữu hoặc admin). */
export async function deleteDocumentAction(id: string): Promise<ActionResult> {
  await requireUser();
  if (!uuid.safeParse(id).success) return { ok: false, error: "Mã không hợp lệ" };
  const sb = await createClient();
  const { data } = await sb.from("documents").select("storage_path").eq("id", id).maybeSingle();
  if (!data) return { ok: false, error: "Không tìm thấy tài liệu của bạn" };
  const { error } = await sb.from("documents").delete().eq("id", id);
  if (error) return { ok: false, error: "Không xóa được" };
  await sb.storage.from("documents").remove([data.storage_path as string]);
  revalidatePath("/documents");
  return { ok: true };
}
