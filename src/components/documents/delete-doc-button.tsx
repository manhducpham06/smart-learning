"use client";

import { useRouter } from "next/navigation";
import { useTransition } from "react";
import { Trash2 } from "lucide-react";
import { toast } from "sonner";
import { deleteDocumentAction } from "@/app/(app)/documents/actions";

export function DeleteDocButton({ id, title }: { id: string; title: string }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  return (
    <button
      type="button" disabled={pending}
      onClick={() => {
        if (!confirm(`Xóa tài liệu “${title}”? File sẽ bị xóa vĩnh viễn.`)) return;
        start(async () => {
          const r = await deleteDocumentAction(id);
          if (!r.ok) return void toast.error(r.error);
          toast.success("Đã xóa tài liệu");
          router.refresh();
        });
      }}
      className="inline-flex h-8 items-center gap-1.5 rounded-md border px-3 text-xs text-destructive hover:bg-secondary disabled:opacity-50"
    ><Trash2 className="h-3.5 w-3.5" aria-hidden />Xóa</button>
  );
}
