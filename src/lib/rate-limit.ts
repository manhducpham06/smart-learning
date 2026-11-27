import "server-only";
import { createAdminClient } from "@/lib/supabase/admin";

/**
 * Giới hạn tần suất dùng chung giữa mọi instance, lưu trong PostgreSQL (hàm check_rate_limit).
 * Nếu database lỗi: cho qua (fail-open) để không chặn người dùng thật vì sự cố phụ trợ;
 * các lớp RLS và kiểm tra quyền vẫn hoạt động bình thường.
 */
export async function rateLimit(key: string, limit: number, windowMs: number): Promise<{ ok: boolean; retryAfter: number }> {
  try {
    const { data, error } = await createAdminClient()
      .rpc("check_rate_limit", { p_key: key, p_limit: limit, p_window_seconds: Math.ceil(windowMs / 1000) })
      .single<{ ok: boolean; retry_after: number }>();
    if (error || !data) return { ok: true, retryAfter: 0 };
    return { ok: data.ok, retryAfter: data.retry_after };
  } catch {
    return { ok: true, retryAfter: 0 };
  }
}
