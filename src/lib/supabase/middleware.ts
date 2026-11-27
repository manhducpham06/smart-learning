import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type CookieToSet = { name: string; value: string; options: any };

const PUBLIC_PATHS = ["/", "/login", "/register", "/forgot-password", "/reset-password", "/terms"];
const PUBLIC_PREFIXES = ["/auth/"];

function isPublic(pathname: string) {
  return PUBLIC_PATHS.includes(pathname) || PUBLIC_PREFIXES.some((p) => pathname.startsWith(p));
}

/** Làm mới phiên Supabase và chặn truy cập chưa đăng nhập. */
export async function updateSession(request: NextRequest) {
  let response = NextResponse.next({ request });

  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const anon = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !anon) {
    // Chưa cấu hình: để trang /setup hướng dẫn thay vì văng lỗi
    if (request.nextUrl.pathname !== "/setup") {
      return NextResponse.redirect(new URL("/setup", request.url));
    }
    return response;
  }

  const remember = request.cookies.get("sll_remember")?.value !== "0";

  const supabase = createServerClient(url, anon, {
    cookies: {
      getAll: () => request.cookies.getAll(),
      setAll(list: CookieToSet[]) {
        list.forEach(({ name, value }) => request.cookies.set(name, value));
        response = NextResponse.next({ request });
        list.forEach(({ name, value, options }) => {
          const opts = { ...options };
          if (!remember && name.startsWith("sb-")) {
            delete opts.maxAge;
            delete opts.expires;
          }
          response.cookies.set(name, value, opts);
        });
      },
    },
  });

  // getUser() xác thực token với Supabase Auth (không tin cookie thô)
  const { data: { user } } = await supabase.auth.getUser();
  const { pathname } = request.nextUrl;

  // Cron tự xác thực bằng CRON_SECRET trong route handler
  if (pathname.startsWith("/api/cron/")) return response;

  // API trả JSON 401 thay vì chuyển hướng sang trang đăng nhập HTML
  if (!user && pathname.startsWith("/api/")) {
    return NextResponse.json({ error: "Chưa đăng nhập" }, { status: 401 });
  }

  if (!user && !isPublic(pathname)) {
    const redirect = request.nextUrl.clone();
    redirect.pathname = "/login";
    redirect.search = `?next=${encodeURIComponent(pathname + request.nextUrl.search)}`;
    return NextResponse.redirect(redirect);
  }

  if (user && ["/login", "/register", "/forgot-password"].includes(pathname)) {
    const redirect = request.nextUrl.clone();
    redirect.pathname = "/dashboard";
    redirect.search = "";
    return NextResponse.redirect(redirect);
  }

  if (user && pathname.startsWith("/admin")) {
    const { data: profile } = await supabase
      .from("profiles").select("role,is_active").eq("id", user.id).single();
    if (!profile?.is_active || profile.role !== "admin") {
      const redirect = request.nextUrl.clone();
      redirect.pathname = "/dashboard";
      redirect.search = "";
      return NextResponse.redirect(redirect);
    }
  }

  return response;
}
