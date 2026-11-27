"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { Pause, Play, RotateCcw, Save } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input, Label } from "@/components/ui/input";
import { ProgressBar } from "@/components/ui/misc";
import { createClient } from "@/lib/supabase/client";
import { formatDuration } from "@/lib/utils";

const PRESETS = [
  { label: "15 phút", min: 15 }, { label: "45 phút", min: 45 }, { label: "60 phút", min: 60 },
  { label: "90 phút", min: 90 }, { label: "120 phút", min: 120 },
];
const KEY = "sll_exam_timer_v1";

type Saved = { title: string; planned: number; endAt: number | null; remainingMs: number; running: boolean };
export type PastSession = { id: string; title: string; planned_seconds: number; used_seconds: number; completed: boolean; created_at: string };

function beep() {
  try {
    const ctx = new AudioContext();
    [0, 0.35, 0.7].forEach((d) => {
      const o = ctx.createOscillator(); const g = ctx.createGain();
      o.frequency.value = 880; o.connect(g); g.connect(ctx.destination);
      g.gain.setValueAtTime(0.2, ctx.currentTime + d); g.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + d + 0.3);
      o.start(ctx.currentTime + d); o.stop(ctx.currentTime + d + 0.3);
    });
  } catch { /* trình duyệt chặn âm thanh */ }
}

