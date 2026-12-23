"use client";

import Link from "next/link";
import { useActionState, useState } from "react";
import { MailCheck } from "lucide-react";
import { Button } from "@/components/ui/button";
import { FieldError, Input, Label } from "@/components/ui/input";
import { PasswordInput } from "@/components/ui/password-input";
import { passwordStrength } from "@/lib/validation/auth";
import { cn } from "@/lib/utils";
import { registerAction } from "../actions";

const BAR_COLORS = ["bg-red-500", "bg-red-500", "bg-amber-500", "bg-lime-500", "bg-mint"];

export default function RegisterPage() {
  const [state, action, pending] = useActionState(registerAction, {});
  const [pw, setPw] = useState("");
  const strength = passwordStrength(pw);

  if (state.ok) {
    return (
      <div className="space-y-4 text-center">
        <div className="mx-auto grid h-14 w-14 place-items-center rounded-full bg-accent text-accent-foreground">
          <MailCheck className="h-7 w-7" aria-hidden />
        </div>
        <h1 className="text-2xl font-semibold">Kiểm tra email của bạn</h1>
        <p className="text-sm text-muted-foreground">{state.message}</p>
        <Link href="/login" className="inline-block text-sm font-medium text-primary hover:underline">Về trang đăng nhập</Link>
      </div>
    );
  }

  return (
    <form action={action} className="space-y-4" noValidate>
      <div>
        <h1 className="text-2xl font-semibold">Tạo tài khoản</h1>
        <p className="mt-1 text-sm text-muted-foreground">Sau khi đăng ký, tài khoản cần được quản trị viên duyệt để xem video bài giảng.</p>
      </div>

      {state.message && (
        <div role="alert" className="rounded-md border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-800">{state.message}</div>
      )}

      <div className="space-y-1.5">
        <Label htmlFor="fullName">Họ và tên</Label>
        <Input id="fullName" name="fullName" autoComplete="name" required />
        <FieldError errors={state.fieldErrors?.fullName} />
      </div>

      <div className="space-y-1.5">
        <Label htmlFor="email">Email</Label>
        <Input id="email" name="email" type="email" autoComplete="email" required />
        <FieldError errors={state.fieldErrors?.email} />
      </div>

      <div className="space-y-1.5">
        <Label htmlFor="password">Mật khẩu</Label>
        <PasswordInput
          id="password" name="password" autoComplete="new-password" required
          value={pw} onChange={(e) => setPw(e.target.value)} aria-describedby="pw-hint"
        />
        {pw && (
          <div id="pw-hint" className="space-y-1">
            <div className="flex gap-1" aria-hidden>
              {[0, 1, 2, 3].map((i) => (
                <span key={i} className={cn("h-1.5 flex-1 rounded-full bg-muted", i < strength.score && BAR_COLORS[strength.score])} />
              ))}
            </div>
            <p className="text-xs text-muted-foreground">Độ mạnh: {strength.label}</p>
          </div>
        )}
        <p className="text-xs text-muted-foreground">Tối thiểu 8 ký tự, gồm chữ hoa, chữ thường và chữ số.</p>
        <FieldError errors={state.fieldErrors?.password} />
      </div>

      <div className="space-y-1.5">
        <Label htmlFor="confirmPassword">Nhập lại mật khẩu</Label>
        <PasswordInput id="confirmPassword" name="confirmPassword" autoComplete="new-password" required />
        <FieldError errors={state.fieldErrors?.confirmPassword} />
      </div>

      <div>
        <label className="flex items-start gap-2 text-sm">
          <input type="checkbox" name="acceptTerms" className="mt-0.5 h-4 w-4 rounded border-input accent-[hsl(var(--primary))]" />
          <span>
            Tôi đồng ý với <Link href="/terms" target="_blank" className="text-primary hover:underline">điều khoản sử dụng</Link>.
          </span>
        </label>
        <FieldError errors={state.fieldErrors?.acceptTerms} />
      </div>

      <Button type="submit" className="w-full" loading={pending}>Đăng ký</Button>

      <p className="text-center text-sm text-muted-foreground">
        Đã có tài khoản? <Link href="/login" className="font-medium text-primary hover:underline">Đăng nhập</Link>
      </p>
    </form>
  );
}
