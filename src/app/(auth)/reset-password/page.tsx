"use client";

import { useActionState } from "react";
import { Button } from "@/components/ui/button";
import { FieldError, Input, Label } from "@/components/ui/input";
import { PasswordInput } from "@/components/ui/password-input";
import { resetPasswordAction } from "../actions";

export default function ResetPasswordPage() {
  const [state, action, pending] = useActionState(resetPasswordAction, {});

  return (
    <form action={action} className="space-y-5" noValidate>
      <div>
        <h1 className="text-2xl font-semibold">Đặt mật khẩu mới</h1>
        <p className="mt-1 text-sm text-muted-foreground">Chọn mật khẩu mạnh mà bạn chưa dùng ở nơi khác.</p>
      </div>

      {state.message && (
        <div role="alert" className="rounded-md border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-800">{state.message}</div>
      )}

      <div className="space-y-1.5">
        <Label htmlFor="password">Mật khẩu mới</Label>
        <PasswordInput id="password" name="password" autoComplete="new-password" required />
        <FieldError errors={state.fieldErrors?.password} />
      </div>
      <div className="space-y-1.5">
        <Label htmlFor="confirmPassword">Nhập lại mật khẩu mới</Label>
        <PasswordInput id="confirmPassword" name="confirmPassword" autoComplete="new-password" required />
        <FieldError errors={state.fieldErrors?.confirmPassword} />
      </div>
      <Button type="submit" className="w-full" loading={pending}>Cập nhật mật khẩu</Button>
    </form>
  );
}
