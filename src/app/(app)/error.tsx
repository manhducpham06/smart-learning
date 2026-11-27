"use client";

import { Button } from "@/components/ui/button";

export default function ErrorPage({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <div className="mx-auto max-w-md rounded-lg border bg-card p-8 text-center shadow-soft">
      <h2 className="text-lg font-semibold">Đã có lỗi xảy ra</h2>
      <p className="mt-2 text-sm text-muted-foreground">Không tải được trang này. Hãy thử lại; nếu lỗi lặp lại, kiểm tra cấu hình Supabase và các file migration.</p>
      <Button className="mt-5" onClick={reset}>Thử lại</Button>
    </div>
  );
}
