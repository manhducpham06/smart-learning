import { AnnouncementManager } from "@/components/admin/announcement-manager";
import { PageHeader } from "@/components/ui/misc";
import { createClient } from "@/lib/supabase/server";

export const metadata = { title: "Thông báo và đếm ngược" };

export default async function AdminAnnouncementsPage() {
  const supabase = await createClient();
  const [a, c] = await Promise.all([
    supabase.from("announcements").select("id,title,body,is_pinned,created_at").order("created_at", { ascending: false }).limit(50),
    supabase.from("countdowns").select("id,label,target_at").order("target_at", { ascending: false }).limit(50),
  ]);
  return (
    <div>
      <PageHeader title="Thông báo và đếm ngược" />
      <AnnouncementManager announcements={a.data ?? []} countdowns={c.data ?? []} />
    </div>
  );
}
