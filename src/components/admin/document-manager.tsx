"use client";

import { useState } from "react";
import { Eye, EyeOff, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { formatBytes, formatDate } from "@/lib/utils";
import { createCategoryAction, deleteCategoryAction, deleteDocumentAction, setDocumentPublishedAction } from "@/app/(app)/admin/actions";
import { useAct } from "./use-act";

export type AdminDoc = {
  id: string; title: string; file_ext: string; file_size: number; is_published: boolean; download_count: number; created_at: string;
  subject_name: string | null; exam_name: string | null; uploader_name: string | null;
};
export type Category = { id: string; kind: "subject" | "exam"; name: string };

function CategoryBox({ title, kind, items }: { title: string; kind: "subject" | "exam"; items: Category[] }) {
  const { act, pending } = useAct();
  const [name, setName] = useState("");
  return (
    <div className="rounded-xl border bg-card p-4 shadow-soft">
      <h3 className="text-sm font-semibold">{title}</h3>
      <ul className="mt-2 flex flex-wrap gap-2">
        {items.map((c) => (
          <li key={c.id} className="flex items-center gap-1.5 rounded-full border bg-background px-3 py-1 text-sm">
            {c.name}
            <button aria-label={`Xóa ${c.name}`} disabled={pending} onClick={() => { if (confirm(`Xóa “${c.name}”? Các tài liệu đã gắn sẽ không còn thuộc mục này.`)) act(() => deleteCategoryAction(c.id), "Đã xóa"); }}><Trash2 className="h-3 w-3 text-destructive" /></button>
          </li>
        ))}
        {items.length === 0 && <li className="text-sm text-muted-foreground">Chưa có.</li>}
      </ul>
      <form className="mt-3 flex gap-2" onSubmit={(e) => { e.preventDefault(); const n = name.trim(); if (n) act(() => createCategoryAction(kind, n), "Đã thêm", () => setName("")); }}>
        <Input value={name} onChange={(e) => setName(e.target.value)} placeholder={kind === "exam" ? "Thêm kỳ thi, ví dụ: ĐGNL" : "Thêm môn, ví dụ: Công nghệ"} aria-label={title} className="h-9" maxLength={80} />
        <Button type="submit" size="sm" disabled={pending || !name.trim()}>Thêm</Button>
      </form>
    </div>
  );
}

export function DocumentManager({ docs, categories }: { docs: AdminDoc[]; categories: Category[] }) {
  const { act, pending } = useAct();
  return (
    <div className="space-y-6">
      <div className="grid gap-4 md:grid-cols-2">
        <CategoryBox title="Kỳ thi" kind="exam" items={categories.filter((c) => c.kind === "exam")} />
        <CategoryBox title="Môn học" kind="subject" items={categories.filter((c) => c.kind === "subject")} />
      </div>

      <section className="overflow-x-auto rounded-xl border bg-card shadow-soft">
        {docs.length === 0 ? <p className="p-8 text-center text-sm text-muted-foreground">Chưa có tài liệu nào.</p> : (
          <table className="w-full text-sm">
            <thead className="bg-secondary/60 text-left text-xs uppercase tracking-wide text-muted-foreground"><tr><th className="px-4 py-2.5">Tài liệu</th><th className="px-4 py-2.5">Phân loại</th><th className="px-4 py-2.5">Người đăng</th><th className="px-4 py-2.5">Tải</th><th className="px-4 py-2.5">Thao tác</th></tr></thead>
            <tbody className="divide-y">
              {docs.map((d) => (
                <tr key={d.id}>
                  <td className="px-4 py-3"><p className="font-medium">{d.title}</p><p className="text-xs text-muted-foreground">.{d.file_ext} · {formatBytes(d.file_size)} · {formatDate(d.created_at)}{!d.is_published && " · đang ẩn"}</p></td>
                  <td className="px-4 py-3 text-xs">{[d.exam_name, d.subject_name].filter(Boolean).join(" · ") || "—"}</td>
                  <td className="px-4 py-3 text-xs">{d.uploader_name ?? "—"}</td>
                  <td className="px-4 py-3 text-xs tabular-nums">{d.download_count}</td>
                  <td className="px-4 py-3">
                    <div className="flex gap-1">
                      <Button size="sm" variant="outline" disabled={pending} onClick={() => act(() => setDocumentPublishedAction(d.id, !d.is_published), d.is_published ? "Đã ẩn" : "Đã hiện")}>{d.is_published ? <><EyeOff className="h-3.5 w-3.5" aria-hidden />Ẩn</> : <><Eye className="h-3.5 w-3.5" aria-hidden />Hiện</>}</Button>
                      <Button size="sm" variant="ghost" disabled={pending} aria-label="Xóa tài liệu" onClick={() => { if (confirm(`Xóa tài liệu “${d.title}”?`)) act(() => deleteDocumentAction(d.id), "Đã xóa"); }}><Trash2 className="h-4 w-4 text-destructive" /></Button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </section>
    </div>
  );
}
