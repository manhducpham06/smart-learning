// Danh sách định dạng được phép. Dùng chung cho client (kiểm tra sớm) và server (kiểm tra bắt buộc).

export type DocumentKind = "pdf" | "word" | "powerpoint" | "excel" | "text" | "archive" | "image";

export const DOCUMENT_TYPES: Record<string, { mime: string[]; kind: DocumentKind; label: string }> = {
  pdf:  { mime: ["application/pdf"], kind: "pdf", label: "PDF" },
  doc:  { mime: ["application/msword"], kind: "word", label: "Word" },
  docx: { mime: ["application/vnd.openxmlformats-officedocument.wordprocessingml.document"], kind: "word", label: "Word" },
  ppt:  { mime: ["application/vnd.ms-powerpoint"], kind: "powerpoint", label: "PowerPoint" },
  pptx: { mime: ["application/vnd.openxmlformats-officedocument.presentationml.presentation"], kind: "powerpoint", label: "PowerPoint" },
  xls:  { mime: ["application/vnd.ms-excel"], kind: "excel", label: "Excel" },
  xlsx: { mime: ["application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"], kind: "excel", label: "Excel" },
  txt:  { mime: ["text/plain"], kind: "text", label: "Văn bản" },
  zip:  { mime: ["application/zip", "application/x-zip-compressed"], kind: "archive", label: "ZIP" },
  png:  { mime: ["image/png"], kind: "image", label: "Hình ảnh" },
  jpg:  { mime: ["image/jpeg"], kind: "image", label: "Hình ảnh" },
  jpeg: { mime: ["image/jpeg"], kind: "image", label: "Hình ảnh" },
  webp: { mime: ["image/webp"], kind: "image", label: "Hình ảnh" },
};

export const VIDEO_TYPES: Record<string, string[]> = {
  mp4: ["video/mp4"],
  webm: ["video/webm"],
};

export const SUBTITLE_TYPES: Record<string, string[]> = {
  vtt: ["text/vtt"],
};

export const THUMBNAIL_TYPES: Record<string, string[]> = {
  png: ["image/png"], jpg: ["image/jpeg"], jpeg: ["image/jpeg"], webp: ["image/webp"],
};

export const MAX_DOCUMENT_BYTES = Number(process.env.NEXT_PUBLIC_MAX_DOCUMENT_MB ?? 50) * 1024 * 1024;
export const MAX_VIDEO_BYTES = Number(process.env.NEXT_PUBLIC_MAX_VIDEO_MB ?? 500) * 1024 * 1024;
export const MAX_THUMBNAIL_BYTES = 5 * 1024 * 1024;
export const MAX_SUBTITLE_BYTES = 2 * 1024 * 1024;

export function getExt(fileName: string): string {
  const i = fileName.lastIndexOf(".");
  return i < 0 ? "" : fileName.slice(i + 1).toLowerCase();
}

/** Trả về thông báo lỗi tiếng Việt, hoặc null nếu hợp lệ. */
export function validateDocumentFile(file: { name: string; type: string; size: number }): string | null {
  const ext = getExt(file.name);
  const def = DOCUMENT_TYPES[ext];
  if (!def) return `Định dạng .${ext || "?"} không được hỗ trợ`;
  // Một số trình duyệt để trống MIME của file Office/ZIP; chỉ từ chối khi MIME có nhưng sai
  if (file.type && !def.mime.includes(file.type)) return "Loại file không khớp với phần mở rộng";
  if (file.size <= 0) return "File rỗng";
  if (file.size > MAX_DOCUMENT_BYTES) return `File vượt quá giới hạn ${Math.round(MAX_DOCUMENT_BYTES / 1048576)} MB`;
  return null;
}

export function validateVideoFile(file: { name: string; type: string; size: number }): string | null {
  const ext = getExt(file.name);
  const mimes = VIDEO_TYPES[ext];
  if (!mimes) return "Chỉ hỗ trợ video MP4 hoặc WebM";
  if (file.type && !mimes.includes(file.type)) return "Loại file không khớp với phần mở rộng";
  if (file.size <= 0) return "File rỗng";
  if (file.size > MAX_VIDEO_BYTES) return `Video vượt quá giới hạn ${Math.round(MAX_VIDEO_BYTES / 1048576)} MB`;
  return null;
}

export function canPreviewInline(ext: string): "pdf" | "image" | "text" | null {
  const kind = DOCUMENT_TYPES[ext]?.kind;
  if (kind === "pdf") return "pdf";
  if (kind === "image") return "image";
  if (kind === "text") return "text";
  return null;
}

/**
 * Kiểm tra "magic bytes" ở đầu file để chống đổi đuôi file độc hại.
 * Nhận 16 byte đầu tiên. Trả về true nếu chữ ký khớp định dạng khai báo.
 */
export function matchesMagicBytes(ext: string, head: Uint8Array): boolean {
  const starts = (...b: number[]) => b.every((v, i) => head[i] === v);
  switch (ext) {
    case "pdf":  return starts(0x25, 0x50, 0x44, 0x46); // %PDF
    case "png":  return starts(0x89, 0x50, 0x4e, 0x47);
    case "jpg":
    case "jpeg": return starts(0xff, 0xd8, 0xff);
    case "webp": return starts(0x52, 0x49, 0x46, 0x46) && head[8] === 0x57 && head[9] === 0x45; // RIFF....WE
    case "zip":
    case "docx":
    case "pptx":
    case "xlsx": return starts(0x50, 0x4b); // PK
    case "doc":
    case "ppt":
    case "xls":  return starts(0xd0, 0xcf, 0x11, 0xe0); // OLE2
    case "mp4":  return head[4] === 0x66 && head[5] === 0x74 && head[6] === 0x79 && head[7] === 0x70; // ftyp
    case "webm": return starts(0x1a, 0x45, 0xdf, 0xa3);
    case "txt":
    case "vtt":  return !head.includes(0); // văn bản không chứa byte NUL
    default: return false;
  }
}
