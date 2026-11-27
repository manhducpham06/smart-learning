import Link from "next/link";
import { BookOpenCheck, CheckCircle2, Clock, FileText, Megaphone, NotebookPen, PlayCircle, Timer, Video } from "lucide-react";
import { CountdownBar } from "@/components/dashboard/countdown-bar";
import { WeeklyChart } from "@/components/dashboard/weekly-chart";
import { Card, CardContent, CardHeader, CardTitle, EmptyState } from "@/components/ui/card";
import { LockedNotice } from "@/components/ui/misc";
import { isMember, requireUser } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { formatDate, formatDuration, formatHours, formatRelative } from "@/lib/utils";

export const metadata = { title: "Trang chủ" };

type LessonJoin = { id: string; title: string; created_at: string; chapters: { name: string; classes: { name: string } | null } | null };

const TILES = [
  { href: "/courses", label: "Khóa học", hint: "Video bài giảng", icon: BookOpenCheck },
  { href: "/documents", label: "Tài liệu chung", hint: "Xem và tải về", icon: FileText },
  { href: "/timer", label: "Bấm giờ thi", hint: "Luyện làm đề", icon: Timer },
  { href: "/notebook", label: "Sổ tay", hint: "Ghi chú của bạn", icon: NotebookPen },
];

