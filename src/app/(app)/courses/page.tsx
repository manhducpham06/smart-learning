import Link from "next/link";
import { BookOpenCheck, ChevronRight } from "lucide-react";
import { EmptyState } from "@/components/ui/card";
import { LockedNotice, PageHeader, ProgressBar } from "@/components/ui/misc";
import { isMember, requireUser } from "@/lib/auth";
import { getClassTree } from "@/lib/curriculum";
import { createClient } from "@/lib/supabase/server";

export const metadata = { title: "Khóa học" };

export default async function CoursesPage() {
  const { profile } = await requireUser();
  const member = isMember(profile);
  const supabase = await createClient();
  const [classes, progress] = await Promise.all([
    getClassTree(),
    supabase.rpc("class_progress"),
  ]);
  const prog = new Map(((progress.data ?? []) as { class_id: string; total_lessons: number; completed_lessons: number }[]).map((p) => [p.class_id, p]));

  return (
    <div>
      <PageHeader title="Khóa học" description="Chọn lớp để xem các chương và bài giảng theo đúng thứ tự." />
      {!member && <LockedNotice className="mb-6" />}
      {classes.length === 0 ? (
        <EmptyState icon={<BookOpenCheck className="h-6 w-6" />} title="Chưa có khóa học" description="Quản trị viên chưa tạo lớp nào. Hãy quay lại sau." />
      ) : (
        <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {classes.map((c) => {
            const p = prog.get(c.id);
            const total = Number(p?.total_lessons ?? 0);
            const done = Number(p?.completed_lessons ?? 0);
            return (
              <Link key={c.id} href={`/courses/${c.id}`} className="group overflow-hidden rounded-2xl border bg-card shadow-soft transition hover:-translate-y-0.5 hover:border-primary/40">
                <div className="relative h-28 bg-gradient-to-br from-primary to-[hsl(344_66%_22%)] p-5">
                  <div aria-hidden className="absolute -right-6 -top-6 h-28 w-28 rounded-full bg-gold/20" />
                  <p className="relative text-xs font-medium uppercase tracking-wider text-gold">Khóa học</p>
                  <h2 className="relative mt-1 text-xl font-semibold text-white">{c.name}</h2>
                </div>
                <div className="p-5">
                  {c.description && <p className="mb-3 line-clamp-2 text-sm text-muted-foreground">{c.description}</p>}
                  <p className="text-xs text-muted-foreground">{c.chapters.length} chương · {total} bài giảng</p>
                  {member && total > 0 && (
                    <div className="mt-3">
                      <ProgressBar value={(done / total) * 100} tone="mint" />
                      <p className="mt-1 text-xs text-muted-foreground">Đã hoàn thành {done}/{total} bài</p>
                    </div>
                  )}
                  <span className="mt-4 inline-flex items-center gap-1 text-sm font-medium text-primary">Vào học <ChevronRight className="h-4 w-4 transition group-hover:translate-x-0.5" aria-hidden /></span>
                </div>
              </Link>
            );
          })}
        </div>
      )}
    </div>
  );
}
