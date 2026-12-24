"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Users, Video } from "lucide-react";
import { toast } from "sonner";
import { createRoomAction } from "@/app/(app)/rooms/actions";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input, Label, Select } from "@/components/ui/input";
import { watchLobby } from "@/lib/rtc/lobby";

export type RoomItem = { id: string; name: string; hostName: string; max: number };

export function RoomsBrowser({ rooms }: { rooms: RoomItem[] }) {
  const router = useRouter();
  const [counts, setCounts] = useState<Record<string, number>>({});
  const [name, setName] = useState("");
  const [max, setMax] = useState(6);
  const [busy, setBusy] = useState(false);

  useEffect(() => watchLobby(setCounts), []);

  const create = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      const r = await createRoomAction({ name, max });
      if (!r.ok || !r.id) return void toast.error(r.ok ? "Không tạo được phòng" : r.error);
      router.push(`/rooms/${r.id}`);
    } catch {
      toast.error("Không tạo được phòng, hãy thử lại");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-8">
      <Card>
        <CardContent className="pt-6">
          <form onSubmit={create} className="grid gap-4 sm:grid-cols-[1fr_160px_auto] sm:items-end">
            <div className="space-y-1.5">
              <Label htmlFor="room-name">Tên phòng học</Label>
              <Input id="room-name" value={name} maxLength={60} placeholder="Ví dụ: Ôn tập hàm số, tối nay" onChange={(e) => setName(e.target.value)} required />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="room-max">Số người tối đa</Label>
              <Select id="room-max" value={max} onChange={(e) => setMax(Number(e.target.value))}>
                {[2, 3, 4, 5, 6, 8].map((n) => <option key={n} value={n}>{n} người</option>)}
              </Select>
            </div>
            <Button type="submit" loading={busy}><Video className="h-4 w-4" aria-hidden />Tạo phòng</Button>
          </form>
        </CardContent>
      </Card>

      <section>
        <h2 className="mb-3 text-base font-semibold">Phòng đang mở <span className="text-sm font-normal text-muted-foreground">({rooms.length})</span></h2>
        {rooms.length === 0 ? (
          <p className="rounded-xl border bg-card p-6 text-center text-sm text-muted-foreground">Chưa có phòng nào. Hãy tạo phòng đầu tiên và rủ bạn bè vào học cùng.</p>
        ) : (
          <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {rooms.map((r) => {
              const n = counts[r.id] ?? 0;
              const full = n >= r.max;
              return (
                <li key={r.id}>
                  <Link href={`/rooms/${r.id}`} aria-disabled={full} className="group block rounded-2xl border bg-card p-5 shadow-soft transition hover:-translate-y-0.5 hover:border-primary/40">
                    <p className="truncate text-lg font-semibold">{r.name}</p>
                    <p className="mt-0.5 truncate text-sm text-muted-foreground">Chủ phòng: {r.hostName}</p>
                    <div className="mt-4 flex items-center justify-between">
                      <span className="inline-flex items-center gap-1.5 text-sm"><Users className="h-4 w-4" aria-hidden />{n}/{r.max} người</span>
                      <span className={full ? "text-sm text-muted-foreground" : "text-sm font-medium text-primary"}>{full ? "Đã đầy" : "Tham gia →"}</span>
                    </div>
                  </Link>
                </li>
              );
            })}
          </ul>
        )}
      </section>
    </div>
  );
}
