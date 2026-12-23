"use client";

import { useActionState } from "react";
import { Button } from "@/components/ui/button";
import { FieldError, Input, Label } from "@/components/ui/input";
import { PasswordInput } from "@/components/ui/password-input";
import { changePasswordAction, updateNameAction } from "./actions";

function Msg({ ok, message }: { ok?: boolean; message?: string }) {
  if (!message) return null;
  return <p role={ok ? "status" : "alert"} className={ok ? "text-sm text-mint" : "text-sm text-destructive"}>{message}</p>;
}

export function NameForm({ name }: { name: string }) {
  const [s, action, pending] = useActionState(updateNameAction, {});
  return (
    <form action={action} className="space-y-3">
      <div><Label htmlFor="fullName">Họ và tên</Label><Input id="fullName" name="fullName" defaultValue={name} className="mt-1.5" /><FieldError errors={s.fieldErrors?.fullName} /></div>
      <Msg ok={s.ok} message={s.message} />
      <Button type="submit" loading={pending}>Lưu</Button>
    </form>
  );
}

export function PasswordForm() {
  const [s, action, pending] = useActionState(changePasswordAction, {});
  return (
    <form action={action} className="space-y-3">
      <div><Label htmlFor="password">Mật khẩu mới</Label><PasswordInput id="password" name="password" autoComplete="new-password" wrapperClassName="mt-1.5" /><FieldError errors={s.fieldErrors?.password} /></div>
      <div><Label htmlFor="confirm">Nhập lại mật khẩu</Label><PasswordInput id="confirm" name="confirm" autoComplete="new-password" wrapperClassName="mt-1.5" /><FieldError errors={s.fieldErrors?.confirm} /></div>
      <Msg ok={s.ok} message={s.message} />
      <Button type="submit" loading={pending}>Đổi mật khẩu</Button>
    </form>
  );
}
