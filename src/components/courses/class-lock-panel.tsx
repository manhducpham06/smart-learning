"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Clock, Lock } from "lucide-react";
import { toast } from "sonner";
import { requestClassAccessAction } from "@/app/(app)/courses/actions";
import { Button } from "@/components/ui/button";

export function ClassLockPanel({ classId, className, status }: { classId: string; className: string; status: "none" | "pending" | "rejected" }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);

  const send = async () => {
    setBusy(true);
    try {
      const r = await requestClassAccessAction(classId);
      if (!r.ok) return void toast.error(r.error);
      toast.success("Đã gửi yêu cầu. Vui lòng chờ quản trị viên duyệt.");
      router.refresh();
    } catch {
      toast.error("Không gửi được yêu cầu, hãy thử lại");
    } finally {
      setBusy(false);
    }
  };

  const pending = status === "pending";
  return (
    <div role="status" className="rounded-2xl border border-gold/60 bg-accent/40 p-6 text-center">
      <span className="mx-auto grid h-14 w-14 place-items-center rounded-full bg-primary text-primary-foreground">
        {pending ? <Clock className="h-7 w-7" aria-hidden /> : <Lock className="h-7 w-7" aria-hidden />}
      </span>
      <h2 className="mt-4 text-lg font-semibold">{pending ? "Yêu cầu đang chờ duyệt" : "Khóa học đang bị khóa"}</h2>
      <p className="mx-auto mt-1 max-w-md text-sm text-muted-foreground">
        {pending
          ? `Quản trị viên sẽ xem yêu cầu mở khóa “${className}” của bạn. Khi được duyệt, bạn tải lại trang là học được ngay.`
          : status === "rejected"
            ? `Yêu cầu mở khóa “${className}” trước đó chưa được chấp nhận. Bạn có thể gửi lại yêu cầu.`
            : `Bạn cần gửi yêu cầu và được quản trị viên duyệt mới xem được video, tài liệu của “${className}”.`}
      </p>
      {!pending && <Button className="mt-5" onClick={send} loading={busy}>{status === "rejected" ? "Gửi lại yêu cầu" : "Gửi yêu cầu mở khóa"}</Button>}
    </div>
  );
}
