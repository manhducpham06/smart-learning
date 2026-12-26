"use client";

import { useEffect, useState } from "react";
import { ScanFace, Sparkles } from "lucide-react";
import { AVATARS } from "@/lib/rtc/avatar3d";
import { loadAvatarThumbs } from "@/lib/rtc/avatar-thumbs";
import type { FilterMode } from "@/lib/rtc/filters";
import { cn } from "@/lib/utils";

type Props = { mode: FilterMode; busy: boolean; onPick: (m: FilterMode) => void; onLevel: (v: number) => void };

function Tile({ active, busy, label, onClick, children }: { active: boolean; busy: boolean; label: string; onClick: () => void; children: React.ReactNode }) {
  return (
    <button type="button" disabled={busy} onClick={onClick} aria-pressed={active} className={cn("group text-left", busy && "opacity-60")}>
      <span className={cn("relative block aspect-video overflow-hidden rounded-xl ring-2 transition", active ? "ring-[hsl(var(--gold))]" : "ring-white/10 group-hover:ring-white/40")}>
        {children}
        {active && <span className="absolute right-1.5 top-1.5 grid h-5 w-5 place-items-center rounded-full bg-[hsl(var(--gold))] text-[11px] font-bold text-neutral-900">✓</span>}
      </span>
      <span className={cn("mt-1 block truncate text-center text-xs", active ? "font-semibold text-white" : "text-white/70")}>{label}</span>
    </button>
  );
}

export function FilterPicker({ mode, busy, onPick, onLevel }: Props) {
  const [thumbs, setThumbs] = useState<Record<string, string> | null>(null);
  useEffect(() => { let on = true; void loadAvatarThumbs().then((t) => on && setThumbs(t)); return () => { on = false; }; }, []);

  const group = (g: "anime" | "animal", title: string) => (
    <section>
      <h3 className="mb-2 text-xs font-semibold uppercase tracking-wider text-white/50">{title}</h3>
      <div className="grid grid-cols-3 gap-2.5">
        {AVATARS.filter((a) => a.group === g).map((a) => (
          <Tile key={a.kind} label={a.label} busy={busy} active={mode.kind === "avatar" && mode.avatar === a.kind} onClick={() => onPick({ kind: "avatar", avatar: a.kind })}>
            {thumbs?.[a.kind]
              // eslint-disable-next-line @next/next/no-img-element
              ? <img src={thumbs[a.kind]} alt={a.label} className="h-full w-full object-cover" />
              : <span className="block h-full w-full animate-pulse bg-white/10" />}
          </Tile>
        ))}
      </div>
    </section>
  );

  return (
    <div className="space-y-5 text-sm">
      <section>
        <h3 className="mb-2 text-xs font-semibold uppercase tracking-wider text-white/50">Cơ bản</h3>
        <div className="grid grid-cols-3 gap-2.5">
          <Tile label="Gốc" busy={busy} active={mode.kind === "none"} onClick={() => onPick({ kind: "none" })}>
            <span className="grid h-full w-full place-items-center bg-gradient-to-br from-neutral-700 to-neutral-800"><ScanFace className="h-7 w-7 text-white/80" strokeWidth={1.5} /></span>
          </Tile>
          <Tile label="Làm đẹp" busy={busy} active={mode.kind === "beauty"} onClick={() => onPick({ kind: "beauty", level: mode.kind === "beauty" ? mode.level : 0.6 })}>
            <span className="grid h-full w-full place-items-center bg-gradient-to-br from-rose-400 via-pink-400 to-amber-300"><Sparkles className="h-7 w-7 text-white" strokeWidth={1.5} /></span>
          </Tile>
        </div>
        {mode.kind === "beauty" && (
          <label className="mt-3 block">
            <span className="mb-1 flex justify-between text-xs text-white/70"><span>Độ mịn và sáng da</span><span>{Math.round(mode.level * 100)}%</span></span>
            <input type="range" min={0} max={100} value={Math.round(mode.level * 100)} onChange={(e) => onLevel(Number(e.target.value) / 100)} className="w-full accent-[hsl(var(--gold))]" />
          </label>
        )}
      </section>
      {group("anime", "Nhân vật anime 3D")}
      {group("animal", "Thú cưng 3D")}
      <p className="text-xs leading-relaxed text-white/50">Nhân vật làm theo gương mặt của bạn: nháy mắt, mở miệng, cười, quay đầu. Cần camera và ánh sáng đủ sáng.</p>
      {busy && <p className="text-xs text-[hsl(var(--gold))]">Đang chuẩn bị hiệu ứng, lần đầu có thể mất vài giây…</p>}
    </div>
  );
}
