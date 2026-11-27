import { NextResponse } from "next/server";
import { getCurrentUser, isMember } from "@/lib/auth";
import { rateLimit } from "@/lib/rate-limit";
import { createClient } from "@/lib/supabase/server";

export const runtime = "nodejs";

/** Tài liệu / bài tập của bài giảng: chỉ thành viên đã được duyệt (RLS cũng chặn ở database). */
export async function GET(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const ctx = await getCurrentUser();
  if (!ctx || !ctx.profile.is_active) return NextResponse.json({ error: "Chưa đăng nhập" }, { status: 401 });
  if (!isMember(ctx.profile)) return NextResponse.json({ error: "Tài khoản chưa được duyệt" }, { status: 403 });

  const rl = await rateLimit(`download:${ctx.user.id}`, 60, 60_000);
  if (!rl.ok) return NextResponse.json({ error: "Bạn tải quá nhanh, hãy thử lại sau" }, { status: 429, headers: { "Retry-After": String(rl.retryAfter) } });

  const inline = new URL(request.url).searchParams.get("inline") === "1";
  const supabase = await createClient();
  const { data: f } = await supabase.from("lesson_files").select("id,storage_path,file_name").eq("id", id).maybeSingle();
  if (!f) return NextResponse.json({ error: "Không tìm thấy tệp" }, { status: 404 });

  const { data, error } = await supabase.storage.from("lesson-files").createSignedUrl(f.storage_path, 300, inline ? undefined : { download: f.file_name });
  if (error || !data) return NextResponse.json({ error: "Không tạo được liên kết tải" }, { status: 500 });
  return NextResponse.redirect(data.signedUrl);
}
