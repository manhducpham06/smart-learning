"use client";

import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useState } from "react";
import { Search } from "lucide-react";

export function MemberSearch() {
  const router = useRouter(); const path = usePathname(); const sp = useSearchParams();
  const [q, setQ] = useState(sp.get("q") ?? "");
  return (
    <form role="search" onSubmit={(e) => { e.preventDefault(); const n = new URLSearchParams(sp.toString()); n.delete("page"); if (q.trim()) n.set("q", q.trim()); else n.delete("q"); router.push(`${path}?${n.toString()}`); }} className="relative">
      <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
      <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Tìm theo tên…" aria-label="Tìm học viên" className="h-9 w-56 rounded-md border bg-card pl-9 pr-3 text-sm" />
    </form>
  );
}
