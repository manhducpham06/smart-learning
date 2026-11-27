"use client";

import { useRouter } from "next/navigation";
import { useTransition } from "react";
import { toast } from "sonner";
import type { ActionResult } from "@/lib/types";

/** Chạy server action, báo lỗi/thành công bằng toast rồi làm mới dữ liệu. */
export function useAct() {
  const router = useRouter();
  const [pending, start] = useTransition();
  const act = (fn: () => Promise<ActionResult>, success?: string, after?: () => void) =>
    start(async () => {
      const r = await fn();
      if (!r.ok) return void toast.error(r.error);
      if (success) toast.success(success);
      after?.();
      router.refresh();
    });
  return { act, pending };
}
