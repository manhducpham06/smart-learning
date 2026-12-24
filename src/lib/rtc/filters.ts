import type { AvatarKind } from "./avatar3d";

export type FilterMode = { kind: "none" } | { kind: "beauty"; level: number } | { kind: "avatar"; avatar: AvatarKind };
export type FilterResult = { track: MediaStreamTrack | null; warning?: string };

const W = 640, H = 360, FPS = 24;

/** Biến luồng camera thành luồng đã xử lý: làm đẹp da hoặc nhân vật hoạt hình 3D. */
export class CameraFilter {
  private video = document.createElement("video");
  private canvas = document.createElement("canvas");
  private stop: (() => void) | null = null;
  private tracker: import("./face-tracker").FaceTracker | null = null;
  private level = 0.6;

  constructor(private camera: MediaStreamTrack | null) {
    this.video.muted = true;
    this.video.playsInline = true;
    if (camera) { this.video.srcObject = new MediaStream([camera]); void this.video.play().catch(() => {}); }
  }

  setBeautyLevel(level: number) { this.level = level; }

  async setMode(mode: FilterMode): Promise<FilterResult> {
    this.stop?.();
    this.stop = null;
    if (mode.kind === "none") return { track: this.camera };
    if (mode.kind === "beauty") {
      if (!this.camera) return { track: null, warning: "Chưa có camera để làm đẹp" };
      this.level = mode.level;
      return { track: this.beauty() };
    }
    return this.avatar(mode.avatar);
  }

  private makeCanvas() {
    this.canvas.remove();
    this.canvas = document.createElement("canvas");
    this.canvas.width = W; this.canvas.height = H;
    return this.canvas;
  }

  private loop(step: () => void) {
    let alive = true, last = 0, id = 0;
    const tick = (t: number) => {
      if (!alive) return;
      if (t - last >= 1000 / FPS - 2) { last = t; step(); }
      id = requestAnimationFrame(tick);
    };
    id = requestAnimationFrame(tick);
    this.stop = () => { alive = false; cancelAnimationFrame(id); };
  }

  /** Làm mềm da, sáng và ấm hơn: trộn ảnh gốc với bản mờ rồi phủ màu nhẹ (chạy được cả trên Safari). */
  private beauty() {
    const c = this.makeCanvas();
    const ctx = c.getContext("2d")!;
    const small = document.createElement("canvas");
    small.width = W / 4; small.height = H / 4;
    const sctx = small.getContext("2d")!;
    this.loop(() => {
      if (this.video.readyState < 2) return;
      const k = this.level;
      ctx.globalCompositeOperation = "source-over";
      ctx.globalAlpha = 1;
      ctx.drawImage(this.video, 0, 0, W, H);
      sctx.drawImage(this.video, 0, 0, small.width, small.height);
      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = "high";
      ctx.globalAlpha = 0.25 + 0.5 * k;
      ctx.drawImage(small, 0, 0, W, H);
      ctx.globalAlpha = 1;
      ctx.globalCompositeOperation = "screen";
      ctx.fillStyle = `rgba(255, 214, 200, ${0.06 + 0.14 * k})`;
      ctx.fillRect(0, 0, W, H);
      ctx.globalCompositeOperation = "source-over";
    });
    return c.captureStream(FPS).getVideoTracks()[0];
  }

  private async avatar(kind: AvatarKind): Promise<FilterResult> {
    const { AvatarRenderer } = await import("./avatar3d");
    const c = this.makeCanvas();
    const renderer = new AvatarRenderer(c, kind);
    let warning: string | undefined;
    if (this.camera && !this.tracker) {
      try {
        const { FaceTracker } = await import("./face-tracker");
        this.tracker = await FaceTracker.create();
      } catch {
        warning = "Không tải được bộ nhận diện khuôn mặt. Nhân vật sẽ tự nháy mắt nhưng chưa bắt chước bạn.";
      }
    }
    let n = 0;
    this.loop(() => {
      let pose = null;
      if (this.tracker && this.video.readyState >= 2 && n++ % 2 === 0) {
        try { pose = this.tracker.detect(this.video); } catch { pose = null; }
      }
      renderer.update(pose);
      renderer.render();
    });
    const prevStop = this.stop;
    this.stop = () => { prevStop?.(); renderer.dispose(); };
    return { track: c.captureStream(FPS).getVideoTracks()[0], warning };
  }

  dispose() {
    this.stop?.();
    this.tracker?.close();
    this.video.srcObject = null;
  }
}
