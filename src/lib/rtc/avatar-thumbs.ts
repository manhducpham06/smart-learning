/** Ảnh xem trước của từng nhân vật 3D, vẽ một lần rồi dùng lại. */
let cache: Record<string, string> | null = null;
let loading: Promise<Record<string, string>> | null = null;

export function loadAvatarThumbs(): Promise<Record<string, string>> {
  if (cache) return Promise.resolve(cache);
  loading ??= (async () => {
    const { AVATARS, AvatarRenderer } = await import("./avatar3d");
    const out: Record<string, string> = {};
    for (const a of AVATARS) {
      try {
        const canvas = document.createElement("canvas");
        canvas.width = 320; canvas.height = 180;
        const r = new AvatarRenderer(canvas, a.kind);
        out[a.kind] = r.snapshot();
        r.dispose();
      } catch { /* bỏ qua nhân vật không vẽ được */ }
      await new Promise((res) => setTimeout(res, 0));
    }
    cache = out;
    return out;
  })();
  return loading;
}
