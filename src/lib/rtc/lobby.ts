import { createClient } from "@/lib/supabase/client";

/** Báo cho trang danh sách phòng biết mình đang ở phòng nào. Trả về hàm dọn dẹp. */
export function trackInLobby(roomId: string, key: string, name: string): () => void {
  const sb = createClient();
  const ch = sb.channel("rooms-lobby", { config: { presence: { key } } });
  ch.subscribe((status) => { if (status === "SUBSCRIBED") void ch.track({ roomId, name }); });
  return () => { void ch.untrack(); void sb.removeChannel(ch); };
}

/** Ai đang ở từng phòng: roomId -> danh sách tên. */
export function watchLobby(onChange: (people: Record<string, string[]>) => void): () => void {
  const sb = createClient();
  const ch = sb.channel("rooms-lobby", { config: { presence: { key: `watch-${Math.random().toString(36).slice(2)}` } } });
  ch.on("presence", { event: "sync" }, () => {
    const people: Record<string, string[]> = {};
    for (const list of Object.values(ch.presenceState() as Record<string, { roomId?: string; name?: string }[]>)) {
      for (const p of list) if (p.roomId) (people[p.roomId] ??= []).push(p.name ?? "Bạn học");
    }
    onChange(people);
  });
  ch.subscribe();
  return () => { void sb.removeChannel(ch); };
}
