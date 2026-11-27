"use client";

import { useState } from "react";
import { Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input, Label, Textarea } from "@/components/ui/input";
import { formatDate } from "@/lib/utils";
import { createAnnouncementAction, createCountdownAction, deleteAnnouncementAction, deleteCountdownAction } from "@/app/(app)/admin/actions";
import { useAct } from "./use-act";

type A = { id: string; title: string; body: string; is_pinned: boolean; created_at: string };
type C = { id: string; label: string; target_at: string };

export function AnnouncementManager({ announcements, countdowns }: { announcements: A[]; countdowns: C[] }) {
  const { act, pending } = useAct();
  const [title, setTitle] = useState(""); const [body, setBody] = useState(""); const [pin, setPin] = useState(false);
  const [label, setLabel] = useState(""); const [at, setAt] = useState("");

  return (
    <div className="grid gap-6 lg:grid-cols-2">
      <div className="space-y-4">
        <h2 className="font-semibold">Thông báo</h2>
        <form className="space-y-3 rounded-xl border bg-card p-4 shadow-soft" onSubmit={(e) => { e.preventDefault(); act(() => createAnnouncementAction({ title, body, is_pinned: pin }), "Đã đăng thông báo", () => { setTitle(""); setBody(""); setPin(false); }); }}>
          <div><Label htmlFor="at">Tiêu đề</Label><Input id="at" value={title} onChange={(e) => setTitle(e.target.value)} className="mt-1.5" maxLength={200} /></div>
          <div><Label htmlFor="ab">Nội dung</Label><Textarea id="ab" value={body} onChange={(e) => setBody(e.target.value)} className="mt-1.5" maxLength={5000} /></div>
          <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={pin} onChange={(e) => setPin(e.target.checked)} />Ghim lên đầu</label>
          <Button type="submit" disabled={pending || !title.trim() || !body.trim()}>Đăng thông báo</Button>
        </form>
        <ul className="space-y-2">
          {announcements.map((a) => (
            <li key={a.id} className="flex items-start gap-3 rounded-lg border bg-card p-3">
              <div className="min-w-0 flex-1"><p className="text-sm font-medium">{a.is_pinned && "★ "}{a.title}</p><p className="line-clamp-2 text-xs text-muted-foreground">{a.body}</p><p className="mt-1 text-[11px] text-muted-foreground">{formatDate(a.created_at)}</p></div>
              <button aria-label="Xóa thông báo" disabled={pending} onClick={() => { if (confirm("Xóa thông báo này?")) act(() => deleteAnnouncementAction(a.id), "Đã xóa"); }}><Trash2 className="h-4 w-4 text-destructive" /></button>
            </li>
          ))}
        </ul>
      </div>

      <div className="space-y-4">
        <h2 className="font-semibold">Đếm ngược kỳ thi</h2>
        <p className="-mt-2 text-xs text-muted-foreground">Hiển thị trên trang chủ của mọi học viên cho tới khi tới giờ.</p>
        <form className="space-y-3 rounded-xl border bg-card p-4 shadow-soft" onSubmit={(e) => { e.preventDefault(); act(() => createCountdownAction({ label, target_at: new Date(at).toISOString() }), "Đã tạo đếm ngược", () => { setLabel(""); setAt(""); }); }}>
          <div><Label htmlFor="cl">Tên kỳ thi</Label><Input id="cl" value={label} onChange={(e) => setLabel(e.target.value)} placeholder="Thi học kỳ 1" className="mt-1.5" maxLength={120} /></div>
          <div><Label htmlFor="ca">Ngày giờ thi</Label><Input id="ca" type="datetime-local" value={at} onChange={(e) => setAt(e.target.value)} className="mt-1.5" /></div>
          <Button type="submit" disabled={pending || !label.trim() || !at}>Thêm đếm ngược</Button>
        </form>
        <ul className="space-y-2">
          {countdowns.map((c) => (
            <li key={c.id} className="flex items-center gap-3 rounded-lg border bg-card p-3">
              <div className="min-w-0 flex-1"><p className="text-sm font-medium">{c.label}</p><p className="text-xs text-muted-foreground">{new Intl.DateTimeFormat("vi-VN", { dateStyle: "full", timeStyle: "short" }).format(new Date(c.target_at))}{new Date(c.target_at) < new Date() && " · đã qua"}</p></div>
              <button aria-label="Xóa" disabled={pending} onClick={() => act(() => deleteCountdownAction(c.id), "Đã xóa")}><Trash2 className="h-4 w-4 text-destructive" /></button>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}
