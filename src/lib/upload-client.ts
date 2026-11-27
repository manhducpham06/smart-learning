/** Chỉ dùng ở trình duyệt. Upload lên signed URL của Supabase Storage với tiến độ thật và hủy được. */

export type InitResult = { bucket: string; path: string; signedUrl: string };

export async function initUpload(
  kind: "document" | "video" | "lessonfile",
  file: File
): Promise<InitResult> {
  const res = await fetch("/api/upload/init", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ kind, fileName: file.name, mimeType: file.type, size: file.size }),
  });
  const json = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(json.error ?? "Không bắt đầu được tải lên");
  return json as InitResult;
}

export function putWithProgress(
  signedUrl: string,
  file: File,
  onProgress: (pct: number) => void,
  signal: AbortSignal
): Promise<void> {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    // Cùng định dạng body mà supabase-js uploadToSignedUrl gửi
    const body = new FormData();
    body.append("cacheControl", "3600");
    body.append("", file);

    xhr.open("PUT", signedUrl);
    xhr.upload.onprogress = (e) => {
      if (e.lengthComputable) onProgress(Math.round((e.loaded / e.total) * 100));
    };
    xhr.onload = () => {
      if (xhr.status >= 200 && xhr.status < 300) return resolve();
      let msg = "Tải lên thất bại";
      try { msg = JSON.parse(xhr.responseText).message ?? msg; } catch { /* giữ thông báo mặc định */ }
      reject(new Error(msg));
    };
    xhr.onerror = () => reject(new Error("Mất kết nối khi tải lên"));
    xhr.onabort = () => reject(new DOMException("Đã hủy", "AbortError"));
    signal.addEventListener("abort", () => xhr.abort(), { once: true });
    if (signal.aborted) return xhr.abort();
    xhr.send(body);
  });
}

/** Đọc thời lượng thật của video ngay trên trình duyệt. */
export function readVideoDuration(file: File): Promise<number | null> {
  return new Promise((resolve) => {
    const url = URL.createObjectURL(file);
    const v = document.createElement("video");
    v.preload = "metadata";
    v.onloadedmetadata = () => {
      const d = isFinite(v.duration) ? Math.round(v.duration) : null;
      URL.revokeObjectURL(url);
      resolve(d);
    };
    v.onerror = () => { URL.revokeObjectURL(url); resolve(null); };
    v.src = url;
  });
}
