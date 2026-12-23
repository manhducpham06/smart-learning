import { Facebook } from "lucide-react";
import type { SupportLinks } from "@/lib/support-links";
import { BRAND_OWNER } from "@/lib/brand";

function ZaloIcon() {
  return (
    <svg viewBox="0 0 48 48" className="h-7 w-7" aria-hidden>
      <rect width="48" height="48" rx="11" fill="#0068FF" />
      <text x="24" y="31" textAnchor="middle" fontSize="15" fontWeight="700" fill="#fff" fontFamily="Arial, sans-serif">Zalo</text>
    </svg>
  );
}

export function SupportLinksView({ facebook, zalo }: SupportLinks) {
  if (!facebook && !zalo) return null;
  const circle = "grid h-11 w-11 place-items-center rounded-full border bg-card shadow-sm transition-shadow hover:shadow-md";
  return (
    <footer className="mt-10 flex flex-col items-center gap-3 text-center">
      <p className="text-sm text-muted-foreground">Cần hỗ trợ? Liên hệ {BRAND_OWNER}</p>
      <div className="flex gap-3">
        {facebook && (
          <a href={facebook} target="_blank" rel="noopener noreferrer" aria-label={`Facebook của ${BRAND_OWNER}`} className={`${circle} text-[#1877F2]`}>
            <Facebook className="h-6 w-6" fill="currentColor" aria-hidden />
          </a>
        )}
        {zalo && (
          <a href={zalo} target="_blank" rel="noopener noreferrer" aria-label={`Zalo của ${BRAND_OWNER}`} className={circle}>
            <ZaloIcon />
          </a>
        )}
      </div>
    </footer>
  );
}
