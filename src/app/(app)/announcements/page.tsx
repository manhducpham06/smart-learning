import { Megaphone } from "lucide-react";
import { EmptyState } from "@/components/ui/card";
import { PageHeader } from "@/components/ui/misc";
import { requireUser } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { formatDate } from "@/lib/utils";
import { MarkSeen } from "./seen";

export const metadata = { title: "Thông báo" };

export default async function AnnouncementsPage() {
  const { user, profile } = await requireUser();
  const supabase = await createClient();
  const { data } = await supabase.from("announcements").select("id,title,body,is_pinned,created_at").order("is_pinned", { ascending: false }).order("created_at", { ascending: false }).limit(50);
  const rows = data ?? [];
  const seenAt = new Date(profile.announcements_seen_at).getTime();
  const hasUnread = rows.some((r) => new Date(r.created_at).getTime() > seenAt);

  return (
    <div>
      <PageHeader title="Thông báo" description="Tin mới từ quản trị viên." />
      <MarkSeen userId={user.id} hasUnread={hasUnread} />
      {rows.length === 0 ? <EmptyState icon={<Megaphone className="h-6 w-6" />} title="Chưa có thông báo" /> : (
        <ul className="space-y-3">
          {rows.map((a) => {
            const isNew = new Date(a.created_at).getTime() > seenAt;
            return (
              <li key={a.id} className="rounded-xl border bg-card p-5 shadow-soft">
                <div className="flex flex-wrap items-center gap-2">
                  {a.is_pinned && <span className="rounded-full bg-gold/20 px-2 py-0.5 text-xs font-medium text-gold-foreground">Đã ghim</span>}
                  {isNew && <span className="rounded-full bg-primary px-2 py-0.5 text-xs text-primary-foreground">Mới</span>}
                  <h2 className="font-semibold">{a.title}</h2>
                </div>
                <p className="mt-2 whitespace-pre-wrap text-sm">{a.body}</p>
                <p className="mt-2 text-xs text-muted-foreground">{formatDate(a.created_at)}</p>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
