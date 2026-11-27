"use client";

import { useState } from "react";
import { ArrowDown, ArrowUp, FileText, PlayCircle, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input, Label, Select, Textarea } from "@/components/ui/input";
import { formatBytes, formatDuration } from "@/lib/utils";
import {
  addLessonFileAction, addLessonVideoAction, addRenditionAction, deleteMediaAction, deleteRenditionAction, renameMediaAction, reorderAction, setLessonPublishedAction, updateLessonAction,
} from "@/app/(app)/admin/actions";
import { MediaUploader } from "./media-uploader";
import { useAct } from "./use-act";

type Media = { id: string; kind: string; title: string; file_size: number; duration_seconds?: number | null; file_ext?: string };
type Rendition = { id: string; video_id: string; label: string; file_size: number };
const LABELS = ["240p", "360p", "480p", "720p", "1080p"];

function RenditionBox({ videoId, items }: { videoId: string; items: Rendition[] }) {
  const { act, pending } = useAct();
  const [label, setLabel] = useState("480p");
  const free = LABELS.filter((l) => !items.some((r) => r.label === l));
  return (
    <div className="ml-9 mt-2 rounded-md bg-secondary/50 p-2.5 text-xs">
      <p className="font-medium">Chất lượng hình ảnh khác (file bạn tải lên là bản gốc, chất lượng cao nhất)</p>
      {items.length > 0 && (
        <ul className="mt-1.5 flex flex-wrap gap-2">
          {items.map((r) => (
            <li key={r.id} className="flex items-center gap-1.5 rounded-full border bg-card px-2.5 py-1">
              {r.label} · {formatBytes(r.file_size)}
              <button aria-label={`Xóa bản ${r.label}`} disabled={pending} onClick={() => { if (confirm(`Xóa bản ${r.label}?`)) act(() => deleteRenditionAction(r.id), "Đã xóa"); }}><Trash2 className="h-3 w-3 text-destructive" /></button>
            </li>
          ))}
        </ul>
      )}
      {free.length > 0 && (
        <div className="mt-2 grid gap-2 sm:grid-cols-[130px_1fr]">
          <Select aria-label="Độ phân giải" value={free.includes(label) ? label : free[0]} onChange={(e) => setLabel(e.target.value)} className="h-9 text-sm">
            {free.map((l) => <option key={l} value={l}>{l}</option>)}
          </Select>
          <MediaUploader kind="video" multiple={false} label="Tải bản chất lượng thấp hơn" hint="Xuất sẵn video ở độ phân giải này, rồi"
            onUploaded={(u) => addRenditionAction({ videoId, label: free.includes(label) ? label : free[0], path: u.path, fileName: u.fileName, mimeType: u.mimeType })} />
        </div>
      )}
    </div>
  );
}

type Props = {
  lesson: { id: string; title: string; description: string; lesson_date: string; is_published: boolean };
  videos: Media[]; files: Media[]; renditions: Rendition[];
};

function MediaList({ table, items, icon, renditions = [] }: { table: "lesson_videos" | "lesson_files"; items: Media[]; icon: "video" | "file"; renditions?: Rendition[] }) {
  const { act, pending } = useAct();
  const [edit, setEdit] = useState<{ id: string; title: string } | null>(null);
  const swap = (i: number, d: -1 | 1) => {
    const ids = items.map((x) => x.id); const j = i + d;
    if (j < 0 || j >= ids.length) return;
    [ids[i], ids[j]] = [ids[j], ids[i]];
    act(() => reorderAction(table, ids));
  };
  if (items.length === 0) return <p className="text-sm text-muted-foreground">Chưa có.</p>;
  return (
    <ul className="divide-y rounded-lg border bg-card">
      {items.map((m, i) => (
        <li key={m.id} className="p-2.5">
         <div className="flex items-center gap-2">
          <span className="flex flex-col">
            <button aria-label="Lên" disabled={i === 0 || pending} onClick={() => swap(i, -1)} className="rounded p-0.5 hover:bg-secondary disabled:opacity-25"><ArrowUp className="h-3.5 w-3.5" /></button>
            <button aria-label="Xuống" disabled={i === items.length - 1 || pending} onClick={() => swap(i, 1)} className="rounded p-0.5 hover:bg-secondary disabled:opacity-25"><ArrowDown className="h-3.5 w-3.5" /></button>
          </span>
          {icon === "video" ? <PlayCircle className="h-5 w-5 shrink-0 text-primary" aria-hidden /> : <FileText className="h-5 w-5 shrink-0 text-primary" aria-hidden />}
          {edit?.id === m.id ? (
            <form className="flex flex-1 gap-2" onSubmit={(e) => { e.preventDefault(); act(() => renameMediaAction(table, m.id, edit.title), "Đã đổi tên", () => setEdit(null)); }}>
              <Input value={edit.title} onChange={(e) => setEdit({ id: m.id, title: e.target.value })} aria-label="Tiêu đề" className="h-8" autoFocus maxLength={200} />
              <Button type="submit" size="sm">Lưu</Button><Button type="button" size="sm" variant="ghost" onClick={() => setEdit(null)}>Hủy</Button>
            </form>
          ) : (
            <>
              <button className="min-w-0 flex-1 text-left" onClick={() => setEdit({ id: m.id, title: m.title })} title="Bấm để đổi tên">
                <span className="block truncate text-sm font-medium">{m.title}</span>
                <span className="block text-xs text-muted-foreground">{formatBytes(m.file_size)}{m.duration_seconds ? ` · ${formatDuration(m.duration_seconds)}` : ""}{m.file_ext ? ` · .${m.file_ext}` : ""}</span>
              </button>
              <button aria-label="Xóa" disabled={pending} onClick={() => { if (confirm(`Xóa “${m.title}”? File sẽ bị xóa vĩnh viễn.`)) act(() => deleteMediaAction(table, m.id), "Đã xóa"); }} className="rounded p-1.5 hover:bg-secondary"><Trash2 className="h-4 w-4 text-destructive" /></button>
            </>
          )}
         </div>
         {icon === "video" && edit?.id !== m.id && <RenditionBox videoId={m.id} items={renditions.filter((r) => r.video_id === m.id)} />}
        </li>
      ))}
    </ul>
  );
}

