import { RoomsBrowser, type RoomItem } from "@/components/rooms/rooms-browser";
import { LockedNotice, PageHeader } from "@/components/ui/misc";
import { isMember, requireUser } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";

export const metadata = { title: "Học nhóm" };

export default async function RoomsPage() {
  const { profile } = await requireUser();
  if (!isMember(profile)) {
    return (
      <div>
        <PageHeader title="Học nhóm" description="Gọi video học cùng bạn bè." />
        <LockedNotice />
      </div>
    );
  }
  const sb = await createClient();
  const since = new Date(Date.now() - 24 * 3600 * 1000).toISOString();
  const { data, error } = await sb
    .from("study_rooms")
    .select("id,name,max_participants,profiles(full_name)")
    .eq("is_active", true).gte("created_at", since)
    .order("created_at", { ascending: false }).limit(60);

  const rooms: RoomItem[] = ((data ?? []) as unknown as { id: string; name: string; max_participants: number; profiles: { full_name: string } | null }[])
    .map((r) => ({ id: r.id, name: r.name, hostName: r.profiles?.full_name ?? "Bạn học", max: r.max_participants }));

  return (
    <div>
      <PageHeader title="Học nhóm" description="Tạo phòng gọi video để học cùng bạn bè, có chat, chia sẻ màn hình và hiệu ứng làm đẹp, nhân vật 3D." />
      {error && <p role="alert" className="mb-4 rounded-lg border border-amber-300 bg-amber-50 p-3 text-sm text-amber-950">Chưa đọc được danh sách phòng. Hãy chạy file supabase/migrations/0015_study_rooms.sql trong Supabase SQL Editor rồi tải lại trang.</p>}
      <RoomsBrowser rooms={rooms} />
    </div>
  );
}