export default async function DashboardPage() {
  const { profile } = await requireUser();
  const member = isMember(profile);
  const supabase = await createClient();

  const [cd, stats, weekly, last, newest, news, docs] = await Promise.all([
    supabase.from("countdowns").select("id,label,target_at").eq("is_active", true).gt("target_at", new Date().toISOString()).order("target_at").limit(3),
    supabase.rpc("user_dashboard_stats").single<{ videos_watched: number; total_seconds: number; completed_lessons: number; notes_count: number }>(),
    supabase.rpc("user_weekly_study"),
    member
      ? supabase.from("video_progress").select("lesson_id,last_position,percent_complete,video_id").eq("completed", false).order("last_watched_at", { ascending: false }).limit(1)
      : Promise.resolve({ data: [] as { lesson_id: string; last_position: number; percent_complete: number; video_id: string }[] }),
    supabase.from("lessons").select("id,title,created_at,chapters(name,classes(name))").eq("is_published", true).order("created_at", { ascending: false }).limit(5),
    supabase.from("announcements").select("id,title,body,is_pinned,created_at").order("is_pinned", { ascending: false }).order("created_at", { ascending: false }).limit(3),
    supabase.from("documents").select("id,title,file_ext,created_at").eq("is_published", true).order("created_at", { ascending: false }).limit(4),
  ]);

  const resume = (last.data ?? [])[0];
  let resumeTitle: string | null = null;
  if (resume) {
    const { data } = await supabase.from("lessons").select("title").eq("id", resume.lesson_id).maybeSingle();
    resumeTitle = data?.title ?? null;
  }

  const s = stats.data;
  const week = ((weekly.data ?? []) as { day: string; seconds: number }[]).map((r) => ({
    label: new Intl.DateTimeFormat("vi-VN", { weekday: "short" }).format(new Date(r.day + "T00:00:00")),
    minutes: Math.round(Number(r.seconds) / 60),
  }));
  const lessons = (newest.data ?? []) as unknown as LessonJoin[];
  const firstName = profile.full_name.split(" ").filter(Boolean).slice(-1)[0] ?? profile.full_name;

  return (
    <div className="space-y-8">
      <section className="rounded-2xl bg-gradient-to-br from-primary to-[hsl(344_66%_22%)] p-6 text-primary-foreground shadow-soft sm:p-8">
        <p className="text-sm text-primary-foreground/70">{new Intl.DateTimeFormat("vi-VN", { dateStyle: "full" }).format(new Date())}</p>
        <h1 className="mt-1 text-2xl font-semibold sm:text-3xl">Chào {firstName}, hôm nay học gì nào?</h1>
        {resume && resumeTitle ? (
          <Link href={`/learn/${resume.lesson_id}`} className="mt-5 inline-flex items-center gap-3 rounded-xl bg-white/10 px-4 py-3 text-sm hover:bg-white/15">
            <PlayCircle className="h-8 w-8 text-gold" aria-hidden />
            <span>
              <span className="block text-xs text-primary-foreground/70">Học tiếp từ {formatDuration(resume.last_position)}</span>
              <span className="block font-semibold">{resumeTitle}</span>
            </span>
          </Link>
        ) : (
          <Link href="/courses" className="mt-5 inline-flex items-center gap-2 rounded-lg bg-gold px-4 py-2.5 text-sm font-semibold text-gold-foreground hover:bg-gold/90">
            <BookOpenCheck className="h-4 w-4" aria-hidden /> Vào học ngay
          </Link>
        )}
      </section>

      {!member && <LockedNotice />}

      <CountdownBar items={cd.data ?? []} />

      <section aria-label="Lối tắt" className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
        {TILES.map(({ href, label, hint, icon: Icon }) => (
          <Link key={href} href={href} className="group rounded-xl border bg-card p-4 shadow-soft transition hover:-translate-y-0.5 hover:border-primary/40">
            <span className="grid h-10 w-10 place-items-center rounded-lg bg-accent text-accent-foreground group-hover:bg-primary group-hover:text-primary-foreground"><Icon className="h-5 w-5" aria-hidden /></span>
            <p className="mt-3 text-sm font-semibold">{label}</p>
            <p className="text-xs text-muted-foreground">{hint}</p>
          </Link>
        ))}
      </section>

      {member && (
        <section aria-label="Thống kê" className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          {[
            { icon: Clock, label: "Thời gian học", value: formatHours(Number(s?.total_seconds ?? 0)) },
            { icon: Video, label: "Video đã xem", value: String(s?.videos_watched ?? 0) },
            { icon: CheckCircle2, label: "Bài hoàn thành", value: String(s?.completed_lessons ?? 0) },
            { icon: NotebookPen, label: "Ghi chú", value: String(s?.notes_count ?? 0) },
          ].map(({ icon: Icon, label, value }) => (
            <Card key={label} className="p-4">
              <Icon className="h-5 w-5 text-primary" aria-hidden />
              <p className="mt-2 text-2xl font-semibold tabular-nums">{value}</p>
              <p className="text-xs text-muted-foreground">{label}</p>
            </Card>
          ))}
        </section>
      )}

      <div className="grid gap-6 lg:grid-cols-[1.4fr_1fr]">
        <div className="space-y-6">
          {member && (
            <Card>
              <CardHeader><CardTitle>Thời gian học 7 ngày qua</CardTitle></CardHeader>
              <CardContent>
                {week.every((w) => w.minutes === 0)
                  ? <p className="py-8 text-center text-sm text-muted-foreground">Chưa có dữ liệu. Thời gian xem video sẽ được ghi lại tại đây.</p>
                  : <WeeklyChart data={week} />}
              </CardContent>
            </Card>
          )}
          <Card>
            <CardHeader className="flex-row items-center justify-between"><CardTitle>Bài giảng mới nhất</CardTitle><Link href="/courses" className="text-xs text-primary hover:underline">Xem tất cả</Link></CardHeader>
            <CardContent>
              {lessons.length === 0 ? (
                <EmptyState icon={<PlayCircle className="h-6 w-6" />} title="Chưa có bài giảng" description="Quản trị viên sẽ đăng bài giảng mới tại đây." />
              ) : (
                <ul className="divide-y">
                  {lessons.map((l) => (
                    <li key={l.id}>
                      <Link href={`/learn/${l.id}`} className="flex items-center gap-3 py-3 hover:text-primary">
                        <span className="grid h-9 w-9 shrink-0 place-items-center rounded-lg bg-accent text-accent-foreground"><PlayCircle className="h-4 w-4" aria-hidden /></span>
                        <span className="min-w-0 flex-1">
                          <span className="block truncate text-sm font-medium">{l.title}</span>
                          <span className="block truncate text-xs text-muted-foreground">{l.chapters?.classes?.name} · {l.chapters?.name}</span>
                        </span>
                        <span className="text-xs text-muted-foreground">{formatRelative(l.created_at)}</span>
                      </Link>
                    </li>
                  ))}
                </ul>
              )}
            </CardContent>
          </Card>
        </div>

        <div className="space-y-6">
          <Card>
            <CardHeader className="flex-row items-center justify-between"><CardTitle className="flex items-center gap-2"><Megaphone className="h-4 w-4 text-primary" aria-hidden />Thông báo</CardTitle><Link href="/announcements" className="text-xs text-primary hover:underline">Tất cả</Link></CardHeader>
            <CardContent>
              {(news.data ?? []).length === 0 ? <p className="text-sm text-muted-foreground">Chưa có thông báo.</p> : (
                <ul className="space-y-3">
                  {(news.data ?? []).map((a) => (
                    <li key={a.id} className="rounded-lg bg-secondary/60 p-3">
                      <p className="text-sm font-medium">{a.is_pinned && <span className="mr-1 text-gold">★</span>}{a.title}</p>
                      <p className="mt-0.5 line-clamp-2 text-xs text-muted-foreground">{a.body}</p>
                      <p className="mt-1 text-[11px] text-muted-foreground">{formatDate(a.created_at)}</p>
                    </li>
                  ))}
                </ul>
              )}
            </CardContent>
          </Card>
          <Card>
            <CardHeader className="flex-row items-center justify-between"><CardTitle>Tài liệu mới</CardTitle><Link href="/documents" className="text-xs text-primary hover:underline">Tất cả</Link></CardHeader>
            <CardContent>
              {(docs.data ?? []).length === 0 ? <p className="text-sm text-muted-foreground">Chưa có tài liệu.</p> : (
                <ul className="divide-y">
                  {(docs.data ?? []).map((d) => (
                    <li key={d.id} className="flex items-center gap-3 py-2.5">
                      <span className="grid h-8 w-8 shrink-0 place-items-center rounded-md bg-secondary text-[10px] font-bold uppercase text-secondary-foreground">{d.file_ext}</span>
                      <span className="min-w-0 flex-1 truncate text-sm">{d.title}</span>
                      <a href={`/api/documents/${d.id}/download`} className="text-xs text-primary hover:underline">Tải</a>
                    </li>
                  ))}
                </ul>
              )}
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}
