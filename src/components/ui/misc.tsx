import { cn } from "@/lib/utils";

export function PageHeader({ title, description, actions, className }: { title: string; description?: string; actions?: React.ReactNode; className?: string }) {
  return (
    <div className={cn("mb-6 flex flex-wrap items-end justify-between gap-3", className)}>
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">{title}</h1>
        {description && <p className="mt-1 text-sm text-muted-foreground">{description}</p>}
      </div>
      {actions && <div className="flex items-center gap-2">{actions}</div>}
    </div>
  );
}

export function ProgressBar({ value, className, tone = "primary" }: { value: number; className?: string; tone?: "primary" | "mint" | "gold" }) {
  const v = Math.max(0, Math.min(100, value));
  const colors = { primary: "bg-primary", mint: "bg-mint", gold: "bg-gold" };
  return (
    <div className={cn("h-2 overflow-hidden rounded-full bg-secondary", className)} role="progressbar" aria-valuenow={Math.round(v)} aria-valuemin={0} aria-valuemax={100}>
      <div className={cn("h-full rounded-full transition-all", colors[tone])} style={{ width: `${v}%` }} />
    </div>
  );
}

export function LockedNotice({ className }: { className?: string }) {
  return (
    <div className={cn("rounded-xl border border-amber-300 bg-amber-50 p-5 text-amber-950", className)} role="status">
      <p className="font-semibold">Tài khoản của bạn đang chờ quản trị viên duyệt</p>
      <p className="mt-1 text-sm">Bạn vẫn xem và tải được <b>Tài liệu chung</b>. Video bài giảng, tài liệu và bài tập của từng bài sẽ mở ngay khi tài khoản được duyệt.</p>
    </div>
  );
}
