import { z } from "zod";

export const initUploadSchema = z.object({
  kind: z.enum(["video", "lessonfile", "document"]),
  fileName: z.string().min(1).max(255),
  mimeType: z.string().max(200).default(""),
  size: z.number().int().positive(),
});

const text = (max: number) => z.string().trim().max(max);

export const classSchema = z.object({
  name: text(120).min(1, "Nhập tên lớp"),
  description: text(1000).optional().transform((v) => v || null),
});
export const chapterSchema = z.object({ name: text(200).min(1, "Nhập tên chương") });
export const lessonSchema = z.object({
  title: text(200).min(1, "Nhập tên bài giảng"),
  description: text(4000).optional().transform((v) => v || null),
  lesson_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullable().optional().transform((v) => v ?? null),
});
export const announcementSchema = z.object({
  title: text(200).min(1, "Nhập tiêu đề"),
  body: text(5000).min(1, "Nhập nội dung"),
  is_pinned: z.boolean().default(false),
});
export const countdownSchema = z.object({
  label: text(120).min(1, "Nhập tên kỳ thi"),
  target_at: z.string().min(1, "Chọn ngày giờ").refine((v) => !Number.isNaN(Date.parse(v)), "Ngày giờ không hợp lệ"),
});
