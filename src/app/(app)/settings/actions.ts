"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireUser } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { passwordSchema, type ActionState } from "@/lib/validation/auth";

export async function updateNameAction(_p: ActionState, fd: FormData): Promise<ActionState> {
  const { user } = await requireUser();
  const parsed = z.object({ fullName: z.string().trim().min(2, "Nhập họ và tên").max(120) }).safeParse({ fullName: fd.get("fullName") });
  if (!parsed.success) return { fieldErrors: parsed.error.flatten().fieldErrors };
  const supabase = await createClient();
  const { error } = await supabase.from("profiles").update({ full_name: parsed.data.fullName }).eq("id", user.id);
  if (error) return { message: "Không lưu được, thử lại sau" };
  revalidatePath("/", "layout");
  return { ok: true, message: "Đã lưu họ tên" };
}

export async function changePasswordAction(_p: ActionState, fd: FormData): Promise<ActionState> {
  await requireUser();
  const parsed = z.object({ password: passwordSchema, confirm: z.string() })
    .refine((d) => d.password === d.confirm, { message: "Mật khẩu nhập lại không khớp", path: ["confirm"] })
    .safeParse({ password: fd.get("password"), confirm: fd.get("confirm") });
  if (!parsed.success) return { fieldErrors: parsed.error.flatten().fieldErrors };
  const supabase = await createClient();
  const { error } = await supabase.auth.updateUser({ password: parsed.data.password });
  if (error) return { message: "Không đổi được mật khẩu. Mật khẩu mới phải khác mật khẩu cũ." };
  return { ok: true, message: "Đã đổi mật khẩu" };
}
