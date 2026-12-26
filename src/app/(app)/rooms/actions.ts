"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { isMember, requireUser } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import type { ActionResult } from "@/lib/types";

const roomSchema = z.object({
  name: z.string().trim().min(1, "Nhập tên phòng").max(60, "Tên phòng tối đa 60 ký tự"),
  password: z.string().max(64, "Mật khẩu tối đa 64 ký tự"),
});

export async function createRoomAction(input: { name: string; password: string }): Promise<ActionResult & { id?: string }> {
  const { profile } = await requireUser();
  if (!isMember(profile)) return { ok: false, error: "Tài khoản của bạn chưa được duyệt" };
  const p = roomSchema.safeParse(input);
  if (!p.success) return { ok: false, error: p.error.issues[0]?.message ?? "Dữ liệu không hợp lệ" };
  const sb = await createClient();
  const { data, error } = await sb.rpc("create_study_room", { p_name: p.data.name, p_password: p.data.password });
  // Mã P0001 là thông báo tiếng Việt do chính hàm SQL đưa ra, an toàn để hiện cho người dùng
  if (error) return { ok: false, error: error.code === "P0001" ? error.message : "Không tạo được phòng. Hãy chắc chắn đã chạy file SQL 0016_room_privacy.sql." };
  revalidatePath("/rooms");
  return { ok: true, id: data as string };
}

const JOIN_ERRORS: Record<string, string> = {
  wrong_password: "Mật khẩu chưa đúng",
  need_password: "Nhập mật khẩu của phòng",
  too_many_attempts: "Bạn nhập sai quá nhiều lần. Hãy thử lại sau 10 phút.",
  closed: "Phòng đã đóng",
  not_member: "Tài khoản của bạn chưa được duyệt",
};

/** Nhập mật khẩu để vào phòng riêng tư. Thành công thì trả về khóa của kênh phòng. */
export async function joinRoomAction(roomId: string, password: string): Promise<ActionResult & { key?: string }> {
  const { profile } = await requireUser();
  if (!isMember(profile)) return { ok: false, error: JOIN_ERRORS.not_member };
  if (!z.string().uuid().safeParse(roomId).success) return { ok: false, error: "Mã phòng không hợp lệ" };
  const sb = await createClient();
  const { data, error } = await sb.rpc("join_study_room", { p_room_id: roomId, p_password: password.slice(0, 64) });
  if (error || typeof data !== "string") return { ok: false, error: "Không vào được phòng, hãy thử lại" };
  if (data.startsWith("!")) return { ok: false, error: JOIN_ERRORS[data.slice(1)] ?? "Không vào được phòng" };
  return { ok: true, key: data };
}

export async function endRoomAction(roomId: string): Promise<ActionResult> {
  await requireUser();
  if (!z.string().uuid().safeParse(roomId).success) return { ok: false, error: "Mã phòng không hợp lệ" };
  const sb = await createClient();
  const { error } = await sb.from("study_rooms").update({ is_active: false }).eq("id", roomId);
  if (error) return { ok: false, error: "Không đóng được phòng" };
  revalidatePath("/rooms");
  return { ok: true };
}
