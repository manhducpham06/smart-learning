import Link from "next/link";
import { notFound } from "next/navigation";
import { CheckCircle2, ChevronLeft, Lock, PlayCircle } from "lucide-react";
import { EmptyState } from "@/components/ui/card";
import { LockedNotice, PageHeader } from "@/components/ui/misc";
import { isMember, requireUser } from "@/lib/auth";
import { ClassLockPanel } from "@/components/courses/class-lock-panel";
import { getAccessStates, getClassTree } from "@/lib/curriculum";
import { createClient } from "@/lib/supabase/server";
import { formatDate } from "@/lib/utils";

export default async function ClassPage({ params }: { params: Promise<{ classId: string }> }) {
  const { classId } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(classId)) notFound();
  const { user, profile } = await requireUser();
  const member = isMember(profile);
  const [tree] = await getClassTree({ classId });
  if (!tree) notFound();

  const state = (await getAccessStates([tree], { userId: user.id, isAdmin: profile.role === "admin", member })).get(tree.id) ?? "open";
  const blocked = state !== "open";

  const supabase = await createClient();
  const ids = tree.chapters.flatMap((c) => c.lessons.map((l) => l.id));
  const { data: marks } = member && ids.length
    ? await supabase.from("lesson_marks").select("lesson_id,completed,needs_review").in("lesson_id", ids)
    : { data: [] as { lesson_id: string; completed: boolean; needs_review: boolean }[] };
  const done = new Set((marks ?? []).filter((m) => m.completed).map((m) => m.lesson_id));
  const review = new Set((marks ?? []).filter((m) => m.needs_review).map((m) => m.lesson_id));

  let n = 0;
  return (
    <div>
      <Link href="/courses" className="mb-3 inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-primary"><ChevronLeft className="h-4 w-4" aria-hidden />Tất cả khóa học</Link>
      <PageHeader title={tree.name} description={tree.description ?? undefined} />
      {!member && <LockedNotice className="mb-6" />}
      {member && blocked && <div className="mb-6"><ClassLockPanel classId={tree.id} className={tree.name} status={state as "none" | "pending" | "rejected"} /></div>}
      {tree.chapters.length === 0 ? (
        <EmptyState icon={<PlayCircle className="h-6 w-6" />} title="Lớp này chưa có chương" description="Quản trị viên đang chuẩn bị nội dung." />
      ) : (
        <div className="space-y-5">
          {tree.chapters.map((ch, ci) => (
            <section key={ch.id} className="overflow-hidden rounded-xl border bg-card shadow-soft">
              <h2 className="flex items-center gap-3 border-b bg-secondary/60 px-5 py-3 text-sm font-semibold">
                <span className="grid h-6 w-6 place-items-center rounded-full bg-primary text-xs text-primary-foreground">{ci + 1}</span>
                {ch.name}
                <span className="ml-auto text-xs font-normal text-muted-foreground">{ch.lessons.length} bài</span>
              </h2>
              {ch.lessons.length === 0 ? (
                <p className="px-5 py-4 text-sm text-muted-foreground">Chưa có bài giảng.</p>
              ) : (
                <ol className="divide-y">
                  {ch.lessons.map((l) => {
                    n += 1;
                    return (
                      <li key={l.id}>
                        <Link href={`/learn/${l.id}`} className="flex items-center gap-3 px-5 py-3 hover:bg-secondary/40">
                          <span className="w-7 shrink-0 text-center text-sm font-semibold tabular-nums text-muted-foreground">{n}</span>
                          <span className="min-w-0 flex-1">
                            <span className="block truncate text-sm font-medium">{l.title}</span>
                            {l.lesson_date && <span className="block text-xs text-muted-foreground">{formatDate(l.lesson_date)}</span>}
                          </span>
                          {review.has(l.id) && <span className="rounded-full bg-amber-100 px-2 py-0.5 text-xs text-amber-900">Cần ôn lại</span>}
                          {!member || blocked ? <Lock className="h-4 w-4 text-muted-foreground" aria-label="Đang khóa" />
                            : done.has(l.id) ? <CheckCircle2 className="h-5 w-5 text-mint" aria-label="Đã hoàn thành" />
                            : <PlayCircle className="h-5 w-5 text-primary" aria-hidden />}
                        </Link>
                      </li>
                    );
                  })}
                </ol>
              )}
            </section>
          ))}
        </div>
      )}
    </div>
  );
}
