"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";

/** Đánh dấu đã đọc thông báo khi mở trang. */
export function MarkSeen({ userId, hasUnread }: { userId: string; hasUnread: boolean }) {
  const router = useRouter();
  useEffect(() => {
    if (!hasUnread) return;
    void createClient().from("profiles").update({ announcements_seen_at: new Date().toISOString() }).eq("id", userId).then(() => router.refresh());
  }, [hasUnread, userId, router]);
  return null;
}
