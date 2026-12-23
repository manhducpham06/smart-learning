import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { getExt, matchesMagicBytes } from "@/lib/files";

/** Lấy kích thước thật của object từ Storage (không tin số liệu client gửi). */
export async function getObjectSize(supabase: SupabaseClient, bucket: string, path: string): Promise<number | null> {
  const i = path.lastIndexOf("/");
  const folder = path.slice(0, i);
  const name = path.slice(i + 1);
  const { data, error } = await supabase.storage.from(bucket).list(folder, { search: name, limit: 5 });
  if (error) return null;
  const obj = data?.find((o) => o.name === name);
  const size = (obj?.metadata as { size?: number } | undefined)?.size;
  return typeof size === "number" ? size : null;
}

/** Đọc 16 byte đầu qua Range request để kiểm tra chữ ký file, không tải cả file. */
export async function readHead(supabase: SupabaseClient, bucket: string, path: string): Promise<Uint8Array | null> {
  const { data } = await supabase.storage.from(bucket).createSignedUrl(path, 60);
  if (!data?.signedUrl) return null;
  const res = await fetch(data.signedUrl, { headers: { Range: "bytes=0-31" } });
  if (!res.ok && res.status !== 206) return null;
  return new Uint8Array(await res.arrayBuffer()).slice(0, 32);
}

/**
 * Quét mã độc qua dịch vụ ngoài (tùy chọn). Bật bằng biến MALWARE_SCAN_URL.
 * Hợp đồng: POST JSON { url, fileName, size } (url là signed URL sống 5 phút), header Authorization: Bearer $MALWARE_SCAN_TOKEN nếu có.
 * Dịch vụ trả JSON { infected: boolean, signature?: string }. Trả về lỗi (HTTP != 2xx, timeout) coi là KHÔNG an toàn.
 * Chưa cấu hình thì bỏ qua (chỉ còn kiểm tra loại file và magic bytes).
 */
async function scanForMalware(
  supabase: SupabaseClient, bucket: string, path: string, fileName: string, size: number
): Promise<{ clean: true } | { clean: false; reason: string }> {
  const endpoint = process.env.MALWARE_SCAN_URL;
  if (!endpoint) return { clean: true };
  try {
    const { data } = await supabase.storage.from(bucket).createSignedUrl(path, 300);
    if (!data?.signedUrl) return { clean: false, reason: "Không tạo được liên kết để quét" };
    const res = await fetch(endpoint, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        ...(process.env.MALWARE_SCAN_TOKEN ? { Authorization: `Bearer ${process.env.MALWARE_SCAN_TOKEN}` } : {}),
      },
      body: JSON.stringify({ url: data.signedUrl, fileName, size }),
      signal: AbortSignal.timeout(45_000),
    });
    if (!res.ok) return { clean: false, reason: "Dịch vụ quét mã độc không phản hồi hợp lệ" };
    const body = (await res.json()) as { infected?: boolean };
    return body.infected === false ? { clean: true } : { clean: false, reason: "File bị phát hiện chứa mã độc" };
  } catch {
    return { clean: false, reason: "Không quét được file, vui lòng thử lại sau" };
  }
}

export async function verifyUploadedObject(
  supabase: SupabaseClient, bucket: string, path: string, fileName: string
): Promise<{ ok: true; size: number } | { ok: false; error: string }> {
  const size = await getObjectSize(supabase, bucket, path);
  if (size == null || size <= 0) return { ok: false, error: "Không tìm thấy file đã tải lên" };
  const head = await readHead(supabase, bucket, path);
  if (!head || !matchesMagicBytes(getExt(fileName), head)) {
    await supabase.storage.from(bucket).remove([path]);
    return { ok: false, error: "Nội dung file không khớp định dạng khai báo, file đã bị từ chối" };
  }
  const scan = await scanForMalware(supabase, bucket, path, fileName, size);
  if (!scan.clean) {
    await supabase.storage.from(bucket).remove([path]);
    return { ok: false, error: `${scan.reason}. File đã bị từ chối.` };
  }
  return { ok: true, size };
}

/** Trích văn bản để phục vụ tìm kiếm. Giới hạn độ dài chỉ áp dụng cho CHỈ MỤC tìm kiếm, không ảnh hưởng việc đọc tài liệu. */
export async function extractText(
  supabase: SupabaseClient, bucket: string, path: string, ext: string
): Promise<{ text: string | null; pages: number | null }> {
  const LIMIT = 200_000;
  try {
    const { data } = await supabase.storage.from(bucket).createSignedUrl(path, 120);
    if (!data?.signedUrl) return { text: null, pages: null };

    if (ext === "txt") {
      const res = await fetch(data.signedUrl, { headers: { Range: "bytes=0-1048575" } });
      return { text: (await res.text()).slice(0, LIMIT), pages: null };
    }

    if (ext === "pdf") {
      const res = await fetch(data.signedUrl);
      if (!res.ok) return { text: null, pages: null };
      const buf = new Uint8Array(await res.arrayBuffer());

      // Đếm trang bằng pdf-lib (thuần JavaScript, chạy ổn trên Vercel), tách riêng khỏi việc trích văn bản
      let pages: number | null = null;
      try {
        const { PDFDocument } = await import("pdf-lib");
        pages = (await PDFDocument.load(buf, { ignoreEncryption: true, updateMetadata: false, throwOnInvalidObject: false })).getPageCount();
      } catch {
        // Không đếm được bằng pdf-lib thì thử bằng pdfjs bên dưới
      }

      let text: string | null = null;
      try {
        const pdfjs = await import("pdfjs-dist/legacy/build/pdf.mjs");
        const doc = await pdfjs.getDocument({ data: buf, useSystemFonts: true, isEvalSupported: false }).promise;
        let all = "";
        for (let p = 1; p <= doc.numPages && all.length < LIMIT; p++) {
          const page = await doc.getPage(p);
          const content = await page.getTextContent();
          all += content.items.map((it) => ("str" in it ? it.str : "")).join(" ") + "\n";
        }
        pages ??= doc.numPages;
        await doc.destroy();
        text = all.replace(/\u0000/g, "").slice(0, LIMIT) || null;
      } catch {
        // Không trích được văn bản thì thôi, vẫn giữ số trang
      }
      return { text, pages };
    }
  } catch {
    // Trích xuất thất bại không được làm hỏng việc đăng tài liệu
  }
  return { text: null, pages: null };
}
