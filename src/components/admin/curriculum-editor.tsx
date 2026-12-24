"use client";

import Link from "next/link";
import { useState } from "react";
import { ArrowDown, ArrowUp, Eye, EyeOff, Pencil, Plus, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input, Select } from "@/components/ui/input";
import { cn } from "@/lib/utils";
import {
  createChapterAction, createClassAction, createLessonAction, deleteChapterAction, deleteClassAction, deleteLessonAction,
  moveLessonAction, renameChapterAction, reorderAction, setLessonPublishedAction, updateClassAction,
} from "@/app/(app)/admin/actions";
import { useAct } from "./use-act";

type Lesson = { id: string; title: string; is_published: boolean };
type Chapter = { id: string; name: string; lessons: Lesson[] };
export type EditorClass = { id: string; name: string; description: string | null; is_published: boolean; is_locked: boolean; chapters: Chapter[] };

function move<T extends { id: string }>(list: T[], id: string, dir: -1 | 1): string[] | null {
  const i = list.findIndex((x) => x.id === id);
  const j = i + dir;
  if (i < 0 || j < 0 || j >= list.length) return null;
  const ids = list.map((x) => x.id);
  [ids[i], ids[j]] = [ids[j], ids[i]];
  return ids;
}

function Arrows({ onUp, onDown, first, last, disabled }: { onUp: () => void; onDown: () => void; first: boolean; last: boolean; disabled: boolean }) {
  return (
    <span className="flex flex-col">
      <button type="button" aria-label="Lên" disabled={first || disabled} onClick={onUp} className="rounded p-0.5 hover:bg-secondary disabled:opacity-25"><ArrowUp className="h-3.5 w-3.5" /></button>
      <button type="button" aria-label="Xuống" disabled={last || disabled} onClick={onDown} className="rounded p-0.5 hover:bg-secondary disabled:opacity-25"><ArrowDown className="h-3.5 w-3.5" /></button>
    </span>
  );
}

