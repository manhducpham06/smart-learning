"use client";

import { useEffect, useState } from "react";
import { CalendarClock } from "lucide-react";

export type CountdownItem = { id: string; label: string; target_at: string };

function parts(ms: number) {
  const s = Math.max(0, Math.floor(ms / 1000));
  return { d: Math.floor(s / 86400), h: Math.floor((s % 86400) / 3600), m: Math.floor((s % 3600) / 60), s: s % 60 };
}

function Box({ v, label }: { v: number; label: string }) {
  return (
    <div className="min-w-[3.25rem] rounded-lg bg-white/10 px-2 py-1.5 text-center">
      <div className="text-xl font-bold tabular-nums leading-none">{String(v).padStart(2, "0")}</div>
      <div className="mt-1 text-[10px] uppercase tracking-wide text-white/60">{label}</div>
    </div>
  );
}

/** Đếm ngược tới các kỳ thi do admin đặt. Dùng giờ của trình duyệt, cập nhật mỗi giây. */
export function CountdownBar({ items }: { items: CountdownItem[] }) {
  const [now, setNow] = useState<number | null>(null);
  useEffect(() => {
    setNow(Date.now());
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, []);

  if (items.length === 0) return null;
  return (
    <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
      {items.map((c) => {
        const ms = now === null ? null : new Date(c.target_at).getTime() - now;
        const p = ms === null ? null : parts(ms);
        return (
          <div key={c.id} className="overflow-hidden rounded-xl bg-sidebar p-4 text-white shadow-soft">
            <div className="flex items-start gap-2">
              <CalendarClock className="mt-0.5 h-4 w-4 shrink-0 text-gold" aria-hidden />
              <div className="min-w-0">
                <p className="truncate text-sm font-semibold">{c.label}</p>
                <p className="text-xs text-white/60">{new Intl.DateTimeFormat("vi-VN", { dateStyle: "full", timeStyle: "short" }).format(new Date(c.target_at))}</p>
              </div>
            </div>
            <div className="mt-3 flex gap-2" aria-live="off">
              {p && ms !== null && ms > 0 ? (
                <>
                  <Box v={p.d} label="ngày" /><Box v={p.h} label="giờ" /><Box v={p.m} label="phút" /><Box v={p.s} label="giây" />
                </>
              ) : (
                <p className="py-2 text-sm text-gold">{p ? "Kỳ thi đã bắt đầu. Chúc bạn làm bài tốt!" : " "}</p>
              )}
            </div>
          </div>
        );
      })}
    </div>
  );
}
