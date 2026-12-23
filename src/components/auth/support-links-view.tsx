import type { SupportLinks } from "@/lib/support-links";
import { BRAND_OWNER } from "@/lib/brand";

/** Logo Facebook: hình tròn xanh, chữ f trắng. */
function FacebookLogo() {
  return (
    <svg viewBox="0 0 48 48" className="h-full w-full" aria-hidden>
      <circle cx="24" cy="24" r="24" fill="#1877F2" />
      <path
        fill="#fff"
        d="M33.4 30.9 34.5 24h-6.6v-4.5c0-1.9.9-3.7 3.9-3.7h3V9.9s-2.7-.5-5.3-.5c-5.4 0-9 3.3-9 9.300V24h-6v6.900h6V47.600a24.300 24.300 0 0 0 7.400 0V30.900z"
      />
    </svg>
  );
}

/** Logo Zalo: ô vuông xanh bo góc, chữ Zalo trắng. */
function ZaloLogo() {
  return (
    <svg viewBox="0 0 48 48" className="h-full w-full" aria-hidden>
      <defs>
        <linearGradient id="zalo-bg" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#1A8BFF" />
          <stop offset="1" stopColor="#0068FF" />
        </linearGradient>
      </defs>
      <rect width="48" height="48" rx="12" fill="url(#zalo-bg)" />
      <text x="24" y="30" textAnchor="middle" fontSize="17" fontWeight="800" letterSpacing="-0.6" fill="#fff" fontFamily="'Arial Rounded MT Bold', Arial, Helvetica, sans-serif">
        Zalo
      </text>
    </svg>
  );
}

function SocialLink({ href, label, caption, round, halo, delay, children }: { href: string; label: string; caption: string; round?: boolean; halo: string; delay: string; children: React.ReactNode }) {
  const shape = round ? "rounded-full" : "rounded-[14px]";
  return (
    <a href={href} target="_blank" rel="noopener noreferrer" aria-label={label} title={label} style={{ animationDelay: delay }} className="social-float group flex w-20 flex-col items-center gap-1.5">
      <span className="relative block h-12 w-12 transition-transform duration-300 group-hover:scale-110 group-active:scale-95">
        <span aria-hidden className={`social-halo absolute inset-0 ${shape}`} style={{ "--halo": halo, animationDelay: delay } as React.CSSProperties} />
        <span className={`social-shine relative block h-full w-full overflow-hidden shadow-md ring-1 ring-black/5 group-hover:shadow-xl ${shape}`}>{children}</span>
      </span>
      <span className="text-xs font-medium text-muted-foreground transition-colors group-hover:text-foreground">{caption}</span>
    </a>
  );
}

/** Ngôi sao nhỏ lấp lánh nằm giữa hai biểu tượng. */
function Sparkle() {
  return (
    <svg viewBox="0 0 24 24" className="social-twinkle mt-3 h-5 w-5 self-start text-gold" aria-hidden>
      <path fill="currentColor" d="M12 1.500 14.300 9.700 22.500 12 14.300 14.300 12 22.500 9.700 14.300 1.500 12 9.700 9.700z" />
    </svg>
  );
}

export function SupportLinksView({ facebook, zalo }: SupportLinks) {
  if (!facebook && !zalo) return null;
  return (
    <footer className="mt-10 flex flex-col items-center gap-4 text-center">
      <p className="text-sm text-muted-foreground">Cần hỗ trợ? Liên hệ {BRAND_OWNER}</p>
      <div className="flex items-start justify-center gap-3">
        {facebook && <SocialLink href={facebook} label={`Facebook của ${BRAND_OWNER}`} caption="Facebook" round halo="#1877F2" delay="0s"><FacebookLogo /></SocialLink>}
        {facebook && zalo && <Sparkle />}
        {zalo && <SocialLink href={zalo} label={`Zalo của ${BRAND_OWNER}`} caption="Zalo" halo="#0068FF" delay="-1.6s"><ZaloLogo /></SocialLink>}
      </div>
    </footer>
  );
}
