import Link from "next/link";
import { MemberActions } from "@/components/admin/member-actions";
import { MemberSearch } from "@/components/admin/member-search";
import { EmptyState } from "@/components/ui/card";
import { PageHeader } from "@/components/ui/misc";
import { createClient } from "@/lib/supabase/server";
import { cn, formatDate } from "@/lib/utils";
import { getEmails } from "../actions";

export const metadata = { title: "Học viên" };
const PAGE = 20;
const FILTERS = [["pending", "Chờ duyệt"], ["approved", "Đã duyệt"], ["locked", "Đã khóa"], ["all", "Tất cả"]] as const;

export default async function MembersPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const sp = await searchParams;
  const status = FILTERS.some(([k]) => k === sp.status) ? sp.status! : "pending";
  const page = Math.max(1, Number(sp.page) || 1);
  const supabase = await createClient();

  let q = supabase.from("profiles").select("id,full_name,role,is_active,is_approved,approved_at,created_at", { count: "exact" }).eq("role", "student");
  if (status === "pending") q = q.eq("is_approved", false).eq("is_active", true);
  if (status === "approved") q = q.eq("is_approved", true).eq("is_active", true);
  if (status === "locked") q = q.eq("is_active", false);
  if (sp.q) q = q.ilike("full_name", `%${sp.q.replace(/[%_,]/g, " ").trim()}%`);
  const { data, count } = await q.order("created_at", { ascending: false }).range((page - 1) * PAGE, page * PAGE - 1);
  const rows = data ?? [];
  const emails = await getEmails(rows.map((r) => r.id as string));
  const pages = Math.max(1, Math.ceil((count ?? 0) / PAGE));
  const href = (p: number, s = status) => `/admin/members?status=${s}${sp.q ? `&q=${encodeURIComponent(sp.q)}` : ""}${p > 1 ? `&page=${p}` : ""}`;

  return (
    <div>
      <PageHeader title="Học viên" description="Duyệt tài khoản để học viên xem được video bài giảng. Tài khoản chưa duyệt vẫn xem và tải được tài liệu chung." />
      <div className="mb-4 flex flex-wrap items-center gap-2">
        {FILTERS.map(([k, label]) => (
          <Link key={k} href={href(1, k)} className={cn("rounded-full border px-3 py-1 text-sm", status === k ? "border-primary bg-primary text-primary-foreground" : "bg-card hover:bg-secondary")}>{label}</Link>
        ))}
        <div className="ml-auto"><MemberSearch /></div>
      </div>
      {rows.length === 0 ? <EmptyState title="Không có tài khoản phù hợp" /> : (
        <div className="overflow-x-auto rounded-xl border bg-card shadow-soft">
          <table className="w-full text-sm">
            <thead className="bg-secondary/60 text-left text-xs uppercase tracking-wide text-muted-foreground">
              <tr><th className="px-4 py-2.5">Học viên</th><th className="px-4 py-2.5">Trạng thái</th><th className="px-4 py-2.5">Đăng ký</th><th className="px-4 py-2.5">Thao tác</th></tr>
            </thead>
            <tbody className="divide-y">
              {rows.map((r) => (
                <tr key={r.id as string}>
                  <td className="px-4 py-3"><p className="font-medium">{r.full_name}</p><p className="text-xs text-muted-foreground">{emails[r.id as string] ?? "—"}</p></td>
                  <td className="px-4 py-3">
                    {!r.is_active ? <span className="rounded-full bg-red-100 px-2 py-0.5 text-xs text-red-800">Đã khóa</span>
                      : r.is_approved ? <span className="rounded-full bg-accent px-2 py-0.5 text-xs text-accent-foreground">Đã duyệt</span>
                      : <span className="rounded-full bg-amber-100 px-2 py-0.5 text-xs text-amber-900">Chờ duyệt</span>}
                  </td>
                  <td className="px-4 py-3 text-xs text-muted-foreground">{formatDate(r.created_at as string)}</td>
                  <td className="px-4 py-3"><MemberActions id={r.id as string} approved={r.is_approved as boolean} active={r.is_active as boolean} /></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {pages > 1 && (
        <nav className="mt-4 flex items-center justify-center gap-3 text-sm" aria-label="Phân trang">
          {page > 1 ? <Link href={href(page - 1)} className="rounded-md border bg-card px-3 py-1.5">Trước</Link> : null}
          <span className="text-muted-foreground">Trang {page}/{pages}</span>
          {page < pages ? <Link href={href(page + 1)} className="rounded-md border bg-card px-3 py-1.5">Sau</Link> : null}
        </nav>
      )}
    </div>
  );
}
