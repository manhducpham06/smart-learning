import Link from "next/link";
import { GraduationCap } from "lucide-react";
import { BRAND_NAME, BRAND_OWNER } from "@/lib/brand";
import { cn } from "@/lib/utils";

export function Brand({ href = "/", tone = "dark", className }: { href?: string; tone?: "dark" | "light"; className?: string }) {
  return (
    <Link href={href} className={cn("flex items-center gap-2.5 font-semibold", tone === "light" ? "text-white" : "text-foreground", className)}>
      <span className="grid h-9 w-9 place-items-center rounded-xl bg-gold text-gold-foreground shadow-sm">
        <GraduationCap className="h-5 w-5" aria-hidden />
      </span>
      <span className="leading-tight">
        <span className={cn("brand-shine block text-lg font-bold tracking-tight", tone === "light" && "brand-shine-light")}>{BRAND_NAME}</span>
        <span className={cn("brand-shine block text-[11px]", tone === "light" && "brand-shine-light")}>© {BRAND_OWNER}</span>
      </span>
    </Link>
  );
}
