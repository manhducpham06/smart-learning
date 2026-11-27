"use client";

import { useEffect, useRef, useState } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { Search } from "lucide-react";

/** Ô tìm kiếm (debounce 350 ms). Giữ nguyên các bộ chọn môn/kỳ thi đang chọn trên URL. */
export function DocSearch() {
  const router = useRouter();
  const pathname = usePathname();
  const sp = useSearchParams();
  const [q, setQ] = useState(sp.get("q") ?? "");
  const first = useRef(true);

  useEffect(() => {
    if (first.current) { first.current = false; return; }
    const t = setTimeout(() => {
      const next = new URLSearchParams(sp.toString());
      next.delete("page");
      if (q.trim()) next.set("q", q.trim()); else next.delete("q");
      router.push(`${pathname}?${next.toString()}`);
    }, 350);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [q]);

  return (
    <div className="relative">
      <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
      <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Tìm tài liệu (gõ không dấu cũng được)…" aria-label="Tìm tài liệu" className="h-10 w-full rounded-md border border-input bg-card pl-9 pr-3 text-sm" />
    </div>
  );
}
