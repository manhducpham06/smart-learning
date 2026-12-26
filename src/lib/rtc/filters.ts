import type { AvatarKind } from "./avatar3d";
import { createBeautyGL } from "./beauty-gl";

export type FilterMode = { kind: "none" } | { kind: "beauty"; level: number } | { kind: "avatar"; avatar: AvatarKind };
export type FilterResult = { track: MediaStreamTrack | null; warning?: string };

const W = 640, H = 360, FPS = 30;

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

  /** Làm đẹp: ưu tiên WebGL (giữ nét, chỉ làm mịn vùng da); không có WebGL thì dùng cách nhẹ hơn. */
  private beauty() {
    const c = this.makeCanvas();
    c.width = 1280; c.height = 720;
    const gl = createBeautyGL(c);
    if (gl) {
      this.loop(() => { if (this.video.readyState >= 2) gl.draw(this.video, this.level); });
      const prev = this.stop;
      this.stop = () => { prev?.(); gl.dispose(); };
      return c.captureStream(FPS).getVideoTracks()[0];
    }
    const ctx = c.getContext("2d")!;
    const small = document.createElement("canvas");
    const sctx = small.getContext("2d")!;
    this.loop(() => {
      const vw = this.video.videoWidth, vh = this.video.videoHeight;
      if (this.video.readyState < 2 || !vw) return;
      if (c.width !== vw) { c.width = vw; c.height = vh; small.width = vw / 2; small.height = vh / 2; }
      ctx.globalAlpha = 1;
      ctx.drawImage(this.video, 0, 0);
      sctx.drawImage(this.video, 0, 0, small.width, small.height);
      ctx.imageSmoothingQuality = "high";
      ctx.globalAlpha = 0.12 + 0.2 * this.level;
      ctx.drawImage(small, 0, 0, c.width, c.height);
      ctx.globalCompositeOperation = "screen";
      ctx.globalAlpha = 1;
      ctx.fillStyle = `rgba(255, 220, 205, ${0.04 + 0.08 * this.level})`;
      ctx.fillRect(0, 0, c.width, c.height);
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
