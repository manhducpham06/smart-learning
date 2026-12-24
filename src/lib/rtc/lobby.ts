import { createClient } from "@/lib/supabase/client";

/** Báo cho trang danh sách phòng biết mình đang ở phòng nào. Trả về hàm dọn dẹp. */
export function trackInLobby(roomId: string, key: string): () => void {
  const sb = createClient();
  const ch = sb.channel("rooms-lobby", { config: { presence: { key } } });
  ch.subscribe((status) => { if (status === "SUBSCRIBED") void ch.track({ roomId }); });
  return () => { void ch.untrack(); void sb.removeChannel(ch); };
}

/** Đếm số người đang có mặt ở từng phòng. */
export function watchLobby(onCounts: (counts: Record<string, number>) => void): () => void {
  const sb = createClient();
  const ch = sb.channel("rooms-lobby", { config: { presence: { key: `watch-${Math.random().toString(36).slice(2)}` } } });
  ch.on("presence", { event: "sync" }, () => {
    const counts: Record<string, number> = {};
    for (const list of Object.values(ch.presenceState() as Record<string, { roomId?: string }[]>)) {
      for (const p of list) if (p.roomId) counts[p.roomId] = (counts[p.roomId] ?? 0) + 1;
    }
    onCounts(counts);
  });
  ch.subscribe();
  return () => { void sb.removeChannel(ch); };
}
