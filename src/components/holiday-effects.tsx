"use client";

import { useEffect, useState } from "react";
import { ChristmasMusic } from "@/components/christmas-music";
import { usePathname } from "next/navigation";
import { HolidayModel } from "@/components/holiday-model";

type Holiday = { id: string; greeting: string; icons: string[]; from: string; to: string };

// from/to: "MM-DD" lặp lại hằng năm, "YYYY-MM-DD" cho ngày âm lịch (cần thêm sau năm 2030).
const HOLIDAYS: Holiday[] = [
  { id: "noel", greeting: "Giáng sinh an lành!", icons: ["❄", "❅", "❆"], from: "12-15", to: "12-26" },
  { id: "namMoi", greeting: "Chúc mừng năm mới!", icons: ["🎉", "✨", "🎊"], from: "12-31", to: "01-02" },
  ...([["2027-01-30", "2027-02-10"], ["2028-01-19", "2028-01-30"], ["2029-02-06", "2029-02-17"], ["2030-01-26", "2030-02-06"]] as const)
    .map(([from, to]) => ({ id: "tet", greeting: "Chúc mừng Tết Nguyên Đán!", icons: ["🌸", "🌼", "🧧"], from, to })),
  { id: "valentine", greeting: "Valentine ngọt ngào!", icons: ["💖", "💕", "🌹"], from: "02-14", to: "02-14" },
  { id: "phuNu", greeting: "Chúc mừng ngày Quốc tế Phụ nữ!", icons: ["🌷", "🌸", "💐"], from: "03-08", to: "03-08" },
  { id: "thongNhat", greeting: "Mừng lễ 30/4 và 1/5!", icons: ["⭐", "🎆"], from: "04-30", to: "05-01" },
  { id: "quocKhanh", greeting: "Mừng Quốc khánh 2/9!", icons: ["⭐", "🎆"], from: "09-02", to: "09-02" },
  ...(["2027-09-15", "2028-10-03", "2029-09-22", "2030-09-12"] as const)
    .map((day) => ({ id: "trungThu", greeting: "Trung thu vui vẻ!", icons: ["🏮", "🥮", "🌕"], from: day, to: day })),
  { id: "phuNuVN", greeting: "Chúc mừng ngày 20/10!", icons: ["🌹", "💐"], from: "10-20", to: "10-20" },
  { id: "halloween", greeting: "Happy Halloween!", icons: ["🎃", "🦇", "👻"], from: "10-31", to: "10-31" },
  { id: "nhaGiao", greeting: "Tri ân thầy cô 20/11!", icons: ["🌻", "📚", "💐"], from: "11-20", to: "11-20" },
];

/** Ngày lễ đang diễn ra theo giờ Việt Nam. */
function findHoliday(): Holiday | null {
  const today = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Ho_Chi_Minh", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date());
  return HOLIDAYS.find((h) => {
    const now = h.from.length === 5 ? today.slice(5) : today;
    return h.from <= h.to ? now >= h.from && now <= h.to : now >= h.from || now <= h.to;
  }) ?? null;
}

const CSS = `
.hl{position:fixed;inset:0;pointer-events:none;overflow:hidden;z-index:40}
.hl i{position:absolute;top:-40px;font-style:normal;animation:hl-fall linear infinite}
.hl-noel i{color:#8ec9f5;text-shadow:0 0 6px #fff}
.hl-hello{position:absolute;pointer-events:auto;bottom:16px;right:16px;padding:8px 18px;border-radius:999px;background:#7a1a33;color:#ffd666;font-weight:700;box-shadow:0 4px 18px rgb(122 26 51/.35)}
.hl-tree{position:absolute;bottom:68px;right:24px;width:130px;height:180px}
@keyframes hl-fall{to{transform:translate(60px,110vh) rotate(360deg)}}
@media (prefers-reduced-motion:reduce){.hl i,`;

// Màn hình đăng nhập, đăng ký và phòng gọi video giữ nguyên, không có hiệu ứng.
const PLAIN_PAGES = ["/login", "/register", "/forgot-password", "/reset-password", "/rooms/"];

export function HolidayEffects() {
  const pathname = usePathname();
  const [holiday, setHoliday] = useState<Holiday | null>(null);

  useEffect(() => {
    // Thêm ?hieuung=noel (hoặc tet, trungThu, …) vào địa chỉ để xem thử.
    const preview = new URLSearchParams(window.location.search).get("hieuung");
    const check = () => setHoliday(HOLIDAYS.find((h) => h.id === preview) ?? findHoliday());
    check();
    const timer = setInterval(check, 60_000); // qua ngày lễ là tự tắt
    return () => clearInterval(timer);
  }, []);

  if (!holiday || PLAIN_PAGES.some((p) => pathname.startsWith(p))) return null;
  return (
    <div className={`hl hl-${holiday.id}`}>
      <style>{CSS}</style>
      {Array.from({ length: 28 }, (_, n) => (
        <i key={n} style={{ left: `${(n * 37) % 100}%`, fontSize: 12 + ((n * 7) % 16), animationDuration: `${8 + ((n * 5) % 9)}s`, animationDelay: `-${(n * 13) % 17}s` }}>
          {holiday.icons[n % holiday.icons.length]}
        </i>
      ))}
      {holiday.id === "noel" && (
        <>
          <HolidayModel src="/animations/tree.glb" className="hl-tree" angle={0} spin />
        </>
      )}
      {holiday.id === "noel" ? <ChristmasMusic label={holiday.greeting} /> : <span className="hl-hello">{holiday.greeting}</span>}
    </div>
  );
}
