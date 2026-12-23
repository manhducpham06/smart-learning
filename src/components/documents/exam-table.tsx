"use client";

import { Fragment, useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { MediaUploader } from "@/components/admin/media-uploader";
import { DeleteDocButton } from "@/components/documents/delete-doc-button";
import { Input, Label, Select } from "@/components/ui/input";
import { addDocumentAction, backfillPageCountsAction, setAnswerAction, setExamPlaceAction } from "@/app/(app)/documents/actions";
import { canPreviewInline, getExt, validateDocumentFile } from "@/lib/files";
import { initUpload, putWithProgress } from "@/lib/upload-client";
import { formatBytes, formatDate } from "@/lib/utils";

export type Exam = {
  id: string; title: string; chapter: string | null; sort_order: number | null; file_ext: string; file_size: number;
  page_count: number | null; created_at: string; created_by: string | null; subject_id: string | null; exam_id: string | null; answer_path: string | null; answer_name: string | null;
};
type Cat = { id: string; kind: string; name: string };

const NONE = "Chưa phân chương";
const vi = (a: string, b: string) => a.localeCompare(b, "vi", { numeric: true });
const plain = (s: string) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/đ/gi, "d").toLowerCase();
const cell = "border border-border px-3 py-2";

function AnswerCell({ d, isAdmin }: { d: Exam; isAdmin: boolean }) {
  const router = useRouter();
  const [progress, setProgress] = useState<number | null>(null);
  const url = `/api/documents/${d.id}/download?answer=1`;

  const upload = async (file: File) => {
    const invalid = validateDocumentFile(file);
    if (invalid) return void toast.error(invalid);
    setProgress(0);
    try {
      const init = await initUpload("document", file);
      await putWithProgress(init.signedUrl, file, setProgress, new AbortController().signal);
      const r = await setAnswerAction(d.id, init.path, file.name);
      if (!r.ok) throw new Error(r.error);
      toast.success("Đã lưu đáp án");
      router.refresh();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Không tải được đáp án");
    } finally {
      setProgress(null);
    }
  };

  return (
    <div className="flex items-center gap-3 whitespace-nowrap">
      {d.answer_path ? (
        <>
          {canPreviewInline(getExt(d.answer_name ?? "")) && <a className="text-primary underline" target="_blank" rel="noopener noreferrer" href={`${url}&inline=1`}>Xem</a>}
          <a className="text-primary underline" href={url}>Tải về</a>
        </>
      ) : !isAdmin && <span className="text-muted-foreground">Chưa có</span>}
      {isAdmin && (
        <label className="cursor-pointer rounded-md border px-3 py-1.5 text-xs hover:bg-secondary">
          {progress !== null ? `Đang tải ${progress}%` : d.answer_path ? "Thay" : "Thêm đáp án"}
          <input type="file" className="sr-only" disabled={progress !== null} accept=".pdf,.doc,.docx,.png,.jpg,.jpeg,.webp" onChange={(e) => { const f = e.target.files?.[0]; if (f) void upload(f); e.target.value = ""; }} />
        </label>
      )}
    </div>
  );
}

