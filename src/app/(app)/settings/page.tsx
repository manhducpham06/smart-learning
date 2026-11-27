import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { PageHeader } from "@/components/ui/misc";
import { requireUser } from "@/lib/auth";
import { formatDate } from "@/lib/utils";
import { NameForm, PasswordForm } from "./forms";

export const metadata = { title: "Tài khoản" };

export default async function SettingsPage() {
  const { user, profile } = await requireUser();
  const status = profile.role === "admin" ? "Quản trị viên" : profile.is_approved ? "Đã được duyệt" : "Đang chờ duyệt";
  return (
    <div className="max-w-xl space-y-6">
      <PageHeader title="Tài khoản" />
      <Card><CardHeader><CardTitle>Thông tin</CardTitle></CardHeader>
        <CardContent className="space-y-1 text-sm">
          <p>Email: <b>{user.email}</b></p><p>Trạng thái: <b>{status}</b></p><p>Tham gia: {formatDate(profile.created_at)}</p>
        </CardContent></Card>
      <Card><CardHeader><CardTitle>Họ và tên</CardTitle></CardHeader><CardContent><NameForm name={profile.full_name} /></CardContent></Card>
      <Card><CardHeader><CardTitle>Đổi mật khẩu</CardTitle></CardHeader><CardContent><PasswordForm /></CardContent></Card>
    </div>
  );
}
