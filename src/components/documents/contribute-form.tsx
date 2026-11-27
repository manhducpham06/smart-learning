"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Plus, X } from "lucide-react";
import { MediaUploader } from "@/components/admin/media-uploader";
import { Button } from "@/components/ui/button";
import { Input, Label, Select, Textarea } from "@/components/ui/input";
import { addDocumentAction } from "@/app/(app)/documents/actions";

type Cat = { id: string; name: string };

export function ContributeForm({ subjects, exams }: { subjects: Cat[]; exams: Cat[] }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [subjectId, setSubjectId] = useState("");
  const [examId, setExamId] = useState("");

  if (!open) {
    return <Button onClick={() => setOpen(true)}><Plus className="h-4 w-4" aria-hidden />Đóng góp tài liệu</Button>;
  }

  return (
    <section className="mb-6 w-full space-y-3 rounded-xl border bg-card p-5 shadow-soft" aria-label="Đóng góp tài liệu">
      <div className="flex items-center justify-between">
        <h2 className="font-semibold">Đóng góp tài liệu cho mọi người</h2>
        <button onClick={() => setOpen(false)} aria-label="Đóng" className="rounded p-1 hover:bg-secondary"><X className="h-4 w-4" /></button>
      </div>
      <div className="grid gap-3 sm:grid-cols-3">
        <div className="sm:col-span-1">
          <Label htmlFor="c-title">Tiêu đề (để trống = lấy tên file)</Label>
          <Input id="c-title" value={title} onChange={(e) => setTitle(e.target.value)} className="mt-1.5" maxLength={200} />
        </div>
        <div>
          <Label htmlFor="c-subject">Môn học *</Label>
          <Select id="c-subject" value={subjectId} onChange={(e) => setSubjectId(e.target.value)} className="mt-1.5">
            <option value="">Chọn môn…</option>
            {subjects.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
          </Select>
        </div>
        <div>
          <Label htmlFor="c-exam">Kỳ thi (nếu có)</Label>
          <Select id="c-exam" value={examId} onChange={(e) => setExamId(e.target.value)} className="mt-1.5">
            <option value="">Không thuộc kỳ thi nào</option>
            {exams.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
          </Select>
        </div>
      </div>
      <div>
        <Label htmlFor="c-desc">Mô tả ngắn</Label>
        <Textarea id="c-desc" value={description} onChange={(e) => setDescription(e.target.value)} className="mt-1.5 min-h-[56px]" maxLength={2000} />
      </div>
      <MediaUploader
        kind="document" multiple={false} disabled={!subjectId}
        label={subjectId ? "Tải tài liệu lên" : "Hãy chọn môn học trước khi tải lên"}
        hint="PDF, Word, PowerPoint, Excel, ảnh, ZIP. Kéo thả hoặc"
        onUploaded={(u) => addDocumentAction({ title: title.trim() || u.title, description, subjectId, examId: examId || null, path: u.path, fileName: u.fileName, mimeType: u.mimeType })}
        onDone={() => { setTitle(""); setDescription(""); router.refresh(); }}
      />
      <p className="text-xs text-muted-foreground">Chỉ đăng tài liệu bạn có quyền chia sẻ. Tài liệu vi phạm sẽ bị quản trị viên gỡ.</p>
    </section>
  );
}