export function ExamTable({ docs, cats, userId, isAdmin }: { docs: Exam[]; cats: Cat[]; userId: string; isAdmin: boolean }) {
  const router = useRouter();
  const [subject, setSubject] = useState("");
  const [exam, setExam] = useState("");
  const [q, setQ] = useState("");
  const [upSubject, setUpSubject] = useState("");
  const [upExam, setUpExam] = useState("");
  const [chapter, setChapter] = useState("");

  const subjects = cats.filter((c) => c.kind === "subject");
  const exams = cats.filter((c) => c.kind === "exam");
  const name = (id: string | null) => cats.find((c) => c.id === id)?.name ?? "";
  const chapters = [...new Set(docs.flatMap((d) => (d.chapter ? [d.chapter] : [])))].sort(vi);

  const shown = docs.filter((d) => (!subject || d.subject_id === subject) && (!exam || d.exam_id === exam) && plain(`${d.title} ${d.chapter ?? ""}`).includes(plain(q)));
  const groups = new Map<string, { subject: string; chapter: string; rows: Exam[] }>();
  for (const d of shown) {
    const s = name(d.subject_id) || "Khác", c = d.chapter ?? NONE, key = `${s}|${c}`;
    if (!groups.has(key)) groups.set(key, { subject: s, chapter: c, rows: [] });
    groups.get(key)!.rows.push(d);
  }
  const sorted = [...groups.values()].sort((a, b) => vi(a.subject, b.subject) || Number(a.chapter === NONE) - Number(b.chapter === NONE) || vi(a.chapter, b.chapter));

  // Sửa theo dòng: chỉ lưu khi bấm Lưu (hoặc Enter); Hủy (hoặc Esc) giữ nguyên dữ liệu cũ.
  const [edit, setEdit] = useState<{ id: string; title: string; chapter: string; order: string } | null>(null);
  const [saving, setSaving] = useState(false);
  const save = async () => {
    if (!edit || saving) return;
    const chapterName = edit.chapter.trim(), order = Number(edit.order);
    if (!edit.title.trim()) return void toast.error("Nhập tên đề");
    if (!chapterName) return void toast.error("Nhập tên chương hoặc chủ đề");
    if (!Number.isInteger(order) || order < 1) return void toast.error("Số thứ tự phải là số nguyên từ 1");
    setSaving(true);
    try {
      const r = await setExamPlaceAction(edit.id, chapterName, order, edit.title);
      if (!r.ok) return void toast.error(r.error);
      toast.success("Đã lưu thay đổi");
      setEdit(null);
      router.refresh();
    } catch {
      toast.error("Không lưu được, hãy thử lại");
    } finally {
      setSaving(false);
    }
  };
  const keys = (e: React.KeyboardEvent) => {
    if (e.key === "Enter") { e.preventDefault(); void save(); }
    if (e.key === "Escape") setEdit(null);
  };
  const button = "rounded-md border px-3 py-1.5 text-xs hover:bg-secondary disabled:opacity-50";

  // Admin: cập nhật số trang cho các PDF đã tải lên trước đó mà chưa có số trang
  const missingPages = docs.filter((d) => d.file_ext === "pdf" && d.page_count == null).length;
  const [counting, setCounting] = useState(false);
  const fixPages = async () => {
    setCounting(true);
    try {
      for (let round = 0; round < 10; round++) {
        const r = await backfillPageCountsAction();
        if (!r.ok) return void toast.error(r.error);
        if (r.remaining === 0 || r.updated === 0) {
          if (r.remaining > 0) toast.error(`Còn ${r.remaining} file không đọc được số trang`);
          else toast.success("Đã cập nhật số trang");
          break;
        }
      }
      router.refresh();
    } catch {
      toast.error("Không cập nhật được, hãy thử lại");
    } finally {
      setCounting(false);
    }
  };

  const options = (list: Cat[], first: string) => (<><option value="">{first}</option>{list.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</>);

  return (
    <div className="space-y-5">
      {isAdmin && <details className="rounded-xl border bg-card p-4">
        <summary className="cursor-pointer font-semibold">Tải đề lên</summary>
        <div className="my-3 grid gap-3 sm:grid-cols-3">
          <div><Label htmlFor="u-subject">Môn học *</Label><Select id="u-subject" value={upSubject} onChange={(e) => setUpSubject(e.target.value)}>{options(subjects, "Chọn môn…")}</Select></div>
          <div><Label htmlFor="u-chapter">Chương / chủ đề *</Label><Input id="u-chapter" list="chapters" maxLength={150} placeholder="Chương 1: Hàm số" value={chapter} onChange={(e) => setChapter(e.target.value)} /><datalist id="chapters">{chapters.map((c) => <option key={c} value={c} />)}</datalist></div>
          <div><Label htmlFor="u-exam">Kỳ thi</Label><Select id="u-exam" value={upExam} onChange={(e) => setUpExam(e.target.value)}>{options(exams, "Không thuộc kỳ thi nào")}</Select></div>
        </div>
        <MediaUploader
          kind="document" disabled={!upSubject || !chapter.trim()} label="Chọn một hoặc nhiều đề"
          hint="Đề được đánh số theo thứ tự tên file (Đề 1, Đề 2, …). Kéo thả hoặc"
          onUploaded={(u) => addDocumentAction({ title: u.title, subjectId: upSubject, examId: upExam || null, chapter, path: u.path, fileName: u.fileName, mimeType: u.mimeType })}
          onDone={() => router.refresh()}
        />
      </details>}

      {isAdmin && missingPages > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-gold bg-accent/40 p-3 text-sm">
          <span>{missingPages} đề PDF chưa có số trang.</span>
          <button type="button" disabled={counting} onClick={fixPages} className="rounded-md border bg-card px-3 py-1.5 text-xs font-medium hover:bg-secondary disabled:opacity-50">{counting ? "Đang cập nhật…" : "Cập nhật số trang"}</button>
        </div>
      )}

      <div className="grid gap-3 sm:grid-cols-3">
        <Input aria-label="Tìm đề" placeholder="Tìm tên đề hoặc chương…" value={q} onChange={(e) => setQ(e.target.value)} />
        <Select aria-label="Lọc theo môn" value={subject} onChange={(e) => setSubject(e.target.value)}>{options(subjects, "Tất cả môn")}</Select>
        <Select aria-label="Lọc theo kỳ thi" value={exam} onChange={(e) => setExam(e.target.value)}>{options(exams, "Tất cả kỳ thi")}</Select>
      </div>

      <div className="overflow-x-auto rounded-xl border bg-card">
        <table className="w-full border-collapse text-sm md:min-w-[860px]">
          <thead className="hidden bg-secondary text-left md:table-header-group">
            <tr>{["STT", "Tên đề", "Đáp án", "Kỳ thi", "Số trang", "Dung lượng", "Ngày đăng", "Thao tác"].map((h) => <th key={h} scope="col" className={cell}>{h}</th>)}</tr>
          </thead>
          <tbody className="block md:table-row-group">
            {sorted.length === 0 && <tr className="block md:table-row"><td colSpan={8} className={`${cell} block text-center text-muted-foreground md:table-cell`}>{docs.length ? "Không có đề phù hợp. Thử đổi bộ lọc." : isAdmin ? "Chưa có đề nào. Mở “Tải đề lên” để thêm." : "Quản trị viên chưa đăng đề nào."}</td></tr>}
            {sorted.map((g) => (
              <Fragment key={`${g.subject}|${g.chapter}`}>
                <tr className="block bg-accent text-accent-foreground md:table-row"><th colSpan={8} scope="colgroup" className={`${cell} block text-left md:table-cell`}>{g.subject}: {g.chapter} ({g.rows.length} đề)</th></tr>
                {[...g.rows].sort((a, b) => (a.sort_order ?? 1e9) - (b.sort_order ?? 1e9) || vi(a.title, b.title)).map((d) => (
                  <tr key={d.id} className="grid grid-cols-2 gap-x-3 border-b p-3 hover:bg-secondary/50 md:table-row md:border-0 md:p-0">
                    <td data-label="STT" className={`${cell} md:w-24 md:text-center tabular-nums block !border-0 !px-1 !py-1.5 before:mb-0.5 before:block before:text-xs before:font-semibold before:uppercase before:text-muted-foreground before:content-[attr(data-label)] md:table-cell md:!border md:!px-3 md:!py-2 md:before:hidden`}>
                      {edit?.id === d.id ? <Input type="number" min={1} aria-label="Số thứ tự" value={edit.order} onKeyDown={keys} onChange={(e) => setEdit({ ...edit, order: e.target.value })} /> : d.sort_order ?? "–"}
                    </td>
                    <td data-label="Tên đề" className={`col-span-2 md:col-span-1 ${cell} block !border-0 !px-1 !py-1.5 before:mb-0.5 before:block before:text-xs before:font-semibold before:uppercase before:text-muted-foreground before:content-[attr(data-label)] md:table-cell md:!border md:!px-3 md:!py-2 md:before:hidden`}>
                      {edit?.id === d.id ? (
                        <div className="space-y-2">
                          <label className="block text-xs text-muted-foreground">Tên đề
                            <Input autoFocus maxLength={200} value={edit.title} onKeyDown={keys} onChange={(e) => setEdit({ ...edit, title: e.target.value })} />
                          </label>
                          <label className="block text-xs text-muted-foreground">Chương / chủ đề
                            <Input list="chapters" maxLength={150} value={edit.chapter} onKeyDown={keys} onChange={(e) => setEdit({ ...edit, chapter: e.target.value })} />
                          </label>
                        </div>
                      ) : (
                        <p className="font-medium">{d.title} <span className="text-xs uppercase text-muted-foreground">.{d.file_ext}</span></p>
                      )}
                    </td>
                    <td data-label="Đáp án" className={`col-span-2 md:col-span-1 ${cell} block !border-0 !px-1 !py-1.5 before:mb-0.5 before:block before:text-xs before:font-semibold before:uppercase before:text-muted-foreground before:content-[attr(data-label)] md:table-cell md:!border md:!px-3 md:!py-2 md:before:hidden`}><AnswerCell d={d} isAdmin={isAdmin} /></td>
                    <td data-label="Kỳ thi" className={`${cell} block !border-0 !px-1 !py-1.5 before:mb-0.5 before:block before:text-xs before:font-semibold before:uppercase before:text-muted-foreground before:content-[attr(data-label)] md:table-cell md:!border md:!px-3 md:!py-2 md:before:hidden`}>{name(d.exam_id) || "–"}</td>
                    <td data-label="Số trang" className={`${cell} block !border-0 !px-1 !py-1.5 before:mb-0.5 before:block before:text-xs before:font-semibold before:uppercase before:text-muted-foreground before:content-[attr(data-label)] md:table-cell md:!border md:!px-3 md:!py-2 md:before:hidden`}>{d.page_count ?? "–"}</td>
                    <td data-label="Dung lượng" className={`${cell} block !border-0 !px-1 !py-1.5 before:mb-0.5 before:block before:text-xs before:font-semibold before:uppercase before:text-muted-foreground before:content-[attr(data-label)] md:table-cell md:!border md:!px-3 md:!py-2 md:before:hidden`}>{formatBytes(d.file_size)}</td>
                    <td data-label="Ngày đăng" className={`${cell} block !border-0 !px-1 !py-1.5 before:mb-0.5 before:block before:text-xs before:font-semibold before:uppercase before:text-muted-foreground before:content-[attr(data-label)] md:table-cell md:!border md:!px-3 md:!py-2 md:before:hidden`}>{formatDate(d.created_at)}</td>
                    <td data-label="Thao tác" className={`col-span-2 md:col-span-1 ${cell} block !border-0 !px-1 !py-1.5 before:mb-0.5 before:block before:text-xs before:font-semibold before:uppercase before:text-muted-foreground before:content-[attr(data-label)] md:table-cell md:!border md:!px-3 md:!py-2 md:before:hidden`}>
                      <div className="flex items-center gap-3 whitespace-nowrap">
                        {canPreviewInline(d.file_ext) && <a className="text-primary underline" target="_blank" rel="noopener noreferrer" href={`/api/documents/${d.id}/download?inline=1`}>Xem</a>}
                        <a className="text-primary underline" href={`/api/documents/${d.id}/download`}>Tải về</a>
                        {edit?.id === d.id ? (
                          <>
                            <button type="button" disabled={saving} onClick={save} className={`${button} border-primary bg-primary text-primary-foreground hover:bg-primary/90`}>{saving ? "Đang lưu…" : "Lưu"}</button>
                            <button type="button" disabled={saving} onClick={() => setEdit(null)} className={button}>Hủy</button>
                          </>
                        ) : (
                          <>
                            {isAdmin && <button type="button" disabled={saving} onClick={() => setEdit({ id: d.id, title: d.title, chapter: d.chapter ?? "", order: String(d.sort_order ?? 1) })} className={button}>Sửa</button>}
                            {(isAdmin || d.created_by === userId) && <DeleteDocButton id={d.id} title={d.title} />}
                          </>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </Fragment>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
