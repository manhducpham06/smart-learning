import { createClient } from "@/lib/supabase/server";
import type { SupportLinks } from "@/lib/support-links";


/** Đọc link hỗ trợ. Lỗi (ví dụ chưa chạy SQL) thì coi như chưa có link. */
export async function getSupportLinks(): Promise<SupportLinks> {
  try {
    const sb = await createClient();
    const { data } = await sb.from("site_settings").select("key,value").in("key", ["facebook_url", "zalo_url"]);
    const get = (k: string) => (data ?? []).find((r) => r.key === k)?.value ?? "";
    return { facebook: String(get("facebook_url")), zalo: String(get("zalo_url")) };
  } catch {
    return { facebook: "", zalo: "" };
  }
}
