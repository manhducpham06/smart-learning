import Link from "next/link";

export const metadata = { title: "Điều khoản sử dụng" };

export default function TermsPage() {
  return (
    <main className="mx-auto max-w-2xl px-5 py-14">
      <Link href="/" className="text-sm text-primary hover:underline">← Trang chủ</Link>
      <h1 className="mt-4 text-3xl font-semibold">Điều khoản sử dụng</h1>
      <p className="mt-2 text-sm text-muted-foreground">
        Đây là bản điều khoản mẫu để hệ thống hoạt động. Hãy thay bằng nội dung do bạn hoặc tư vấn pháp lý soạn trước khi vận hành công khai.
      </p>
      <div className="mt-8 space-y-6 text-sm leading-relaxed">
        <section>
          <h2 className="font-semibold">1. Nội dung tải lên</h2>
          <p className="mt-1">Bạn chỉ được tải lên tài liệu, video mà bạn sở hữu hoặc có quyền chia sẻ. Nội dung vi phạm bản quyền, độc hại hoặc không phù hợp sẽ bị gỡ bỏ.</p>
        </section>
        <section>
          <h2 className="font-semibold">2. Kiểm duyệt</h2>
          <p className="mt-1">Tài liệu đóng góp vào Tài liệu chung được hiển thị ngay. Quản trị viên có quyền gỡ nội dung hoặc khóa tài khoản vi phạm.</p>
        </section>
        <section>
          <h2 className="font-semibold">3. Tài khoản</h2>
          <p className="mt-1">Bạn chịu trách nhiệm bảo mật thông tin đăng nhập của mình.</p>
        </section>
        <section>
          <h2 className="font-semibold">4. Dữ liệu cá nhân</h2>
          <p className="mt-1">Chúng tôi lưu họ tên, email và dữ liệu học tập của bạn để vận hành dịch vụ, không bán cho bên thứ ba.</p>
        </section>
      </div>
    </main>
  );
}