export function ExamTimer({ userId, past }: { userId: string; past: PastSession[] }) {
  const supabase = useRef(createClient()).current;
  const [title, setTitle] = useState("Làm đề");
  const [planned, setPlanned] = useState(60 * 60);
  const [remaining, setRemaining] = useState(60 * 60 * 1000);
  const [running, setRunning] = useState(false);
  const endAt = useRef<number | null>(null);
  const warned = useRef(false);
  const [history, setHistory] = useState(past);
  const [custom, setCustom] = useState("");

  const persist = useCallback((s: Saved) => { try { localStorage.setItem(KEY, JSON.stringify(s)); } catch { /* bỏ qua */ } }, []);

  // Khôi phục sau khi tải lại trang
  useEffect(() => {
    try {
      const raw = localStorage.getItem(KEY);
      if (!raw) return;
      const s = JSON.parse(raw) as Saved;
      setTitle(s.title); setPlanned(s.planned);
      if (s.running && s.endAt) { endAt.current = s.endAt; setRemaining(Math.max(0, s.endAt - Date.now())); setRunning(true); }
      else setRemaining(s.remainingMs);
    } catch { /* dữ liệu hỏng thì bỏ qua */ }
  }, []);

  useEffect(() => {
    if (!running) return;
    const t = setInterval(() => {
      const left = Math.max(0, (endAt.current ?? 0) - Date.now());
      setRemaining(left);
      if (left <= 5 * 60 * 1000 && left > 0 && !warned.current && planned > 10 * 60) { warned.current = true; beep(); toast.warning("Còn 5 phút!"); }
      if (left === 0) { setRunning(false); beep(); toast.success("Hết giờ!"); persist({ title, planned, endAt: null, remainingMs: 0, running: false }); }
    }, 250);
    return () => clearInterval(t);
  }, [running, planned, title, persist]);

  useEffect(() => {
    document.title = running ? `${formatDuration(remaining / 1000)} · Bấm giờ thi` : "Bấm giờ thi";
  }, [remaining, running]);

  const setDuration = (sec: number) => {
    if (running) return;
    const s = Math.max(60, Math.min(sec, 6 * 3600));
    setPlanned(s); setRemaining(s * 1000); warned.current = false;
    persist({ title, planned: s, endAt: null, remainingMs: s * 1000, running: false });
  };

  const start = () => {
    const left = remaining > 0 ? remaining : planned * 1000;
    endAt.current = Date.now() + left; setRemaining(left); setRunning(true);
    persist({ title, planned, endAt: endAt.current, remainingMs: left, running: true });
  };
  const pause = () => { setRunning(false); persist({ title, planned, endAt: null, remainingMs: remaining, running: false }); };
  const reset = () => { setRunning(false); setRemaining(planned * 1000); warned.current = false; persist({ title, planned, endAt: null, remainingMs: planned * 1000, running: false }); };

  const used = Math.round(planned - remaining / 1000);
  const finish = async () => {
    if (used < 10) return void toast.error("Chưa làm bài đủ lâu để lưu");
    setRunning(false);
    const { data, error } = await supabase.from("exam_sessions")
      .insert({ user_id: userId, title: title.trim() || "Làm đề", planned_seconds: planned, used_seconds: used, completed: remaining === 0 })
      .select("id,title,planned_seconds,used_seconds,completed,created_at").single();
    if (error || !data) return void toast.error("Không lưu được");
    setHistory((h) => [data as PastSession, ...h].slice(0, 10));
    toast.success("Đã lưu lần làm đề");
    reset();
  };

  const pct = planned > 0 ? (remaining / 1000 / planned) * 100 : 0;
  const danger = remaining < 5 * 60 * 1000 && remaining > 0;

  return (
    <div className="grid gap-6 lg:grid-cols-[1.3fr_1fr]">
      <section className="rounded-2xl border bg-card p-6 shadow-soft">
        <Label htmlFor="exam-title">Tên bài thi / đề</Label>
        <Input id="exam-title" value={title} maxLength={120} disabled={running} onChange={(e) => setTitle(e.target.value)} className="mt-1.5" />

        <div className={`my-8 text-center text-6xl font-bold tabular-nums sm:text-7xl ${danger ? "text-destructive" : "text-primary"}`} role="timer" aria-live="off">
          {formatDuration(Math.ceil(remaining / 1000))}
        </div>
        <ProgressBar value={pct} tone={danger ? "gold" : "primary"} />

        <div className="mt-6 flex flex-wrap justify-center gap-2">
          {running
            ? <Button size="lg" variant="outline" onClick={pause}><Pause className="h-4 w-4" aria-hidden />Tạm dừng</Button>
            : <Button size="lg" onClick={start}><Play className="h-4 w-4" aria-hidden />{remaining < planned * 1000 && remaining > 0 ? "Tiếp tục" : "Bắt đầu"}</Button>}
          <Button size="lg" variant="outline" onClick={reset}><RotateCcw className="h-4 w-4" aria-hidden />Đặt lại</Button>
          <Button size="lg" variant="mint" onClick={finish} disabled={used < 10}><Save className="h-4 w-4" aria-hidden />Nộp bài và lưu</Button>
        </div>

        <fieldset disabled={running} className="mt-8 border-t pt-5">
          <legend className="text-sm font-medium">Thời gian làm bài</legend>
          <div className="mt-2 flex flex-wrap gap-2">
            {PRESETS.map((p) => (
              <button key={p.min} type="button" onClick={() => setDuration(p.min * 60)} className={`rounded-full border px-3 py-1 text-sm ${planned === p.min * 60 ? "border-primary bg-primary text-primary-foreground" : "hover:bg-secondary"}`}>{p.label}</button>
            ))}
            <form className="flex items-center gap-2" onSubmit={(e) => { e.preventDefault(); const n = Number(custom); if (n > 0) setDuration(n * 60); setCustom(""); }}>
              <Input type="number" min={1} max={360} value={custom} onChange={(e) => setCustom(e.target.value)} placeholder="Số phút" aria-label="Số phút tùy chọn" className="h-8 w-24" />
              <Button type="submit" size="sm" variant="outline">Đặt</Button>
            </form>
          </div>
        </fieldset>
      </section>

      <section className="rounded-2xl border bg-card p-6 shadow-soft">
        <h2 className="font-semibold">Các lần làm đề gần đây</h2>
        {history.length === 0 ? <p className="mt-3 text-sm text-muted-foreground">Chưa có lần nào. Bấm “Nộp bài và lưu” để ghi lại thời gian làm bài.</p> : (
          <ul className="mt-3 divide-y">
            {history.map((h) => (
              <li key={h.id} className="py-3 text-sm">
                <p className="font-medium">{h.title}</p>
                <p className="text-xs text-muted-foreground">Dùng {formatDuration(h.used_seconds)} / {formatDuration(h.planned_seconds)} · {h.completed ? "Hết giờ" : "Nộp sớm"} · {new Intl.DateTimeFormat("vi-VN", { dateStyle: "short", timeStyle: "short" }).format(new Date(h.created_at))}</p>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
