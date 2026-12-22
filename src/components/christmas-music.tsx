"use client";

import { useEffect, useRef, useState } from "react";

/** Nhạc nền Giáng sinh: trình duyệt chặn tự phát nên chờ lần bấm đầu tiên; tự dừng khi có video đang chạy. */
export function ChristmasMusic({ label }: { label: string }) {
  const [on, setOn] = useState(true);
  const enabled = useRef(true);

  useEffect(() => {
    try { if (localStorage.getItem("noel-music") === "off") { enabled.current = false; setOn(false); } } catch {}
    const music = new Audio("/animations/noel.mp3");
    music.loop = true;
    music.volume = 0.35;

    const sync = () => {
      const video = [...document.querySelectorAll("video")].some((v) => !v.paused && !v.ended);
      if (!enabled.current || video) music.pause();
      else if (music.paused) music.play().catch(() => {});
    };

    document.addEventListener("click", sync);
    document.addEventListener("keydown", sync);
    // "play" không nổi bọt nên bắt ở pha capture để dừng nhạc ngay khi video chạy.
    document.addEventListener("play", sync, true);
    const timer = setInterval(sync, 500);
    return () => {
      clearInterval(timer);
      document.removeEventListener("click", sync);
      document.removeEventListener("keydown", sync);
      document.removeEventListener("play", sync, true);
      music.pause();
    };
  }, []);

  const toggle = () => {
    enabled.current = !on;
    setOn(!on);
    try { localStorage.setItem("noel-music", on ? "off" : "on"); } catch {}
  };

  return (
    <button type="button" className="hl-hello" onClick={toggle} aria-pressed={on} title={on ? "Bấm để tắt nhạc" : "Bấm để bật nhạc"}>
      {on ? "♫ " : ""}{label}
    </button>
  );
}
