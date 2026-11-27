import { AppShell } from "@/components/layout/app-shell";
import { requireUser } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { logoutAction } from "../(auth)/actions";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const { profile } = await requireUser();
  const supabase = await createClient();
  const { count } = await supabase.from("announcements").select("id", { count: "exact", head: true }).gt("created_at", profile.announcements_seen_at);
  return (
    <AppShell unread={count ?? 0} fullName={profile.full_name} role={profile.role} approved={profile.is_approved} logout={logoutAction}>
      {children}
    </AppShell>
  );
}
