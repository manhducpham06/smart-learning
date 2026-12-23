import { Brand } from "@/components/brand";
import { SupportLinksFooter } from "@/components/auth/support-links";
import { StudyAnimation } from "@/components/auth/study-animation";

export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="grid min-h-screen lg:grid-cols-2">
      {/* Nửa trái: toàn bộ là ảnh chuyển động */}
      <aside className="relative hidden overflow-hidden bg-gradient-to-br from-[#f3efff] via-[#faf7ff] to-[#eefcf2] lg:block">
        <StudyAnimation className="absolute inset-0 h-full w-full" />
        <Brand className="absolute left-8 top-7 z-10" />
      </aside>
      <main className="flex flex-col items-center px-5 py-10">
        <div className="my-auto w-full max-w-md">
          <Brand className="mb-8 lg:hidden" />
          {children}
        </div>
        <SupportLinksFooter />
      </main>
    </div>
  );
}
