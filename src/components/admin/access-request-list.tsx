"use client";

import { decideClassAccessAction, revokeClassAccessAction } from "@/app/(app)/admin/actions";
import { useAct } from "@/components/admin/use-act";
import { Button } from "@/components/ui/button";
import { formatDate } from "@/lib/utils";

export type AccessRow = { id: string; status: "pending" | "approved" | "rejected"; requestedAt: string; className: string; name: string; email: string };

const LABEL = { pending: "Chờ duyệt", approved: "Đã duyệt", rejected: "Đã từ chối" } as const;

function Group({ title, rows, empty, children }: { title: string; rows: AccessRow[]; empty: string; children: (r: AccessRow) => React.ReactNode }) {
  return (
    <section className="mb-8">
      <h2 className="mb-3 text-base font-semibold">{title} <span className="text-sm font-normal text-muted-foreground">({rows.length})</span></h2>
      {rows.length === 0 ? <p className="rounded-xl border bg-card p-4 text-sm text-muted-foreground">{empty}</p> : (
        <ul className="divide-y overflow-hidden rounded-xl border bg-card">
          {rows.map((r) => (
            <li key={r.id} className="flex flex-wrap items-center gap-3 px-4 py-3">
              <div className="min-w-0 flex-1">
                <p className="truncate font-medium">{r.name}{r.email && <span className="ml-2 text-xs font-normal text-muted-foreground">{r.email}</span>}</p>
                <p className="truncate text-sm text-muted-foreground">{r.className} · {formatDate(r.requestedAt)}</p>
              </div>
              <span className="rounded-full bg-secondary px-2.5 py-0.5 text-xs">{LABEL[r.status]}</span>
              <div className="flex gap-2">{children(r)}</div>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

export function AccessRequestList({ rows }: { rows: AccessRow[] }) {
  const { act, pending } = useAct();
  const by = (s: AccessRow["status"]) => rows.filter((r) => r.status === s);
  return (
    <div>
      <Group title="Đang chờ duyệt" rows={by("pending")} empty="Chưa có yêu cầu nào.">
        {(r) => (<>
          <Button size="sm" disabled={pending} onClick={() => act(() => decideClassAccessAction(r.id, "approved"), "Đã duyệt, học viên xem được khóa học")}>Duyệt</Button>
          <Button size="sm" variant="outline" disabled={pending} onClick={() => act(() => decideClassAccessAction(r.id, "rejected"), "Đã từ chối")}>Từ chối</Button>
        </>)}
      </Group>
      <Group title="Đã được xem" rows={by("approved")} empty="Chưa duyệt học viên nào.">
        {(r) => <Button size="sm" variant="outline" disabled={pending} onClick={() => confirm(`Thu hồi quyền xem “${r.className}” của ${r.name}?`) && act(() => revokeClassAccessAction(r.id), "Đã thu hồi quyền xem")}>Thu hồi</Button>}
      </Group>
      <Group title="Đã từ chối" rows={by("rejected")} empty="Không có.">
        {(r) => (<>
          <Button size="sm" variant="outline" disabled={pending} onClick={() => act(() => decideClassAccessAction(r.id, "approved"), "Đã duyệt")}>Duyệt lại</Button>
          <Button size="sm" variant="ghost" disabled={pending} onClick={() => act(() => revokeClassAccessAction(r.id), "Đã xóa")}>Xóa</Button>
        </>)}
      </Group>
    </div>
  );
}
