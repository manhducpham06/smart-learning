"use server";

import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { createClient, REMEMBER_COOKIE } from "@/lib/supabase/server";
import { forgotSchema, loginSchema, registerSchema, resetSchema, type ActionState } from "@/lib/validation/auth";

async function siteUrl() {
  const h = await headers();
  const origin = h.get("origin");
  return origin ?? process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3000";
}

function safeNext(next: FormDataEntryValue | null): string {
  const n = typeof next === "string" ? next : "";
  // Chỉ cho phép đường dẫn nội bộ, chống open redirect
  return n.startsWith("/") && !n.startsWith("//") ? n : "/dashboard";
}

export async function loginAction(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const parsed = loginSchema.safeParse({
    email: formData.get("email"),
    password: formData.get("password"),
  });
  if (!parsed.success) return { fieldErrors: parsed.error.flatten().fieldErrors };

  const remember = formData.get("remember") === "on";
  const cookieStore = await cookies();
  cookieStore.set(REMEMBER_COOKIE, remember ? "1" : "0", {
    httpOnly: true, sameSite: "lax", path: "/", secure: process.env.NODE_ENV === "production",
    ...(remember ? { maxAge: 60 * 60 * 24 * 60 } : {}),
  });

  const supabase = await createClient();
  const { data, error } = await supabase.auth.signInWithPassword(parsed.data);
  if (error) {
    if (error.code === "email_not_confirmed") {
      return { message: "Email chưa được xác minh. Vui lòng kiểm tra hộp thư và bấm vào liên kết xác minh." };
    }
    return { message: "Email hoặc mật khẩu không đúng" };
  }

  const { data: profile } = await supabase.from("profiles").select("is_active").eq("id", data.user.id).single();
  if (!profile?.is_active) {
    await supabase.auth.signOut();
    return { message: "Tài khoản đã bị khóa. Vui lòng liên hệ quản trị viên." };
  }

  redirect(safeNext(formData.get("next")));
}

export async function registerAction(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const parsed = registerSchema.safeParse({
    fullName: formData.get("fullName"),
    email: formData.get("email"),
    password: formData.get("password"),
    confirmPassword: formData.get("confirmPassword"),
    acceptTerms: formData.get("acceptTerms"),
  });
  if (!parsed.success) return { fieldErrors: parsed.error.flatten().fieldErrors };

  const supabase = await createClient();
  const { data, error } = await supabase.auth.signUp({
    email: parsed.data.email,
    password: parsed.data.password,
    options: {
      data: { full_name: parsed.data.fullName },
      emailRedirectTo: `${await siteUrl()}/auth/callback?next=/dashboard`,
    },
  });

  if (error) {
    if (error.code === "user_already_exists" || /already registered/i.test(error.message)) {
      return { fieldErrors: { email: ["Email này đã được đăng ký"] } };
    }
    if (error.code === "weak_password") {
      return { fieldErrors: { password: ["Mật khẩu quá yếu, hãy chọn mật khẩu khác"] } };
    }
    // Ghi mã lỗi thật vào nhật ký máy chủ (Vercel → Logs) để dễ tìm nguyên nhân
    console.error("signUp thất bại:", error.status, error.code, error.message);
    if (error.code === "over_email_send_rate_limit" || error.status === 429) {
      return { message: "Hệ thống gửi email xác nhận đang quá tải. Vui lòng thử lại sau khoảng 1 giờ." };
    }
    if (error.code === "signup_disabled") {
      return { message: "Hiện chưa mở đăng ký tài khoản mới." };
    }
    return { message: "Không thể tạo tài khoản lúc này. Vui lòng thử lại sau." };
  }

  // Khi bật xác minh email, Supabase trả user "giả" với identities rỗng nếu email đã tồn tại
  if (data.user && Array.isArray(data.user.identities) && data.user.identities.length === 0) {
    return { fieldErrors: { email: ["Email này đã được đăng ký"] } };
  }

  // Đã có session nghĩa là dự án tắt bắt buộc xác minh email
  if (data.session) redirect("/dashboard");

  return {
    ok: true,
    message: "Đã gửi email xác minh. Hãy mở hộp thư và bấm vào liên kết để kích hoạt tài khoản.",
  };
}

export async function forgotPasswordAction(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const parsed = forgotSchema.safeParse({ email: formData.get("email") });
  if (!parsed.success) return { fieldErrors: parsed.error.flatten().fieldErrors };

  const supabase = await createClient();
  await supabase.auth.resetPasswordForEmail(parsed.data.email, {
    redirectTo: `${await siteUrl()}/auth/callback?next=/reset-password`,
  });
  // Luôn trả về cùng một thông báo để không lộ email nào đã đăng ký
  return { ok: true, message: "Nếu email tồn tại trong hệ thống, liên kết đặt lại mật khẩu đã được gửi." };
}

export async function resetPasswordAction(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const parsed = resetSchema.safeParse({
    password: formData.get("password"),
    confirmPassword: formData.get("confirmPassword"),
  });
  if (!parsed.success) return { fieldErrors: parsed.error.flatten().fieldErrors };

  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return { message: "Liên kết đã hết hạn. Hãy yêu cầu đặt lại mật khẩu lần nữa." };

  const { error } = await supabase.auth.updateUser({ password: parsed.data.password });
  if (error) return { message: "Không thể đổi mật khẩu. Mật khẩu mới phải khác mật khẩu cũ." };

  redirect("/dashboard");
}

export async function logoutAction() {
  const supabase = await createClient();
  await supabase.auth.signOut();
  redirect("/login");
}
