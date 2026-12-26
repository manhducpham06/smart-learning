import Link from "next/link";
import { notFound } from "next/navigation";
import { RoomClient } from "@/components/rooms/room-client";
import { isMember, requireUser } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";

export const metadata = { title: "Phòng học nhóm" };

function Message({ title, text }: { title: string; text: string }) {
  return (
    <div className="grid min-h-screen place-items-center p-6 text-center text-white">
      <div>
        <p className="text-lg font-semibold">{title}</p>
        <p className="mt-1 text-sm text-white/70">{text}</p>
        <Link href="/rooms" className="mt-5 inline-block rounded-full bg-white px-5 py-2 text-sm text-neutral-900">Về danh sách phòng</Link>
      </div>
    </div>
  );
}

export default async function RoomPage({ params }: { params: Promise<{ roomId: string }> }) {
  const { roomId } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(roomId)) notFound();
  const { user, profile } = await requireUser();
  if (!isMember(profile)) return <Message title="Tài khoản chưa được duyệt" text="Bạn cần được quản trị viên duyệt tài khoản để vào phòng học nhóm." />;

  const sb = await createClient();
  const { data: room } = await sb.from("study_rooms").select("id,name,host_id,is_private,is_active").eq("id", roomId).maybeSingle();
  if (!room) notFound();
  if (!room.is_active) return <Message title="Phòng đã đóng" text="Chủ phòng đã đóng phòng học này." />;

  // Phòng công khai, chủ phòng và admin vào thẳng. Phòng riêng tư thì người khác phải nhập mật khẩu.
  const bypass = !room.is_private || room.host_id === user.id || profile.role === "admin";
  let channelKey: string | null = null;
  if (bypass) {
    const { data } = await sb.rpc("join_study_room", { p_room_id: roomId, p_password: "" });
    if (typeof data !== "string" || data.startsWith("!")) return <Message title="Không vào được phòng" text="Phòng không còn mở hoặc bạn chưa có quyền vào. Hãy chắc chắn đã chạy file SQL 0016_room_privacy.sql." />;
    channelKey = data;
  }

  return (
    <RoomClient
      room={{ id: room.id as string, name: room.name as string, isPrivate: !!room.is_private }}
      channelKey={channelKey}
      me={{ name: profile.full_name }}
      canEnd={room.host_id === user.id || profile.role === "admin"}
    />
  );
}
