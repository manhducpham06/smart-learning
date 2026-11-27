"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { CheckCircle2, Lock, Search } from "lucide-react";
import { cn } from "@/lib/utils";

export type SidebarChapter = { id: string; name: string; lessons: { id: string; title: string }[] };

export function LessonSidebar({ chapters, currentId, doneIds, locked }: { chapters: SidebarChapter[]; currentId: string; doneIds: string[]; locked: boolean }) {
  const [q, setQ] = useState("");
  const done = useMemo(() => new Set(doneIds), [doneIds]);
  const numbered = useMemo(() => {
    let n = 0;
    return chapters.map((c) => ({ ...c, lessons: c.lessons.map((l) => ({ ...l, n: ++n })) }));
  }, [chapters]);
  const term = q.trim().toLowerCase();
  const visible = numbered
    .map((c) => ({ ...c, lessons: c.lessons.filter((l) => !term || l.title.toLowerCase().includes(term)) }))
    .filter((c) => c.lessons.length > 0);

  return (
    <div className="flex h-full flex-col">
      <div className="relative border-b p-3">
        <Search className="pointer-events-none absolute left-6 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
        <input
          value={q} onChange={(e) => setQ(e.target.value)} placeholder="Tìm bài giảng…" aria-label="Tìm bài giảng"
          className="h-9 w-full rounded-md border bg-card pl-8 pr-3 text-sm"
        />
      </div>
      <div className="flex-1 overflow-y-auto">
        {visible.length === 0 && <p className="p-4 text-sm text-muted-foreground">Không có bài phù hợp.</p>}
        {visible.map((c) => (
          <div key={c.id}>
            <p className="sticky top-0 bg-secondary px-4 py-2 text-xs font-semibold uppercase tracking-wide text-secondary-foreground">{c.name}</p>
            <ul>
              {c.lessons.map((l) => {
                const active = l.id === currentId;
                return (
                  <li key={l.id}>
                    <Link
                      href={`/learn/${l.id}`} aria-current={active ? "page" : undefined}
                      className={cn("flex items-center gap-3 border-l-4 px-3 py-2.5 text-sm hover:bg-secondary/60", active ? "border-primary bg-accent/50 font-medium" : "border-transparent")}
                    >
                      <span className="w-6 shrink-0 text-center text-xs font-semibold tabular-nums text-muted-foreground">{l.n}</span>
                      <span className="line-clamp-2 flex-1">{l.title}</span>
                      {locked ? <Lock className="h-3.5 w-3.5 shrink-0 text-muted-foreground" aria-label="Đang khóa" />
                        : done.has(l.id) ? <CheckCircle2 className="h-4 w-4 shrink-0 text-mint" aria-label="Đã hoàn thành" /> : null}
                    </Link>
                  </li>
                );
              })}
            </ul>
          </div>
        ))}
      </div>
    </div>
  );
}