export function LessonEditor({ lesson, videos, files, renditions }: Props) {
  const { act, pending } = useAct();
  const [title, setTitle] = useState(lesson.title);
  const [description, setDescription] = useState(lesson.description);
  const [date, setDate] = useState(lesson.lesson_date);

  const section = (heading: string, hint: string, children: React.ReactNode) => (
    <section className="space-y-3 rounded-xl border bg-card p-5 shadow-soft">
      <div><h2 className="font-semibold">{heading}</h2><p className="text-xs text-muted-foreground">{hint}</p></div>
      {children}
    </section>
  );

  const vids = (k: "lecture" | "solution") => videos.filter((v) => v.kind === k);
  const fls = (k: "material" | "homework") => files.filter((f) => f.kind === k);
  const lessonId = lesson.id;

  return (
    <div className="space-y-6">
      <section className="space-y-4 rounded-xl border bg-card p-5 shadow-soft">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="font-semibold">Thông tin bài giảng</h2>
          <div className="flex items-center gap-2">
            <span className={`rounded-full px-2.5 py-0.5 text-xs ${lesson.is_published ? "bg-accent text-accent-foreground" : "bg-amber-100 text-amber-900"}`}>{lesson.is_published ? "Đang công khai" : "Nháp (học viên chưa thấy)"}</span>
            <Button size="sm" variant={lesson.is_published ? "outline" : "mint"} disabled={pending} onClick={() => act(() => setLessonPublishedAction(lessonId, !lesson.is_published), lesson.is_published ? "Đã chuyển về nháp" : "Đã công khai bài giảng")}>{lesson.is_published ? "Chuyển về nháp" : "Công khai bài giảng"}</Button>
          </div>
        </div>
        <form className="space-y-3" onSubmit={(e) => { e.preventDefault(); act(() => updateLessonAction(lessonId, { title, description, lesson_date: date || null }), "Đã lưu"); }}>
          <div><Label htmlFor="lt">Tên bài giảng</Label><Input id="lt" value={title} onChange={(e) => setTitle(e.target.value)} className="mt-1.5" maxLength={200} /></div>
          <div className="grid gap-3 sm:grid-cols-[1fr_200px]">
            <div><Label htmlFor="ld">Mô tả</Label><Textarea id="ld" value={description} onChange={(e) => setDescription(e.target.value)} className="mt-1.5" maxLength={4000} /></div>
            <div><Label htmlFor="ldate">Ngày học</Label><Input id="ldate" type="date" value={date} onChange={(e) => setDate(e.target.value)} className="mt-1.5" /></div>
          </div>
          <Button type="submit" disabled={pending || !title.trim()}>Lưu thông tin</Button>
        </form>
      </section>

      {section("Video bài giảng", "Có thể đăng nhiều phần; thứ tự hiển thị theo danh sách bên dưới (MP4 hoặc WebM).", <>
        <MediaList table="lesson_videos" items={vids("lecture")} icon="video" renditions={renditions} />
        <MediaUploader kind="video" label="Tải video bài giảng" onUploaded={(u) => addLessonVideoAction({ lessonId, kind: "lecture", path: u.path, fileName: u.fileName, mimeType: u.mimeType, title: u.title, duration: u.duration })} onDone={() => undefined} />
      </>)}

      {section("Tài liệu bài giảng", "Slide, lý thuyết, tóm tắt… học viên được duyệt xem và tải về.", <>
        <MediaList table="lesson_files" items={fls("material")} icon="file" />
        <MediaUploader kind="lessonfile" label="Tải tài liệu" onUploaded={(u) => addLessonFileAction({ lessonId, kind: "material", path: u.path, fileName: u.fileName, mimeType: u.mimeType, title: u.title })} />
      </>)}

      {section("Bài tập về nhà", "Đề bài để học viên làm sau buổi học.", <>
        <MediaList table="lesson_files" items={fls("homework")} icon="file" />
        <MediaUploader kind="lessonfile" label="Tải bài tập về nhà" onUploaded={(u) => addLessonFileAction({ lessonId, kind: "homework", path: u.path, fileName: u.fileName, mimeType: u.mimeType, title: u.title })} />
      </>)}

      {section("Video chữa bài tập", "Video hướng dẫn giải bài tập về nhà của bài này.", <>
        <MediaList table="lesson_videos" items={vids("solution")} icon="video" renditions={renditions} />
        <MediaUploader kind="video" label="Tải video chữa bài" onUploaded={(u) => addLessonVideoAction({ lessonId, kind: "solution", path: u.path, fileName: u.fileName, mimeType: u.mimeType, title: u.title, duration: u.duration })} />
      </>)}
    </div>
  );
}
