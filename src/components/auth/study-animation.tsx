"use client";

import { useEffect, useRef } from "react";

const LOTTIE_CDN = "https://cdnjs.cloudflare.com/ajax/libs/lottie-web/5.12.2/lottie.min.js";

type LottieAnim = { destroy: () => void; goToAndStop: (v: number, f?: boolean) => void; addEventListener: (e: string, cb: () => void) => void };
type LottieLib = { loadAnimation: (o: Record<string, unknown>) => LottieAnim };

function loadLottie(): Promise<LottieLib> {
  const w = window as unknown as { lottie?: LottieLib };
  if (w.lottie) return Promise.resolve(w.lottie);
  return new Promise((resolve, reject) => {
    const existing = document.querySelector<HTMLScriptElement>("script[data-lottie]");
    const s = existing ?? document.createElement("script");
    s.addEventListener("load", () => (w.lottie ? resolve(w.lottie) : reject(new Error("lottie missing"))));
    s.addEventListener("error", () => reject(new Error("Không tải được thư viện lottie từ CDN")));
    if (!existing) {
      s.src = LOTTIE_CDN;
      s.async = true;
      s.dataset.lottie = "1";
      document.head.appendChild(s);
    }
  });
}

/** Ảnh động Lottie (public/animations/study.json) — tải thư viện từ CDN, không cần npm install. */
export function StudyAnimation({ className }: { className?: string }) {
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    let anim: LottieAnim | null = null;
    let cancelled = false;
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    loadLottie()
      .then((lottie) => {
        if (cancelled || !ref.current) return;
        return fetch("/animations/study.json")
          .then((r) => r.json())
          .then((animationData) => {
            if (cancelled || !ref.current) return;
            const a = lottie.loadAnimation({
              container: ref.current,
              renderer: "svg",
              loop: true,
              autoplay: !reduce,
              animationData,
              rendererSettings: { preserveAspectRatio: "xMidYMid meet" },
            });
            if (reduce) a.addEventListener("DOMLoaded", () => a.goToAndStop(60, true));
            anim = a;
          });
      })
      .catch((e) => console.error("[StudyAnimation]", e));

    return () => { cancelled = true; anim?.destroy(); };
  }, []);

  return <div ref={ref} className={className} role="img" aria-label="Minh họa học trực tuyến" />;
}
