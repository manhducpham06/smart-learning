import Link from "next/link";
import { BookOpen, FileText, HardDrive, UserCheck, UserPlus, Video } from "lucide-react";
import { MemberActions } from "@/components/admin/member-actions";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { PageHeader } from "@/components/ui/misc";
import { createClient } from "@/lib/supabase/server";
import { formatBytes, formatRelative } from "@/lib/utils";
import { getEmails } from "./actions";

export const metadata = { title: "Quản trị" };

type Overview = { total_users: number; pending_users: number; approved_users: number; total_lessons: number; published_lessons: number; total_videos: number; total_documents: number; total_storage_bytes: number };

export default async function AdminHome() {
  const supabase = await createClient();
  const [ov, pend] = await Promise.all([
    supabase.rpc("admin_overview").single<Overview>(),
    supabase.from("profiles").select("id,full_name,created_at,is_active").eq("role", "student").eq("is_approved", false).eq("is_active", true).order("created_at", { ascending: false }).limit(10),
  ]);
  const o = ov.data;
  const pending = pend.data ?? [];
  const emails = await getEmails(pending.map((p) => p.id as string));

  const cards = [
    { icon: UserPlus, label: "Chờ duyệt", value: o?.pending_users ?? 0, hot: (o?.pending_users ?? 0) > 0 },
    { icon: UserCheck, label: "Học viên đã duyệt", value: o?.approved_users ?? 0 },
    { icon: BookOpen, label: "Bài giảng", value: `${o?.published_lessons ?? 0}/${o?.total_lessons ?? 0}`, sub: "công khai / tổng" },
    { icon: Video, label: "Video", value: o?.total_videos ?? 0 },
    { icon: FileText, label: "Tài liệu chung", value: o?.total_documents ?? 0 },
    { icon: HardDrive, label: "Dung lượng", value: formatBytes(Number(o?.total_storage_bytes ?? 0)) },
  ];

  return (
    <div className="space-y-6">
      <PageHeader title="Tổng quan" />
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-6">
        {cards.map(({ icon: Icon, label, value, hot, sub }) => (
          <Card key={label} className={hot ? "border-gold bg-accent/40 p-4" : "p-4"}>
            <Icon className="h-5 w-5 text-primary" aria-hidden />
            <p className="mt-2 text-2xl font-semibold tabular-nums">{value}</p>
            <p className="text-xs text-muted-foreground">{label}{sub ? ` (${sub})` : ""}</p>
          </Card>
        ))}
      </div>

      <Card>
        <CardHeader className="flex-row items-center justify-between">
          <CardTitle>Tài khoản đang chờ duyệt</CardTitle>
          <Link href="/admin/members?status=pending" className="text-xs text-primary hover:underline">Xem tất cả</Link>
        </CardHeader>
        <CardContent>
          {pending.length === 0 ? <p className="text-sm text-muted-foreground">Không có tài khoản nào đang chờ.</p> : (
            <ul className="divide-y">
              {pending.map((p) => (
                <li key={p.id as string} className="flex flex-wrap items-center gap-3 py-3">
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-medium">{p.full_name}</p>
                    <p className="truncate text-xs text-muted-foreground">{emails[p.id as string] ?? "—"} · đăng ký {formatRelative(p.created_at as string)}</p>
                  </div>
                  <MemberActions id={p.id as string} approved={false} active compact />
                </li>
              ))}
            </ul>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
