import { redirect } from "next/navigation";
import { isSupabaseConfigured } from "@/lib/env";

export const metadata = { title: "Cấu hình hệ thống" };

export default function SetupPage() {
  if (isSupabaseConfigured()) redirect("/");

  return (
    <main className="mx-auto max-w-2xl px-5 py-16">
      <h1 className="text-2xl font-semibold">Cần kết nối Supabase</h1>
      <p className="mt-2 text-muted-foreground">
        Ứng dụng chưa tìm thấy thông tin kết nối. Hệ thống không dùng dữ liệu giả, nên cần một dự án Supabase thật để chạy.
      </p>
      <ol className="mt-6 list-decimal space-y-3 pl-5 text-sm leading-relaxed">
        <li>Tạo dự án tại <span className="font-medium">supabase.com</span> (gói Free là đủ để bắt đầu).</li>
        <li>Mở <span className="font-medium">SQL Editor</span>, chạy lần lượt hai file trong <code className="rounded bg-muted px-1">supabase/migrations</code>: <code className="rounded bg-muted px-1">0001_schema.sql</code> rồi <code className="rounded bg-muted px-1">0002_security_functions_rls.sql</code>.</li>
        <li>Sao chép <code className="rounded bg-muted px-1">.env.example</code> thành <code className="rounded bg-muted px-1">.env.local</code>, điền URL, anon key và service role key (Project Settings → API).</li>
        <li>Khởi động lại <code className="rounded bg-muted px-1">npm run dev</code>.</li>
      </ol>
      <p className="mt-6 text-sm text-muted-foreground">Chi tiết đầy đủ nằm trong README.md.</p>
    </main>
  );
}
