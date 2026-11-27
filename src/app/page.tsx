import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";

/** Không còn trang giới thiệu: vào thẳng đăng nhập (hoặc bảng điều khiển nếu đã đăng nhập). */
export default async function RootPage() {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  redirect(user ? "/dashboard" : "/login");
}
