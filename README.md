# Smart Learning

Website học online: **Khóa học** (Lớp → Chương → Bài giảng, mỗi bài có video, tài liệu, bài tập về nhà và video chữa bài) và **Tài liệu chung**. Không có dữ liệu giả: mọi thứ đến từ database và storage thật.

Next.js 15 + React 19 + TypeScript + Tailwind + Supabase (Auth, PostgreSQL, Storage) + Zod + Recharts.

## Quy tắc truy cập
| Đối tượng | Tài liệu chung (xem/tải) | Khung khóa học (tên lớp/chương/bài) | Video, tài liệu & bài tập của bài |
|---|---|---|---|
| Học viên **chưa duyệt** | xem, tải | thấy (bị khóa) | không |
| Học viên **đã duyệt** | xem, tải | thấy | xem, tải, ghi chú, hỏi đáp |
| **Admin** | toàn quyền | toàn quyền | toàn quyền |

Quyền được chặn ở database (RLS + storage policy), không chỉ ẩn nút ở giao diện.

## Cài đặt Supabase
1. SQL Editor, **dự án mới**: mở file `supabase/full_setup.sql`, dán toàn bộ và bấm Run (gộp sẵn 0001 → 0008). Nếu dự án đã chạy một số file trước đó, chỉ chạy tiếp các file còn thiếu trong `supabase/migrations` theo thứ tự số (0006 xóa các bảng nội dung cũ, giữ tài khoản).
2. Authentication → URL Configuration: Site URL và Redirect URL `http://localhost:3000/auth/callback`.
3. Dung lượng file: gói Free giới hạn 50 MB/file; đặt `NEXT_PUBLIC_MAX_VIDEO_MB` cho khớp.

## Chạy trên máy
```
copy .env.example .env.local      (điền khóa Supabase)
npm install
npm run typecheck
npm run dev
```

## Tạo admin đầu tiên
Đăng ký tài khoản bình thường rồi chạy trong SQL Editor:
```sql
update public.profiles set role = 'admin', is_approved = true
where id = (select id from auth.users where email = 'email-cua-ban@example.com');
```

## Quy trình của admin
1. **Quản trị → Chương trình**: tạo lớp, chương, bài. Bài mới nằm cuối chương; dùng mũi tên để sắp xếp, hoặc “Chuyển sang…” để đổi chương.
2. **Soạn bài**: tải video bài giảng, tài liệu, bài tập về nhà, video chữa bài. Bài mới ở dạng **Nháp**; bấm **Công khai** khi xong.
3. **Quản trị → Học viên**: duyệt tài khoản để học viên xem video.
4. **Tài liệu chung** (mọi tài khoản đều đóng góp được, phân theo Môn và Kỳ thi THPT/HSA/TSA; admin thêm/xóa danh mục và gỡ tài liệu vi phạm), **Thông báo & đếm ngược** (đếm ngược hiện trên trang chủ).

## Công cụ cho học viên
Đếm ngược kỳ thi, bấm giờ làm đề (lưu lịch sử), sổ tay, nhiều chất lượng hình ảnh, nhớ vị trí xem, biểu đồ thời gian học.

## Bảo mật
RLS mọi bảng; chỉ admin ghi nội dung; kiểm tra đuôi/MIME/dung lượng và magic bytes; bucket riêng tư + signed URL; rate limit trong PostgreSQL; service role chỉ ở server; tùy chọn quét mã độc qua `MALWARE_SCAN_URL`.

## Dọn file mồ côi
`GET /api/cron/cleanup-orphans` với `Authorization: Bearer $CRON_SECRET` (xem `vercel.json` ví dụ: `{"crons":[{"path":"/api/cron/cleanup-orphans","schedule":"0 3 * * *"}]}`).

## Giới hạn
- Video phát trực tiếp file đã tải lên (không tự mã hóa nhiều chất lượng).
- Chưa chạy `build` trong môi trường tạo mã (không có mạng): hãy chạy `npm run typecheck` và báo lỗi nếu có.
