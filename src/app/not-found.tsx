import Link from "next/link";
import { buttonVariants } from "@/components/ui/button";

export default function NotFound() {
  return (
    <main className="grid min-h-screen place-items-center px-5 text-center">
      <div>
        <p className="text-sm font-medium text-primary">404</p>
        <h1 className="mt-2 text-2xl font-semibold">Không tìm thấy trang</h1>
        <p className="mt-2 text-sm text-muted-foreground">Nội dung không tồn tại hoặc bạn không có quyền xem.</p>
        <Link href="/dashboard" className={buttonVariants({ className: "mt-6" })}>Về trang chủ</Link>
      </div>
    </main>
  );
}
