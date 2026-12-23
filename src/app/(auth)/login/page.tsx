"use client";

import Link from "next/link";
import { Suspense, useActionState } from "react";
import { useSearchParams } from "next/navigation";
import { Button } from "@/components/ui/button";
import { FieldError, Input, Label } from "@/components/ui/input";
import { PasswordInput } from "@/components/ui/password-input";
import { loginAction } from "../actions";

const URL_ERRORS: Record<string, string> = {
  disabled: "Tài khoản đã bị khóa. Vui lòng liên hệ quản trị viên.",
  link: "Liên kết không hợp lệ hoặc đã hết hạn. Hãy thử lại.",
};

function LoginForm() {
  const [state, action, pending] = useActionState(loginAction, {});
  const params = useSearchParams();
  const urlError = URL_ERRORS[params.get("error") ?? ""];

  return (
    <form action={action} className="space-y-5" noValidate>
      <input type="hidden" name="next" value={params.get("next") ?? ""} />
      <div>
        <h1 className="text-2xl font-semibold">Đăng nhập</h1>
        <p className="mt-1 text-sm text-muted-foreground">Chào mừng bạn quay lại. Đăng nhập để tiếp tục học.</p>
      </div>

      {(state.message || urlError) && (
        <div role="alert" className="rounded-md border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-800">
          {state.message ?? urlError}
        </div>
      )}

      <div className="space-y-1.5">
        <Label htmlFor="email">Email</Label>
        <Input id="email" name="email" type="email" autoComplete="email" required />
        <FieldError errors={state.fieldErrors?.email} />
      </div>

      <div className="space-y-1.5">
        <div className="flex items-center justify-between">
          <Label htmlFor="password">Mật khẩu</Label>
          <Link href="/forgot-password" className="text-xs text-primary hover:underline">Quên mật khẩu?</Link>
        </div>
        <PasswordInput id="password" name="password" autoComplete="current-password" required />
        <FieldError errors={state.fieldErrors?.password} />
      </div>

      <label className="flex items-center gap-2 text-sm">
        <input type="checkbox" name="remember" defaultChecked className="h-4 w-4 rounded border-input accent-[hsl(var(--primary))]" />
        Ghi nhớ đăng nhập trên thiết bị này
      </label>

      <Button type="submit" className="w-full" loading={pending}>Đăng nhập</Button>

      <p className="text-center text-sm text-muted-foreground">
        Chưa có tài khoản? <Link href="/register" className="font-medium text-primary hover:underline">Đăng ký</Link>
      </p>
    </form>
  );
}

export default function LoginPage() {
  return (
    <Suspense>
      <LoginForm />
    </Suspense>
  );
}
