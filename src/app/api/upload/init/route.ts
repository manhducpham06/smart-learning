import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { DOCUMENT_TYPES, MAX_DOCUMENT_BYTES, MAX_VIDEO_BYTES, VIDEO_TYPES, getExt } from "@/lib/files";
import { rateLimit } from "@/lib/rate-limit";
import { createClient } from "@/lib/supabase/server";
import { safeFileName } from "@/lib/utils";
import { initUploadSchema } from "@/lib/validation/content";

export const runtime = "nodejs";

const BUCKET = { video: "videos", lessonfile: "lesson-files", document: "documents" } as const;

/** Bước 1: chỉ ADMIN. Kiểm tra định dạng + dung lượng rồi cấp signed upload URL dùng một lần. */
export async function POST(request: Request) {
  const ctx = await getCurrentUser();
  if (!ctx || !ctx.profile.is_active) return NextResponse.json({ error: "Chưa đăng nhập" }, { status: 401 });
  const isAdmin = ctx.profile.role === "admin";

  const body = initUploadSchema.safeParse(await request.json().catch(() => null));
  if (!body.success) return NextResponse.json({ error: "Dữ liệu không hợp lệ" }, { status: 400 });
  const { kind, fileName, mimeType, size } = body.data;
  // Video và tệp bài giảng chỉ admin; tài liệu chung ai cũng đóng góp được
  if (kind !== "document" && !isAdmin) return NextResponse.json({ error: "Chỉ quản trị viên được tải lên nội dung này" }, { status: 403 });

  const rl = isAdmin ? await rateLimit(`upload-init:${ctx.user.id}`, 120, 60_000) : await rateLimit(`upload-init-user:${ctx.user.id}`, 20, 3_600_000);
  if (!rl.ok) {
    return NextResponse.json({ error: "Bạn thao tác quá nhanh, hãy thử lại sau ít phút" }, { status: 429, headers: { "Retry-After": String(rl.retryAfter) } });
  }

  const ext = getExt(fileName);
  const allowed = kind === "video" ? VIDEO_TYPES[ext] : DOCUMENT_TYPES[ext]?.mime;
  const max = kind === "video" ? MAX_VIDEO_BYTES : MAX_DOCUMENT_BYTES;

  if (!allowed) return NextResponse.json({ error: `Định dạng .${ext || "?"} không được hỗ trợ` }, { status: 400 });
  if (mimeType && !allowed.includes(mimeType)) return NextResponse.json({ error: "Loại file không khớp phần mở rộng" }, { status: 400 });
  if (size > max) return NextResponse.json({ error: `File vượt quá giới hạn ${Math.round(max / 1048576)} MB` }, { status: 400 });

  const path = `${ctx.user.id}/${crypto.randomUUID()}-${safeFileName(fileName)}`;
  const supabase = await createClient();
  const { data, error } = await supabase.storage.from(BUCKET[kind]).createSignedUploadUrl(path);
  if (error || !data) return NextResponse.json({ error: "Không tạo được liên kết tải lên" }, { status: 500 });

  return NextResponse.json({ bucket: BUCKET[kind], path, signedUrl: data.signedUrl });
}