export function CurriculumEditor({ classes, current }: { classes: { id: string; name: string; is_published: boolean; is_locked: boolean }[]; current: EditorClass | null }) {
  const { act, pending } = useAct();
  const [newClass, setNewClass] = useState("");
  const [newChapter, setNewChapter] = useState("");
  const [newLesson, setNewLesson] = useState<Record<string, string>>({});
  const [editChapter, setEditChapter] = useState<{ id: string; name: string } | null>(null);
  const [editClass, setEditClass] = useState<{ name: string; description: string } | null>(null);

  return (
    <div className="space-y-6">
      <section aria-label="Danh sách lớp" className="flex flex-wrap items-center gap-2">
        {classes.map((c) => (
          <Link key={c.id} href={`/admin/curriculum?class=${c.id}`} className={cn("rounded-full border px-4 py-1.5 text-sm", current?.id === c.id ? "border-primary bg-primary text-primary-foreground" : "bg-card hover:bg-secondary", !c.is_published && "opacity-60")}>
            {c.is_locked && "🔒 "}{c.name}{!c.is_published && " (ẩn)"}
          </Link>
        ))}
        <form className="flex gap-2" onSubmit={(e) => { e.preventDefault(); const n = newClass.trim(); if (n) act(() => createClassAction({ name: n }), "Đã tạo lớp", () => setNewClass("")); }}>
          <Input value={newClass} onChange={(e) => setNewClass(e.target.value)} placeholder="Thêm lớp mới, ví dụ: Lớp 12" aria-label="Tên lớp mới" className="h-9 w-52" maxLength={120} />
          <Button type="submit" size="sm" disabled={pending || !newClass.trim()}><Plus className="h-4 w-4" aria-hidden />Thêm</Button>
        </form>
      </section>

      {classes.length > 1 && current && (
        <div className="flex items-center gap-2 text-xs text-muted-foreground">
          Thứ tự lớp:
          <Button size="sm" variant="outline" disabled={pending} onClick={() => { const ids = move(classes, current.id, -1); if (ids) act(() => reorderAction("classes", ids)); }}><ArrowUp className="h-3.5 w-3.5" aria-hidden />Lên</Button>
          <Button size="sm" variant="outline" disabled={pending} onClick={() => { const ids = move(classes, current.id, 1); if (ids) act(() => reorderAction("classes", ids)); }}><ArrowDown className="h-3.5 w-3.5" aria-hidden />Xuống</Button>
        </div>
      )}

      {!current ? (
        <p className="rounded-xl border border-dashed bg-card p-10 text-center text-sm text-muted-foreground">{classes.length === 0 ? "Chưa có lớp nào. Hãy tạo lớp đầu tiên ở phía trên." : "Chọn một lớp để quản lý chương và bài giảng."}</p>
      ) : (
        <>
          <section className="flex flex-wrap items-center gap-3 rounded-xl border bg-card p-4 shadow-soft">
            {editClass ? (
              <form className="flex flex-1 flex-wrap gap-2" onSubmit={(e) => { e.preventDefault(); act(() => updateClassAction(current.id, { name: editClass.name, description: editClass.description }), "Đã lưu", () => setEditClass(null)); }}>
                <Input value={editClass.name} onChange={(e) => setEditClass({ ...editClass, name: e.target.value })} aria-label="Tên lớp" className="w-48" maxLength={120} />
                <Input value={editClass.description} onChange={(e) => setEditClass({ ...editClass, description: e.target.value })} aria-label="Mô tả" placeholder="Mô tả ngắn (không bắt buộc)" className="min-w-[200px] flex-1" maxLength={1000} />
                <Button type="submit" size="sm" disabled={pending}>Lưu</Button><Button type="button" size="sm" variant="ghost" onClick={() => setEditClass(null)}>Hủy</Button>
              </form>
            ) : (
              <>
                <div className="min-w-0 flex-1"><h2 className="font-semibold">{current.name}</h2>{current.description && <p className="text-sm text-muted-foreground">{current.description}</p>}</div>
                <Button size="sm" variant="outline" onClick={() => setEditClass({ name: current.name, description: current.description ?? "" })}><Pencil className="h-3.5 w-3.5" aria-hidden />Sửa</Button>
                <Button size="sm" variant="outline" disabled={pending} onClick={() => act(() => updateClassAction(current.id, { name: current.name, description: current.description ?? "", is_locked: !current.is_locked }), current.is_locked ? "Đã mở khóa khóa học" : "Đã khóa khóa học. Học viên cần gửi yêu cầu để xem.")}>
                  {current.is_locked ? "🔓 Mở khóa" : "🔒 Khóa khóa học"}
                </Button>
                <Button size="sm" variant="outline" disabled={pending} onClick={() => act(() => updateClassAction(current.id, { name: current.name, description: current.description ?? "", is_published: !current.is_published }), current.is_published ? "Đã ẩn lớp" : "Đã hiển thị lớp")}>
                  {current.is_published ? <><EyeOff className="h-3.5 w-3.5" aria-hidden />Ẩn lớp</> : <><Eye className="h-3.5 w-3.5" aria-hidden />Hiện lớp</>}
                </Button>
                <Button size="sm" variant="ghost" disabled={pending} onClick={() => { if (confirm(`Xóa lớp “${current.name}” cùng toàn bộ chương, bài giảng, video và tệp bên trong? Không thể hoàn tác.`)) act(() => deleteClassAction(current.id), "Đã xóa lớp"); }}><Trash2 className="h-3.5 w-3.5 text-destructive" aria-hidden /></Button>
              </>
            )}
          </section>

          <div className="space-y-5">
            {current.chapters.map((ch, ci) => (
              <section key={ch.id} className="overflow-hidden rounded-xl border bg-card shadow-soft">
                <header className="flex items-center gap-2 border-b bg-secondary/60 px-3 py-2.5">
                  <Arrows disabled={pending} first={ci === 0} last={ci === current.chapters.length - 1}
                    onUp={() => { const ids = move(current.chapters, ch.id, -1); if (ids) act(() => reorderAction("chapters", ids)); }}
                    onDown={() => { const ids = move(current.chapters, ch.id, 1); if (ids) act(() => reorderAction("chapters", ids)); }} />
                  {editChapter?.id === ch.id ? (
                    <form className="flex flex-1 gap-2" onSubmit={(e) => { e.preventDefault(); act(() => renameChapterAction(ch.id, { name: editChapter.name }), "Đã đổi tên", () => setEditChapter(null)); }}>
                      <Input value={editChapter.name} onChange={(e) => setEditChapter({ id: ch.id, name: e.target.value })} aria-label="Tên chương" className="h-8" autoFocus maxLength={200} />
                      <Button type="submit" size="sm">Lưu</Button><Button type="button" size="sm" variant="ghost" onClick={() => setEditChapter(null)}>Hủy</Button>
                    </form>
                  ) : (
                    <>
                      <h3 className="flex-1 text-sm font-semibold"><span className="mr-2 text-muted-foreground">Chương {ci + 1}.</span>{ch.name}</h3>
                      <button aria-label="Đổi tên chương" onClick={() => setEditChapter({ id: ch.id, name: ch.name })} className="rounded p-1.5 hover:bg-secondary"><Pencil className="h-3.5 w-3.5" /></button>
                      <button aria-label="Xóa chương" disabled={pending} onClick={() => { if (confirm(`Xóa chương “${ch.name}” và mọi bài giảng bên trong?`)) act(() => deleteChapterAction(ch.id), "Đã xóa chương"); }} className="rounded p-1.5 hover:bg-secondary"><Trash2 className="h-3.5 w-3.5 text-destructive" /></button>
                    </>
                  )}
                </header>

                {ch.lessons.length === 0 ? <p className="px-4 py-3 text-sm text-muted-foreground">Chưa có bài giảng.</p> : (
                  <ol className="divide-y">
                    {ch.lessons.map((l, li) => (
                      <li key={l.id} className="flex flex-wrap items-center gap-2 px-3 py-2">
                        <Arrows disabled={pending} first={li === 0} last={li === ch.lessons.length - 1}
                          onUp={() => { const ids = move(ch.lessons, l.id, -1); if (ids) act(() => reorderAction("lessons", ids)); }}
                          onDown={() => { const ids = move(ch.lessons, l.id, 1); if (ids) act(() => reorderAction("lessons", ids)); }} />
                        <span className="w-6 text-center text-xs font-semibold tabular-nums text-muted-foreground">{li + 1}</span>
                        <Link href={`/admin/lessons/${l.id}`} className="min-w-0 flex-1 truncate text-sm font-medium hover:text-primary">{l.title}</Link>
                        <span className={cn("rounded-full px-2 py-0.5 text-xs", l.is_published ? "bg-accent text-accent-foreground" : "bg-amber-100 text-amber-900")}>{l.is_published ? "Công khai" : "Nháp"}</span>
                        {current.chapters.length > 1 && (
                          <Select aria-label="Chuyển sang chương khác" value="" disabled={pending} className="h-8 w-36 text-xs" onChange={(e) => { if (e.target.value) act(() => moveLessonAction(l.id, e.target.value), "Đã chuyển bài"); }}>
                            <option value="">Chuyển sang…</option>
                            {current.chapters.filter((x) => x.id !== ch.id).map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}
                          </Select>
                        )}
                        <Button size="sm" variant="outline" disabled={pending} onClick={() => act(() => setLessonPublishedAction(l.id, !l.is_published), l.is_published ? "Đã chuyển về nháp" : "Đã công khai")}>{l.is_published ? "Ẩn" : "Công khai"}</Button>
                        <Link href={`/admin/lessons/${l.id}`} className="inline-flex h-8 items-center rounded-md bg-primary px-3 text-xs text-primary-foreground hover:bg-primary/90">Soạn bài</Link>
                        <button aria-label="Xóa bài giảng" disabled={pending} onClick={() => { if (confirm(`Xóa bài “${l.title}” cùng video và tệp đính kèm?`)) act(() => deleteLessonAction(l.id), "Đã xóa bài"); }} className="rounded p-1.5 hover:bg-secondary"><Trash2 className="h-3.5 w-3.5 text-destructive" /></button>
                      </li>
                    ))}
                  </ol>
                )}
                <form className="flex gap-2 border-t bg-background/50 p-3" onSubmit={(e) => { e.preventDefault(); const t = (newLesson[ch.id] ?? "").trim(); if (t) act(() => createLessonAction(ch.id, { title: t }), "Đã thêm bài (đang ở dạng nháp)", () => setNewLesson((s) => ({ ...s, [ch.id]: "" }))); }}>
                  <Input value={newLesson[ch.id] ?? ""} onChange={(e) => setNewLesson((s) => ({ ...s, [ch.id]: e.target.value }))} placeholder="Tên bài giảng mới…" aria-label={`Bài giảng mới trong ${ch.name}`} className="h-9" maxLength={200} />
                  <Button type="submit" size="sm" variant="outline" disabled={pending || !(newLesson[ch.id] ?? "").trim()}><Plus className="h-4 w-4" aria-hidden />Thêm bài</Button>
                </form>
              </section>
            ))}

            <form className="flex gap-2" onSubmit={(e) => { e.preventDefault(); const n = newChapter.trim(); if (n) act(() => createChapterAction(current.id, { name: n }), "Đã thêm chương", () => setNewChapter("")); }}>
              <Input value={newChapter} onChange={(e) => setNewChapter(e.target.value)} placeholder="Tên chương mới, ví dụ: Chương 1: Hàm số" aria-label="Tên chương mới" maxLength={200} />
              <Button type="submit" disabled={pending || !newChapter.trim()}><Plus className="h-4 w-4" aria-hidden />Thêm chương</Button>
            </form>
          </div>
        </>
      )}
    </div>
  );
}
