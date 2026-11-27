import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";
import { getPublicEnv } from "@/lib/env";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type CookieToSet = { name: string; value: string; options: any };

export const REMEMBER_COOKIE = "sll_remember";

/** Client chạy với quyền của người dùng hiện tại => RLS luôn được áp dụng. */
export async function createClient() {
  const env = getPublicEnv();
  const cookieStore = await cookies();
  const remember = cookieStore.get(REMEMBER_COOKIE)?.value !== "0";

  return createServerClient(env.NEXT_PUBLIC_SUPABASE_URL, env.NEXT_PUBLIC_SUPABASE_ANON_KEY, {
    cookies: {
      getAll() {
        return cookieStore.getAll();
      },
      setAll(list: CookieToSet[]) {
        try {
          list.forEach(({ name, value, options }) => {
            const opts = { ...options };
            // Không chọn "ghi nhớ": dùng session cookie, đóng trình duyệt là hết phiên
            if (!remember && name.startsWith("sb-")) {
              delete opts.maxAge;
              delete opts.expires;
            }
            cookieStore.set(name, value, opts);
          });
        } catch {
          // Gọi từ Server Component: bỏ qua, middleware sẽ làm mới phiên.
        }
      },
    },
  });
}
