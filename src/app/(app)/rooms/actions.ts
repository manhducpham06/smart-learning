"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { isMember, requireUser } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import type { ActionResult } from "@/lib/types";

const roomSchema = z.object({ name: z.string().trim().min(1, "Nhập tên phòng").max(60, "Tên phòng tối đa 60 ký tự"), max: z.number().int().min(2).max(8) });

export async function createRoomAction(input: { name: string; max: number }): Promise<ActionResult & { id?: string }> {
  const { user, profile } = await requireUser();
  if (!isMember(profile)) return { ok: false, error: "Tài khoản của bạn chưa được duyệt" };
  const p = roomSchema.safeParse(input);
  if (!p.success) return { ok: false, error: p.error.issues[0]?.message ?? "Dữ liệu không hợp lệ" };
  const sb = await createClient();
  const { count } = await sb.from("study_rooms").select("id", { count: "exact", head: true }).eq("host_id", user.id).eq("is_active", true);
  if ((count ?? 0) >= 3) return { ok: false, error: "Bạn đang mở 3 phòng. Hãy đóng bớt phòng cũ trước." };
  const { data, error } = await sb.from("study_rooms").insert({ name: p.data.name, max_participants: p.data.max, host_id: user.id }).select("id").single();
  if (error) return { ok: false, error: "Không tạo được phòng. Hãy chắc chắn đã chạy file SQL 0015_study_rooms.sql." };
  revalidatePath("/rooms");
  return { ok: true, id: data.id as string };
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
