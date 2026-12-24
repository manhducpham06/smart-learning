"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { isMember, requireUser } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import type { ActionResult } from "@/lib/types";

/** Học viên gửi yêu cầu mở khóa một khóa học. */
export async function requestClassAccessAction(classId: string): Promise<ActionResult> {
  const { profile } = await requireUser();
  if (!isMember(profile)) return { ok: false, error: "Tài khoản của bạn chưa được duyệt" };
  if (!z.string().uuid().safeParse(classId).success) return { ok: false, error: "Mã khóa học không hợp lệ" };
  const supabase = await createClient();
  const { error } = await supabase.rpc("request_class_access", { p_class_id: classId });
  if (error) return { ok: false, error: "Không gửi được yêu cầu, hãy thử lại" };
  revalidatePath("/courses");
  revalidatePath(`/courses/${classId}`);
  revalidatePath("/admin/access");
  return { ok: true };
}
