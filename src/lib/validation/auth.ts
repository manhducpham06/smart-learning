import { z } from "zod";

export const passwordSchema = z
  .string()
  .min(8, "Mật khẩu tối thiểu 8 ký tự")
  .max(72, "Mật khẩu tối đa 72 ký tự")
  .regex(/[a-z]/, "Cần ít nhất một chữ thường")
  .regex(/[A-Z]/, "Cần ít nhất một chữ hoa")
  .regex(/[0-9]/, "Cần ít nhất một chữ số");

export const registerSchema = z
  .object({
    fullName: z.string().trim().min(2, "Vui lòng nhập họ và tên").max(120),
    email: z.string().trim().toLowerCase().email("Email không hợp lệ"),
    password: passwordSchema,
    confirmPassword: z.string(),
    acceptTerms: z.literal("on", { errorMap: () => ({ message: "Bạn cần đồng ý điều khoản sử dụng" }) }),
  })
  .refine((d) => d.password === d.confirmPassword, {
    message: "Mật khẩu nhập lại không khớp",
    path: ["confirmPassword"],
  });

export const loginSchema = z.object({
  email: z.string().trim().toLowerCase().email("Email không hợp lệ"),
  password: z.string().min(1, "Vui lòng nhập mật khẩu"),
});

export const forgotSchema = z.object({
  email: z.string().trim().toLowerCase().email("Email không hợp lệ"),
});

export const resetSchema = z
  .object({ password: passwordSchema, confirmPassword: z.string() })
  .refine((d) => d.password === d.confirmPassword, {
    message: "Mật khẩu nhập lại không khớp",
    path: ["confirmPassword"],
  });

/** Điểm độ mạnh 0-4 để hiển thị thanh đo ở form đăng ký. */
export function passwordStrength(pw: string): { score: number; label: string } {
  let score = 0;
  if (pw.length >= 8) score++;
  if (/[a-z]/.test(pw) && /[A-Z]/.test(pw)) score++;
  if (/[0-9]/.test(pw)) score++;
  if (/[^A-Za-z0-9]/.test(pw) || pw.length >= 12) score++;
  return { score, label: ["Rất yếu", "Yếu", "Trung bình", "Khá", "Mạnh"][score] };
}

export type ActionState = {
  ok?: boolean;
  message?: string;
  fieldErrors?: Record<string, string[] | undefined>;
};
