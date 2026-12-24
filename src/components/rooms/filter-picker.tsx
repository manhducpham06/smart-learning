"use client";

import { AVATARS } from "@/lib/rtc/avatar3d";
import type { FilterMode } from "@/lib/rtc/filters";
import { cn } from "@/lib/utils";

export function FilterPicker({ mode, busy, onPick, onLevel }: { mode: FilterMode; busy: boolean; onPick: (m: FilterMode) => void; onLevel: (v: number) => void }) {
  const chip = (active: boolean) => cn("flex flex-col items-center gap-1 rounded-xl border px-3 py-2 text-xs transition", active ? "border-primary bg-primary/20 text-white" : "border-white/15 bg-white/5 hover:bg-white/10", busy && "opacity-60");
  return (
    <div className="space-y-4 text-sm">
      <div>
        <p className="mb-2 font-medium">Hiệu ứng khuôn mặt</p>
        <div className="grid grid-cols-3 gap-2">
          <button type="button" disabled={busy} className={chip(mode.kind === "none")} onClick={() => onPick({ kind: "none" })}><span className="text-xl">🙂</span>Gốc</button>
          <button type="button" disabled={busy} className={chip(mode.kind === "beauty")} onClick={() => onPick({ kind: "beauty", level: mode.kind === "beauty" ? mode.level : 0.6 })}><span className="text-xl">✨</span>Làm đẹp</button>
        </div>
      </div>
      {mode.kind === "beauty" && (
        <label className="block">
          <span className="mb-1 block text-xs text-white/70">Độ mịn và sáng da</span>
          <input type="range" min={0} max={100} value={Math.round(mode.level * 100)} onChange={(e) => onLevel(Number(e.target.value) / 100)} className="w-full accent-[hsl(var(--gold))]" />
        </label>
      )}
      <div>
        <p className="mb-2 font-medium">Nhân vật hoạt hình 3D</p>
        <div className="grid grid-cols-4 gap-2">
          {AVATARS.map((a) => (
            <button key={a.kind} type="button" disabled={busy} className={chip(mode.kind === "avatar" && mode.avatar === a.kind)} onClick={() => onPick({ kind: "avatar", avatar: a.kind })}>
              <span className="text-2xl">{a.emoji}</span>{a.label}
            </button>
          ))}
        </div>
        <p className="mt-2 text-xs text-white/60">Nhân vật làm theo gương mặt của bạn: nháy mắt, mở miệng, cười, quay đầu. Cần camera và ánh sáng đủ sáng.</p>
        {busy && <p className="mt-2 text-xs text-gold">Đang chuẩn bị hiệu ứng, lần đầu có thể mất vài giây…</p>}
      </div>
    </div>
  );
}
