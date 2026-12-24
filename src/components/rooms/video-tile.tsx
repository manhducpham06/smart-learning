"use client";

import { useEffect, useRef } from "react";
import { MicOff } from "lucide-react";
import { cn } from "@/lib/utils";

export function VideoTile({ stream, name, muted, mic, cam, mirror, status, className }: {
  stream: MediaStream | null; name: string; muted?: boolean; mic: boolean; cam: boolean; mirror?: boolean; status?: string; className?: string;
}) {
  const ref = useRef<HTMLVideoElement>(null);
  useEffect(() => {
    const el = ref.current;
    if (el && el.srcObject !== stream) { el.srcObject = stream; void el.play().catch(() => {}); }
  }, [stream]);

  const show = !!stream && cam;
  return (
    <div className={cn("relative aspect-video overflow-hidden rounded-2xl bg-neutral-800 ring-1 ring-white/10", className)}>
      <video ref={ref} autoPlay playsInline muted={muted} className={cn("h-full w-full object-cover", mirror && "-scale-x-100", !show && "invisible")} />
      {!show && (
        <div className="absolute inset-0 grid place-items-center">
          <span className="grid h-20 w-20 place-items-center rounded-full bg-primary text-3xl font-semibold text-primary-foreground">{name.trim().charAt(0).toUpperCase() || "?"}</span>
        </div>
      )}
      {status && <p className="absolute inset-x-0 top-3 mx-auto w-fit max-w-[90%] rounded-full bg-black/60 px-3 py-1 text-xs">{status}</p>}
      <div className="absolute bottom-2 left-2 flex max-w-[85%] items-center gap-1.5 rounded-full bg-black/55 px-2.5 py-1 text-xs">
        {!mic && <MicOff className="h-3.5 w-3.5 text-red-400" aria-label="Đã tắt mic" />}
        <span className="truncate">{name}</span>
      </div>
    </div>
  );
}
