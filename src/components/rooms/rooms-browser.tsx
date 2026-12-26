"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Globe, Lock, Search, Users, Video } from "lucide-react";
import { toast } from "sonner";
import { createRoomAction } from "@/app/(app)/rooms/actions";
import { Button } from "@/components/ui/button";
import { Input, Label } from "@/components/ui/input";
import { PasswordInput } from "@/components/ui/password-input";
import { watchLobby } from "@/lib/rtc/lobby";
import { cn } from "@/lib/utils";

export type RoomItem = { id: string; name: string; hostName: string; isPrivate: boolean };

const GRADIENTS = ["from-rose-500 to-orange-400", "from-indigo-500 to-sky-400", "from-emerald-500 to-teal-400", "from-fuchsia-500 to-pink-400", "from-amber-500 to-yellow-400", "from-violet-500 to-purple-400"];
const gradientOf = (id: string) => GRADIENTS[[...id].reduce((a, c) => a + c.charCodeAt(0), 0) % GRADIENTS.length];

export function RoomsBrowser({ rooms }: { rooms: RoomItem[] }) {
  const router = useRouter();
  const [people, setPeople] = useState<Record<string, string[]>>({});
  const [name, setName] = useState("");
  const [priv, setPriv] = useState(false);
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [q, setQ] = useState("");
  const [filter, setFilter] = useState<"all" | "public" | "private">("all");

  useEffect(() => watchLobby(setPeople), []);

  const create = async (e: React.FormEvent) => {
    e.preventDefault();
    if (priv && password.length < 4) return void toast.error("Mật khẩu phòng cần ít nhất 4 ký tự");
    setBusy(true);
    try {
      const r = await createRoomAction({ name, password: priv ? password : "" });
      if (!r.ok || !r.id) return void toast.error(r.ok ? "Không tạo được phòng" : r.error);
      router.push(`/rooms/${r.id}`);
    } catch {
      toast.error("Không tạo được phòng, hãy thử lại");
    } finally {
      setBusy(false);
    }
  };

  const shown = useMemo(() => {
    const term = q.trim().toLowerCase();
    return rooms
      .filter((r) => (filter === "all" || (filter === "private") === r.isPrivate) && (!term || r.name.toLowerCase().includes(term) || r.hostName.toLowerCase().includes(term)))
      .sort((a, b) => (people[b.id]?.length ?? 0) - (people[a.id]?.length ?? 0));
  }, [rooms, q, filter, people]);

  const seg = (active: boolean) => cn("flex flex-1 items-center justify-center gap-2 rounded-lg px-3 py-2 text-sm font-medium transition", active ? "bg-card text-primary shadow-sm" : "text-muted-foreground hover:text-foreground");

  return (
    <div className="space-y-8">
      <section className="overflow-hidden rounded-2xl border bg-card shadow-soft">
        <div className="flex items-center gap-3 bg-gradient-to-r from-primary to-rose-700 px-6 py-4 text-primary-foreground">
          <Video className="h-5 w-5" aria-hidden />
          <div>
            <h2 className="font-semibold">Tạo phòng học mới</h2>
            <p className="text-xs opacity-80">Không giới hạn số người. Công khai ai cũng vào được, riêng tư cần mật khẩu.</p>
          </div>
        </div>
        <form onSubmit={create} className="grid gap-5 p-6 lg:grid-cols-[1fr_auto] lg:items-end">
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1.5 sm:col-span-2">
              <Label htmlFor="room-name">Tên phòng học</Label>
              <Input id="room-name" value={name} maxLength={60} placeholder="Ví dụ: Ôn tập hàm số, tối nay" onChange={(e) => setName(e.target.value)} required />
            </div>
            <div className="space-y-1.5">
              <Label>Chế độ phòng</Label>
              <div role="radiogroup" aria-label="Chế độ phòng" className="flex gap-1 rounded-xl bg-secondary p-1">
                <button type="button" role="radio" aria-checked={!priv} onClick={() => setPriv(false)} className={seg(!priv)}><Globe className="h-4 w-4" aria-hidden />Công khai</button>
                <button type="button" role="radio" aria-checked={priv} onClick={() => setPriv(true)} className={seg(priv)}><Lock className="h-4 w-4" aria-hidden />Riêng tư</button>
              </div>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="room-pass">Mật khẩu phòng</Label>
              <PasswordInput id="room-pass" value={password} maxLength={64} disabled={!priv} placeholder={priv ? "Ít nhất 4 ký tự" : "Chỉ cần với phòng riêng tư"} autoComplete="new-password" onChange={(e) => setPassword(e.target.value)} />
            </div>
          </div>
          <Button type="submit" size="lg" loading={busy}><Video className="h-4 w-4" aria-hidden />Tạo phòng</Button>
        </form>
      </section>

      <section>
        <div className="mb-4 flex flex-wrap items-center gap-3">
          <h2 className="mr-auto text-base font-semibold">Phòng đang mở <span className="text-sm font-normal text-muted-foreground">({shown.length})</span></h2>
          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
            <Input aria-label="Tìm phòng" className="w-56 pl-9" placeholder="Tìm tên phòng, chủ phòng…" value={q} onChange={(e) => setQ(e.target.value)} />
          </div>
          <div className="flex gap-1 rounded-xl bg-secondary p-1">
            {([["all", "Tất cả"], ["public", "Công khai"], ["private", "Riêng tư"]] as const).map(([k, label]) => (
              <button key={k} type="button" onClick={() => setFilter(k)} aria-pressed={filter === k} className={cn("rounded-lg px-3 py-1.5 text-sm font-medium transition", filter === k ? "bg-card text-primary shadow-sm" : "text-muted-foreground hover:text-foreground")}>{label}</button>
            ))}
          </div>
        </div>

        {shown.length === 0 ? (
          <p className="rounded-2xl border border-dashed bg-card p-10 text-center text-sm text-muted-foreground">{rooms.length ? "Không có phòng nào phù hợp." : "Chưa có phòng nào. Hãy tạo phòng đầu tiên và rủ bạn bè vào học cùng."}</p>
        ) : (
          <ul className="grid gap-5 sm:grid-cols-2 xl:grid-cols-3">
            {shown.map((r) => {
              const here = people[r.id] ?? [];
              return (
                <li key={r.id}>
                  <Link href={`/rooms/${r.id}`} className="group block overflow-hidden rounded-2xl border bg-card shadow-soft transition hover:-translate-y-0.5 hover:shadow-lg">
                    <div className={cn("relative h-20 bg-gradient-to-br", gradientOf(r.id))}>
                      <span className="absolute left-4 top-4 inline-flex items-center gap-1.5 rounded-full bg-black/30 px-2.5 py-1 text-xs font-medium text-white backdrop-blur">
                        {r.isPrivate ? <Lock className="h-3 w-3" aria-hidden /> : <Globe className="h-3 w-3" aria-hidden />}{r.isPrivate ? "Riêng tư" : "Công khai"}
                      </span>
                      {here.length > 0 && <span className="absolute right-4 top-4 inline-flex items-center gap-1.5 rounded-full bg-black/30 px-2.5 py-1 text-xs text-white backdrop-blur"><span className="h-2 w-2 animate-pulse rounded-full bg-green-400" />Đang học</span>}
                    </div>
                    <div className="p-5">
                      <p className="truncate text-lg font-semibold">{r.name}</p>
                      <p className="mt-0.5 truncate text-sm text-muted-foreground">Chủ phòng: {r.hostName}</p>
                      <div className="mt-4 flex items-center justify-between">
                        <div className="flex items-center gap-2">
                          <div className="flex -space-x-2">
                            {here.slice(0, 4).map((n, i) => (
                              <span key={i} title={n} className="grid h-8 w-8 place-items-center rounded-full border-2 border-card bg-primary text-xs font-semibold text-primary-foreground">{n.trim().charAt(0).toUpperCase()}</span>
                            ))}
                            {here.length > 4 && <span className="grid h-8 w-8 place-items-center rounded-full border-2 border-card bg-secondary text-xs font-medium">+{here.length - 4}</span>}
                          </div>
                          <span className="inline-flex items-center gap-1 text-sm text-muted-foreground"><Users className="h-4 w-4" aria-hidden />{here.length === 0 ? "Chưa có ai" : `${here.length} người`}</span>
                        </div>
                        <span className="text-sm font-medium text-primary transition group-hover:translate-x-0.5">Tham gia →</span>
                      </div>
                      {here.length > 0 && <p className="mt-3 truncate text-xs text-muted-foreground">{here.slice(0, 5).join(", ")}{here.length > 5 ? "…" : ""}</p>}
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
