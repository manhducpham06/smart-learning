"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { createClient } from "@/lib/supabase/client";

type Props = {
  videoId: string;
  lessonId: string;
  userId: string;
  qualities: { label: string; url: string }[];
  title: string;
  initialPosition: number;
  initialWatched: number;
  alreadyCompleted: boolean;
  videoRef: React.RefObject<HTMLVideoElement | null>;
  autoPlay?: boolean;
};

const Q_KEY = "sll_quality";

/** Trình phát: nhớ vị trí, ghi thời gian học thật, tự hoàn thành khi xem tới 95%. */
export function VideoPlayer({ videoId, lessonId, userId, qualities, title, initialPosition, initialWatched, alreadyCompleted, videoRef, autoPlay }: Props) {
  const supabase = useRef(createClient()).current;
  const [quality, setQuality] = useState(qualities[0]?.label ?? "");
  const resumeAt = useRef(initialPosition);
  const wasPlaying = useRef(false);
  const acc = useRef(0);          // giây đã xem chưa ghi vào learning_sessions
  const lastT = useRef(0);
  const watched = useRef(initialWatched);
  const completed = useRef(alreadyCompleted);

  // Nhớ chất lượng đã chọn lần trước (nếu video này có bản đó)
  useEffect(() => {
    try {
      const saved = localStorage.getItem(Q_KEY);
      if (saved && qualities.some((q) => q.label === saved)) setQuality(saved);
    } catch { /* bỏ qua */ }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const current = qualities.find((q) => q.label === quality) ?? qualities[0];

  const changeQuality = (label: string) => {
    const v = videoRef.current;
    if (v) { resumeAt.current = v.currentTime; wasPlaying.current = !v.paused; }
    setQuality(label);
    try { localStorage.setItem(Q_KEY, label); } catch { /* bỏ qua */ }
  };

  const save = useCallback(async (ended = false) => {
    const v = videoRef.current;
    if (!v) return;
    const seconds = Math.min(3600, Math.round(acc.current));
    acc.current = 0;
    const dur = isFinite(v.duration) ? v.duration : 0;
    const pos = Math.floor(v.currentTime);
    const pct = dur > 0 ? Math.min(100, (v.currentTime / dur) * 100) : 0;
    watched.current = Math.max(watched.current, pos);
    if (pct >= 95 || ended) completed.current = true;
    try {
      if (seconds >= 1) await supabase.from("learning_sessions").insert({ user_id: userId, lesson_id: lessonId, seconds });
      await supabase.from("video_progress").upsert({
        user_id: userId, video_id: videoId, lesson_id: lessonId,
        watched_seconds: watched.current, last_position: ended ? 0 : pos,
        percent_complete: Number(pct.toFixed(2)), completed: completed.current,
        last_watched_at: new Date().toISOString(),
      });
    } catch { /* lỗi mạng tạm thời: lần lưu sau sẽ bù */ }
  }, [lessonId, supabase, userId, videoId, videoRef]);

  useEffect(() => {
    const onHide = () => { if (document.visibilityState === "hidden") void save(); };
    document.addEventListener("visibilitychange", onHide);
    const timer = setInterval(() => { if (videoRef.current && !videoRef.current.paused) void save(); }, 10_000);
    return () => {
      clearInterval(timer);
      document.removeEventListener("visibilitychange", onHide);
      void save();
    };
  }, [save, videoRef]);

  return (
    <div className="overflow-hidden rounded-xl bg-black shadow-soft">
      <video
        ref={videoRef}
        key={videoId}
        src={current?.url}
        controls
        controlsList="nodownload"
        playsInline
        preload="metadata"
        autoPlay={autoPlay}
        aria-label={title}
        className="aspect-video w-full bg-black"
        onLoadedMetadata={(e) => {
          const v = e.currentTarget;
          lastT.current = 0;
          const at = resumeAt.current;
          if (at > 5 && at < v.duration - 5) v.currentTime = at;
          if (wasPlaying.current) { wasPlaying.current = false; void v.play().catch(() => undefined); }
        }}
        onTimeUpdate={(e) => {
          const t = e.currentTarget.currentTime;
          const d = t - lastT.current;
          if (d > 0 && d < 2.5 && !e.currentTarget.paused) acc.current += d;
          lastT.current = t;
        }}
        onSeeked={(e) => { lastT.current = e.currentTarget.currentTime; }}
        onPause={() => void save()}
        onEnded={() => void save(true)}
      />
      <div className="flex flex-wrap items-center justify-between gap-2 bg-neutral-900 px-3 py-2 text-xs text-neutral-300">
        <span className="truncate">{title}</span>
        {qualities.length > 1 && (
          <label className="flex items-center gap-2">
            Chất lượng
            <select
              value={current?.label} onChange={(e) => changeQuality(e.target.value)}
              className="rounded border border-neutral-600 bg-neutral-800 px-2 py-1 text-neutral-100" aria-label="Chất lượng hình ảnh"
            >
              {qualities.map((q) => <option key={q.label} value={q.label}>{q.label}</option>)}
            </select>
          </label>
        )}
      </div>
    </div>
  );
}
