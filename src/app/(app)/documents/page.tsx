import Link from "next/link";
import { Suspense } from "react";
import { Download, Eye, FileText } from "lucide-react";
import { ContributeForm } from "@/components/documents/contribute-form";
import { DeleteDocButton } from "@/components/documents/delete-doc-button";
import { DocSearch } from "@/components/documents/doc-search";
import { EmptyState } from "@/components/ui/card";
import { PageHeader } from "@/components/ui/misc";
import { requireUser } from "@/lib/auth";
import { canPreviewInline } from "@/lib/files";
import { createClient } from "@/lib/supabase/server";
import { cn, formatBytes, formatDate } from "@/lib/utils";

export const metadata = { title: "Tài liệu chung" };
const PAGE = 12;
const ID = /^[0-9a-f-]{36}$/i;

type Row = {
  id: string; title: string; description: string | null; subject_name: string | null; exam_name: string | null;
  uploader_id: string | null; uploader_name: string | null; file_ext: string; file_size: number; page_count: number | null;
  download_count: number; created_at: string; total_count: number;
};
type Cat = { id: string; kind: "subject" | "exam"; name: string };

export default async function DocumentsPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const sp = await searchParams;
  const { user, profile } = await requireUser();
  const supabase = await createClient();
  const page = Math.max(1, Number(sp.page) || 1);
  const subject = sp.subject && ID.test(sp.subject) ? sp.subject : null;
  const exam = sp.exam && ID.test(sp.exam) ? sp.exam : null;

  const [{ data }, { data: cats }] = await Promise.all([
    supabase.rpc("search_documents", { p_query: sp.q ?? null, p_subject: subject, p_exam: exam, p_limit: PAGE, p_offset: (page - 1) * PAGE }),
    supabase.from("doc_categories").select("id,kind,name").order("position").order("name"),
  ]);
  const rows = (data ?? []) as Row[];
  const categories = (cats ?? []) as Cat[];
  const subjects = categories.filter((c) => c.kind === "subject");
  const exams = categories.filter((c) => c.kind === "exam");
  const total = Number(rows[0]?.total_count ?? 0);
  const pages = Math.max(1, Math.ceil(total / PAGE));

  const href = (patch: { subject?: string | null; exam?: string | null; page?: number }) => {
    const n = new URLSearchParams();
    if (sp.q) n.set("q", sp.q);
    const s = "subject" in patch ? patch.subject : subject;
    const e = "exam" in patch ? patch.exam : exam;
    if (s) n.set("subject", s);
    if (e) n.set("exam", e);
    if (patch.page && patch.page > 1) n.set("page", String(patch.page));
    const qs = n.toString();
    return qs ? `/documents?${qs}` : "/documents";
  };

  const chip = (active: boolean) => cn("rounded-full border px-3 py-1 text-sm", active ? "border-primary bg-primary text-primary-foreground" : "bg-card hover:bg-secondary");
  const filtering = Boolean(sp.q || subject || exam);

  return (
    <div>
      <PageHeader title="Tài liệu chung" description="Tài liệu do người dùng đóng góp. Ai cũng đăng, xem và tải được. Đề thi chính thức nằm ở mục “Đề thi theo chương”." actions={<ContributeForm subjects={subjects} exams={exams} />} />

      <div className="space-y-3">
        <Suspense><DocSearch /></Suspense>
        {exams.length > 0 && (
          <div className="flex flex-wrap items-center gap-2" role="group" aria-label="Kỳ thi">
            <span className="w-14 text-xs font-medium uppercase tracking-wide text-muted-foreground">Kỳ thi</span>
            <Link href={href({ exam: null })} className={chip(!exam)}>Tất cả</Link>
            {exams.map((c) => <Link key={c.id} href={href({ exam: c.id })} className={chip(exam === c.id)}>{c.name}</Link>)}
          </div>
        )}
        {subjects.length > 0 && (
          <div className="flex flex-wrap items-center gap-2" role="group" aria-label="Môn học">
            <span className="w-14 text-xs font-medium uppercase tracking-wide text-muted-foreground">Môn</span>
            <Link href={href({ subject: null })} className={chip(!subject)}>Tất cả</Link>
            {subjects.map((c) => <Link key={c.id} href={href({ subject: c.id })} className={chip(subject === c.id)}>{c.name}</Link>)}
          </div>
        )}
      </div>

      <div className="mt-5">
        {rows.length === 0 ? (
          <EmptyState
            icon={<FileText className="h-6 w-6" />}
            title={filtering ? "Không tìm thấy tài liệu phù hợp" : "Chưa có tài liệu"}
            description={filtering ? "Thử đổi từ khóa hoặc chọn mục khác." : "Hãy là người đầu tiên đóng góp tài liệu."}
          />
        ) : (
          <ul className="grid gap-3 md:grid-cols-2">
            {rows.map((d) => (
              <li key={d.id} className="flex gap-4 rounded-xl border bg-card p-4 shadow-soft">
                <span className="grid h-14 w-12 shrink-0 place-items-center rounded-lg bg-accent text-xs font-bold uppercase text-accent-foreground">{d.file_ext}</span>
                <div className="min-w-0 flex-1">
                  <div className="mb-1 flex flex-wrap gap-1.5">
                    {d.exam_name && <span className="rounded-full bg-primary px-2 py-0.5 text-[11px] font-medium text-primary-foreground">{d.exam_name}</span>}
                    {d.subject_name && <span className="rounded-full bg-secondary px-2 py-0.5 text-[11px] font-medium">{d.subject_name}</span>}
                  </div>
                  <h2 className="line-clamp-2 text-sm font-semibold">{d.title}</h2>
                  {d.description && <p className="mt-0.5 line-clamp-2 text-xs text-muted-foreground">{d.description}</p>}
                  <p className="mt-1 text-xs text-muted-foreground">
                    {d.uploader_name ? `${d.uploader_name} · ` : ""}{formatBytes(d.file_size)}{d.page_count ? ` · ${d.page_count} trang` : ""} · {formatDate(d.created_at)} · {d.download_count} lượt tải
                  </p>
                  <div className="mt-3 flex flex-wrap gap-2">
                    {canPreviewInline(d.file_ext) && (
                      <a href={`/api/documents/${d.id}/download?inline=1`} target="_blank" rel="noopener noreferrer" className="inline-flex h-8 items-center gap-1.5 rounded-md border px-3 text-xs hover:bg-secondary"><Eye className="h-3.5 w-3.5" aria-hidden />Xem</a>
                    )}
                    <a href={`/api/documents/${d.id}/download`} className="inline-flex h-8 items-center gap-1.5 rounded-md bg-primary px-3 text-xs text-primary-foreground hover:bg-primary/90"><Download className="h-3.5 w-3.5" aria-hidden />Tải về</a>
                    {(d.uploader_id === user.id || profile.role === "admin") && <DeleteDocButton id={d.id} title={d.title} />}
                  </div>
                </div>
              </li>
            ))}
          </ul>
        )}
      </div>

      {pages > 1 && (
        <nav aria-label="Phân trang" className="mt-6 flex items-center justify-center gap-3 text-sm">
          {page > 1 ? <Link href={href({ page: page - 1 })} className="rounded-md border bg-card px-3 py-1.5 hover:bg-secondary">Trước</Link> : <span className="px-3 py-1.5 text-muted-foreground">Trước</span>}
          <span className="text-muted-foreground">Trang {page}/{pages}</span>
          {page < pages ? <Link href={href({ page: page + 1 })} className="rounded-md border bg-card px-3 py-1.5 hover:bg-secondary">Sau</Link> : <span className="px-3 py-1.5 text-muted-foreground">Sau</span>}
        </nav>
      )}
    </div>
  );
}
