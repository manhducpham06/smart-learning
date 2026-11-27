"use client";

import { Check, Lock, Unlock, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { setActiveAction, setApprovedAction } from "@/app/(app)/admin/actions";
import { useAct } from "./use-act";

export function MemberActions({ id, approved, active, compact }: { id: string; approved: boolean; active: boolean; compact?: boolean }) {
  const { act, pending } = useAct();
  return (
    <div className="flex flex-wrap gap-2">
      {approved ? (
        <Button size="sm" variant="outline" disabled={pending} onClick={() => act(() => setApprovedAction(id, false), "Đã thu hồi quyền xem video")}><X className="h-3.5 w-3.5" aria-hidden />Thu hồi</Button>
      ) : (
        <Button size="sm" variant="mint" disabled={pending || !active} onClick={() => act(() => setApprovedAction(id, true), "Đã duyệt tài khoản")}><Check className="h-3.5 w-3.5" aria-hidden />Duyệt</Button>
      )}
      {!compact && (
        <Button size="sm" variant="ghost" disabled={pending} onClick={() => { if (active && !confirm("Khóa tài khoản này? Người dùng sẽ không đăng nhập được.")) return; act(() => setActiveAction(id, !active), active ? "Đã khóa tài khoản" : "Đã mở khóa"); }}>
          {active ? <><Lock className="h-3.5 w-3.5" aria-hidden />Khóa</> : <><Unlock className="h-3.5 w-3.5" aria-hidden />Mở khóa</>}
        </Button>
      )}
    </div>
  );
}
