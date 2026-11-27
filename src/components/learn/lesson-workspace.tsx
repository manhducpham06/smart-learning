"use client";

import Link from "next/link";
import { useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { CheckCircle2, ChevronLeft, ChevronRight, Download, Eye, FileText, Flag, PlayCircle } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { LockedNotice } from "@/components/ui/misc";
import { createClient } from "@/lib/supabase/client";
import { cn, formatBytes, formatDuration } from "@/lib/utils";
import { VideoPlayer } from "./video-player";

export type WVideo = { id: string; kind: "lecture" | "solution"; title: string; duration_seconds: number | null; qualities: { label: string; url: string }[]; position: number; progress: { last_position: number; watched_seconds: number; completed: boolean } | null };
export type WFile = { id: string; kind: "material" | "homework"; title: string; file_ext: string; file_size: number };

type Props = {
  userId: string; member: boolean;
  lesson: { id: string; title: string; description: string | null; chapterName: string; className: string; classId: string; dateLabel: string | null };
  videos: WVideo[]; files: WFile[];
  mark: { completed: boolean; needs_review: boolean };
  prevId: string | null; nextId: string | null;
};

const TABS = [
  { id: "lecture", label: "Bài giảng", icon: PlayCircle },
  { id: "files", label: "Tài liệu và bài tập", icon: FileText },
  { id: "solution", label: "Chữa bài tập", icon: CheckCircle2 },
] as const;
type Tab = (typeof TABS)[number]["id"];

export function LessonWorkspace({ userId, member, lesson, videos, files, mark, prevId, nextId }: Props) {
  const router = useRouter();
  const supabase = useRef(createClient()).current;
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const [tab, setTab] = useState<Tab>("lecture");
  const lectures = videos.filter((v) => v.kind === "lecture");
  const solutions = videos.filter((v) => v.kind === "solution");
  const [activeLecture, setActiveLecture] = useState(lectures[0]?.id ?? null);
  const [activeSolution, setActiveSolution] = useState(solutions[0]?.id ?? null);
  const [m, setM] = useState(mark);
  const [pending, start] = useTransition();

  const materials = files.filter((f) => f.kind === "material");
  const homework = files.filter((f) => f.kind === "homework");

  const setMark = (patch: Partial<typeof mark>) => start(async () => {
    const next = { ...m, ...patch };
    const { error } = await supabase.from("lesson_marks").upsert({ user_id: userId, lesson_id: lesson.id, ...next, updated_at: new Date().toISOString() });
    if (error) return void toast.error("Không lưu được");
    setM(next);
    if (patch.completed) toast.success("Đã đánh dấu hoàn thành");
    router.refresh();
  });

  const list = tab === "solution" ? solutions : lectures;
  const activeId = tab === "solution" ? activeSolution : activeLecture;
  const active = list.find((v) => v.id === activeId) ?? list[0] ?? null;

  const fileList = (title: string, items: WFile[], empty: string) => (
    <section>
      <h3 className="mb-2 text-sm font-semibold">{title}</h3>
      {items.length === 0 ? <p className="rounded-lg border border-dashed p-4 text-sm text-muted-foreground">{empty}</p> : (
        <ul className="divide-y rounded-lg border bg-card">
          {items.map((f) => (
            <li key={f.id} className="flex items-center gap-3 p-3">
              <span className="grid h-10 w-10 shrink-0 place-items-center rounded-lg bg-secondary text-[10px] font-bold uppercase">{f.file_ext}</span>
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-medium">{f.title}</p>
                <p className="text-xs text-muted-foreground">{formatBytes(f.file_size)}</p>
              </div>
              {["pdf", "png", "jpg", "jpeg", "webp", "txt"].includes(f.file_ext) && (
                <a href={`/api/lesson-files/${f.id}/download?inline=1`} target="_blank" rel="noopener noreferrer" className="inline-flex h-8 items-center gap-1 rounded-md border px-2.5 text-xs hover:bg-secondary"><Eye className="h-3.5 w-3.5" aria-hidden />Xem</a>
              )}
              <a href={`/api/lesson-files/${f.id}/download`} className="inline-flex h-8 items-center gap-1 rounded-md bg-primary px-2.5 text-xs text-primary-foreground hover:bg-primary/90"><Download className="h-3.5 w-3.5" aria-hidden />Tải</a>
            </li>
          ))}
        </ul>
      )}
    </section>
  );

  return (
    <div className="space-y-5">
      <div>
        <p className="text-xs font-medium uppercase tracking-wide text-primary">{lesson.className} · {lesson.chapterName}</p>
        <h1 className="mt-1 text-2xl font-semibold tracking-tight">{lesson.title}</h1>
        {lesson.dateLabel && <p className="mt-1 text-xs text-muted-foreground">Ngày học: {lesson.dateLabel}</p>}
      </div>

      {!member ? (
        <>
          <div className="grid aspect-video place-items-center rounded-xl bg-neutral-900 text-center text-white">
            <div><p className="text-lg font-semibold">Video đang bị khóa</p><p className="mt-1 text-sm text-white/70">Chờ quản trị viên duyệt tài khoản để xem bài giảng này.</p></div>
          </div>
          <LockedNotice />
        </>
      ) : (
        <>
          <div role="tablist" aria-label="Nội dung bài học" className="flex gap-1 overflow-x-auto border-b">
            {TABS.map(({ id, label, icon: Icon }) => (
              <button
                key={id} role="tab" aria-selected={tab === id} onClick={() => setTab(id)}
                className={cn("-mb-px flex shrink-0 items-center gap-2 border-b-2 px-4 py-2.5 text-sm font-medium", tab === id ? "border-primary text-primary" : "border-transparent text-muted-foreground hover:text-foreground")}
              >
                <Icon className="h-4 w-4" aria-hidden />{label}
                {id === "files" && files.length > 0 && <span className="rounded-full bg-secondary px-1.5 text-xs">{files.length}</span>}
                {id === "solution" && solutions.length > 0 && <span className="rounded-full bg-secondary px-1.5 text-xs">{solutions.length}</span>}
              </button>
            ))}
          </div>

          {tab === "files" ? (
            <div className="space-y-6">
              {fileList("Tài liệu bài giảng", materials, "Bài này chưa có tài liệu đính kèm.")}
              {fileList("Bài tập về nhà", homework, "Bài này chưa có bài tập về nhà.")}
            </div>
          ) : active && active.qualities.length > 0 ? (
            <div className="space-y-3">
              <VideoPlayer
                videoId={active.id} lessonId={lesson.id} userId={userId} qualities={active.qualities} title={active.title}
                initialPosition={active.progress?.last_position ?? 0} initialWatched={active.progress?.watched_seconds ?? 0}
                alreadyCompleted={active.progress?.completed ?? false} videoRef={videoRef}
              />
              {list.length > 1 && (
                <ul className="flex flex-wrap gap-2">
                  {list.map((v, i) => (
                    <li key={v.id}>
                      <button
                        onClick={() => (tab === "solution" ? setActiveSolution(v.id) : setActiveLecture(v.id))}
                        className={cn("rounded-lg border px-3 py-1.5 text-sm", v.id === active.id ? "border-primary bg-accent/60 font-medium" : "hover:bg-secondary")}
                      >
                        Phần {i + 1}{v.duration_seconds ? ` · ${formatDuration(v.duration_seconds)}` : ""}
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          ) : (
            <div className="grid aspect-video place-items-center rounded-xl border border-dashed bg-card text-center text-sm text-muted-foreground">
              {tab === "solution" ? "Chưa có video chữa bài tập cho bài này." : "Bài này chưa có video bài giảng."}
            </div>
          )}

          <div className="flex flex-wrap items-center gap-2 border-t pt-4">
            <Button size="sm" variant={m.completed ? "mint" : "outline"} loading={pending} onClick={() => setMark({ completed: !m.completed })}>
              <CheckCircle2 className="h-4 w-4" aria-hidden />{m.completed ? "Đã hoàn thành" : "Đánh dấu hoàn thành"}
            </Button>
            <Button size="sm" variant={m.needs_review ? "default" : "outline"} loading={pending} onClick={() => setMark({ needs_review: !m.needs_review })}>
              <Flag className="h-4 w-4" aria-hidden />{m.needs_review ? "Đang cần ôn lại" : "Cần ôn lại"}
            </Button>
          </div>
        </>
      )}

      {lesson.description && (
        <section className="rounded-lg border bg-card p-4">
          <h2 className="text-sm font-semibold">Mô tả bài học</h2>
          <p className="mt-1 whitespace-pre-wrap text-sm text-muted-foreground">{lesson.description}</p>
        </section>
      )}

      <nav aria-label="Chuyển bài" className="flex justify-between gap-3">
        {prevId ? <Link href={`/learn/${prevId}`} className="inline-flex items-center gap-1 rounded-md border bg-card px-3 py-2 text-sm hover:bg-secondary"><ChevronLeft className="h-4 w-4" aria-hidden />Bài trước</Link> : <span />}
        {nextId ? <Link href={`/learn/${nextId}`} className="inline-flex items-center gap-1 rounded-md bg-primary px-3 py-2 text-sm text-primary-foreground hover:bg-primary/90">Bài tiếp theo<ChevronRight className="h-4 w-4" aria-hidden /></Link> : <span />}
      </nav>

    </div>
  );
}
