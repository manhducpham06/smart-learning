import type { Metadata, Viewport } from "next";
import { Be_Vietnam_Pro } from "next/font/google";
import { Toaster } from "sonner";
import "./globals.css";
import { HolidayEffects } from "@/components/holiday-effects";
import { ClickSound } from "@/components/click-sound";

const font = Be_Vietnam_Pro({
  subsets: ["latin", "vietnamese"],
  weight: ["400", "500", "600", "700"],
  variable: "--font-sans",
  display: "swap",
});

export const metadata: Metadata = {
  title: { default: "TaiLieuOnThi", template: "%s · TaiLieuOnThi" },
  authors: [{ name: "ManhDucPham" }],
  description: "Học online: video bài giảng, tài liệu và bài tập theo từng lớp, từng chương.",
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: "#7a1a33",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="vi" className={font.variable}>
      <body className="min-h-screen font-sans">
        {children}
        <ClickSound />
        <HolidayEffects />
        <Toaster position="top-right" richColors closeButton />
      </body>
    </html>
  );
}
