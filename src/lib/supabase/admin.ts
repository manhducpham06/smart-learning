import "server-only";
import { createClient } from "@supabase/supabase-js";

/**
 * Client dùng service_role: BỎ QUA RLS. Chỉ import trong code chạy trên server
 * (Route Handler, Server Action) và chỉ dùng sau khi đã kiểm tra quyền thủ công.
 * `server-only` làm build lỗi nếu lỡ import vào component phía trình duyệt.
 */
export function createAdminClient() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) {
    throw new Error("Thiếu SUPABASE_SERVICE_ROLE_KEY. Xem README.md.");
  }
  return createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
}
