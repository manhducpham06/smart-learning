"use client";

import { useEffect, useRef } from "react";

/** Phát tiếng "tách" ngắn khi bấm nút hoặc liên kết. */
export function ClickSound() {
  const audio = useRef<AudioContext | null>(null);

  useEffect(() => {
    const play = (e: MouseEvent) => {
      const el = (e.target as Element).closest?.("button, a, summary, [role=button]");
      if (!el || (el as HTMLButtonElement).disabled) return;
      const ctx = (audio.current ??= new AudioContext());
      void ctx.resume();
      const osc = ctx.createOscillator(), gain = ctx.createGain(), t = ctx.currentTime;
      osc.type = "triangle";
      osc.frequency.setValueAtTime(880, t);
      osc.frequency.exponentialRampToValueAtTime(440, t + 0.08);
      gain.gain.setValueAtTime(0.12, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.1);
      osc.connect(gain).connect(ctx.destination);
      osc.start(t);
      osc.stop(t + 0.1);
    };
    document.addEventListener("click", play, true);
    return () => document.removeEventListener("click", play, true);
  }, []);

  return null;
}
