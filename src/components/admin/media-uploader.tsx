"use client";

import { useRef, useState } from "react";
import { UploadCloud, X } from "lucide-react";
import { toast } from "sonner";
import { validateDocumentFile, validateVideoFile } from "@/lib/files";
import { initUpload, putWithProgress, readVideoDuration } from "@/lib/upload-client";
import { cn, formatBytes } from "@/lib/utils";
import type { ActionResult } from "@/lib/types";

export type Uploaded = { path: string; fileName: string; mimeType: string; title: string; duration: number | null };
type Item = { id: string; name: string; size: number; pct: number; state: "up" | "save" | "done" | "error"; error?: string };

type Props = {
  kind: "video" | "lessonfile" | "document";
  label: string;
  hint?: string;
  multiple?: boolean;
  /** Lưu bản ghi sau khi file đã lên storage. Trả lỗi thì file bị server xóa. */
  onUploaded: (u: Uploaded) => Promise<ActionResult>;
  onDone?: () => void;
  disabled?: boolean;
};

const ACCEPT = { video: ".mp4,.webm", lessonfile: ".pdf,.doc,.docx,.ppt,.pptx,.xls,.xlsx,.txt,.zip,.png,.jpg,.jpeg,.webp", document: ".pdf,.doc,.docx,.ppt,.pptx,.xls,.xlsx,.txt,.zip,.png,.jpg,.jpeg,.webp" };

export function MediaUploader({ kind, label, hint, multiple = true, onUploaded, onDone, disabled }: Props) {
  const input = useRef<HTMLInputElement>(null);
  const aborts = useRef(new Map<string, AbortController>());
  const [items, setItems] = useState<Item[]>([]);
  const [drag, setDrag] = useState(false);

  const patch = (id: string, p: Partial<Item>) => setItems((l) => l.map((i) => (i.id === id ? { ...i, ...p } : i)));

  const run = async (file: File) => {
    const id = crypto.randomUUID();
    const err = kind === "video" ? validateVideoFile(file) : validateDocumentFile(file);
    if (err) return void toast.error(`${file.name}: ${err}`);
    setItems((l) => [...l, { id, name: file.name, size: file.size, pct: 0, state: "up" }]);
    const ac = new AbortController(); aborts.current.set(id, ac);
    try {
      const duration = kind === "video" ? await readVideoDuration(file) : null;
      const init = await initUpload(kind, file);
      await putWithProgress(init.signedUrl, file, (pct) => patch(id, { pct }), ac.signal);
      patch(id, { state: "save", pct: 100 });
      const r = await onUploaded({ path: init.path, fileName: file.name, mimeType: file.type, title: file.name.replace(/\.[^.]+$/, ""), duration });
      if (!r.ok) throw new Error(r.error);
      patch(id, { state: "done" });
    } catch (e) {
      if (e instanceof DOMException && e.name === "AbortError") setItems((l) => l.filter((i) => i.id !== id));
      else patch(id, { state: "error", error: e instanceof Error ? e.message : "Lỗi tải lên" });
    } finally {
      aborts.current.delete(id);
    }
  };

  const start = async (files: FileList | File[]) => {
    const list = Array.from(files).sort((a, b) => a.name.localeCompare(b.name, "vi", { numeric: true }));
    // Tải tuần tự để không làm nghẽn mạng khi đăng nhiều video lớn
    for (const f of list) await run(f);
    onDone?.();
  };

  return (
    <div>
      <div
        onDragOver={(e) => { e.preventDefault(); if (!disabled) setDrag(true); }}
        onDragLeave={() => setDrag(false)}
        onDrop={(e) => { e.preventDefault(); setDrag(false); if (!disabled && e.dataTransfer.files.length) void start(multiple ? e.dataTransfer.files : [e.dataTransfer.files[0]]); }}
        className={cn("rounded-lg border-2 border-dashed p-4 text-center", drag ? "border-primary bg-accent/40" : "bg-card", disabled && "opacity-50")}
      >
        <UploadCloud className="mx-auto h-6 w-6 text-primary" aria-hidden />
        <p className="mt-1 text-sm font-medium">{label}</p>
        <p className="text-xs text-muted-foreground">{hint ?? "Kéo thả vào đây hoặc"} <button type="button" disabled={disabled} onClick={() => input.current?.click()} className="font-medium text-primary hover:underline">chọn file</button></p>
        <input ref={input} type="file" hidden multiple={multiple} accept={ACCEPT[kind]} onChange={(e) => { if (e.target.files?.length) void start(e.target.files); e.target.value = ""; }} />
      </div>
      {items.length > 0 && (
        <ul className="mt-2 space-y-2">
          {items.map((i) => (
            <li key={i.id} className="rounded-md border bg-card p-2 text-xs">
              <div className="flex items-center gap-2">
                <span className="min-w-0 flex-1 truncate">{i.name} · {formatBytes(i.size)}</span>
                <span className={cn(i.state === "error" && "text-destructive", i.state === "done" && "text-mint")}>
                  {i.state === "up" ? `${i.pct}%` : i.state === "save" ? "Đang xác minh…" : i.state === "done" ? "Xong" : "Lỗi"}
                </span>
                {i.state === "up" && <button type="button" aria-label="Hủy" onClick={() => aborts.current.get(i.id)?.abort()}><X className="h-3.5 w-3.5" /></button>}
                {(i.state === "done" || i.state === "error") && <button type="button" aria-label="Ẩn" onClick={() => setItems((l) => l.filter((x) => x.id !== i.id))}><X className="h-3.5 w-3.5" /></button>}
              </div>
              {i.state === "up" && <div className="mt-1.5 h-1 overflow-hidden rounded bg-secondary"><div className="h-full bg-primary transition-all" style={{ width: `${i.pct}%` }} /></div>}
              {i.error && <p className="mt-1 text-destructive">{i.error}</p>}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
