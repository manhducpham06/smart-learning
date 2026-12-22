import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { rateLimit } from "@/lib/rate-limit";
import { createClient } from "@/lib/supabase/server";

export const runtime = "nodejs";

/** Tài liệu chung: mọi tài khoản đăng nhập đều tải được. ?inline=1 để xem trước trong trình duyệt. */
export async function GET(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const ctx = await getCurrentUser();
  if (!ctx || !ctx.profile.is_active) return NextResponse.json({ error: "Chưa đăng nhập" }, { status: 401 });

  const rl = await rateLimit(`download:${ctx.user.id}`, 60, 60_000);
  if (!rl.ok) return NextResponse.json({ error: "Bạn tải quá nhanh, hãy thử lại sau" }, { status: 429, headers: { "Retry-After": String(rl.retryAfter) } });

  const inline = new URL(request.url).searchParams.get("inline") === "1";
  const supabase = await createClient();
  const answer = new URL(request.url).searchParams.get("answer") === "1";
  const { data: row } = await supabase.from("documents").select(answer ? "storage_path:answer_path,file_name:answer_name" : "storage_path,file_name").eq("id", id).maybeSingle();
  const doc = row as { storage_path: string | null; file_name: string } | null;
  if (!doc?.storage_path) return NextResponse.json({ error: "Không tìm thấy tài liệu" }, { status: 404 });

  const { data, error } = await supabase.storage.from("documents").createSignedUrl(doc.storage_path, 300, inline ? undefined : { download: doc.file_name });
  if (error || !data) return NextResponse.json({ error: "Không tạo được liên kết tải" }, { status: 500 });

  if (!inline && !answer) await supabase.rpc("increment_download", { p_id: id });
  return NextResponse.redirect(data.signedUrl);
}
