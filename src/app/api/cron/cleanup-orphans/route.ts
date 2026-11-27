import { NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";

export const runtime = "nodejs";

/**
 * Dọn file mồ côi (đã upload nhưng không có bản ghi database, ví dụ người dùng đóng tab giữa chừng).
 * Gọi định kỳ bằng cron (Vercel Cron / GitHub Actions) với header: Authorization: Bearer $CRON_SECRET
 * Chỉ xóa file cũ hơn 24 giờ để không đụng vào upload đang diễn ra.
 */
export async function GET(request: Request) {
  const secret = process.env.CRON_SECRET;
  if (!secret || request.headers.get("authorization") !== `Bearer ${secret}`) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const admin = createAdminClient();
  await admin.rpc("purge_rate_limit_hits");
  const { data, error } = await admin.rpc("orphan_storage_objects");
  if (error) return NextResponse.json({ error: "Không truy vấn được danh sách file mồ côi" }, { status: 500 });

  const byBucket = new Map<string, string[]>();
  for (const o of (data ?? []) as { bucket_id: string; name: string }[]) {
    byBucket.set(o.bucket_id, [...(byBucket.get(o.bucket_id) ?? []), o.name]);
  }

  let removed = 0;
  for (const [bucket, names] of byBucket) {
    for (let i = 0; i < names.length; i += 100) {
      const { error: rmErr } = await admin.storage.from(bucket).remove(names.slice(i, i + 100));
      if (!rmErr) removed += Math.min(100, names.length - i);
    }
  }
  return NextResponse.json({ removed });
}
