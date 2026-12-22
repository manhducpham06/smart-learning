import { PageHeader } from "@/components/ui/misc";
import { requireUser } from "@/lib/auth";

export const metadata = { title: "Máy tính Casio" };

const CALCULATOR_URL = "https://rtinfewlinux.github.io/classpad/index.html?model=CY298";

export default async function CalculatorPage() {
  await requireUser();
  return (
    <div>
      <PageHeader title="Máy tính Casio" description="Máy tính mô phỏng Casio dùng ngay trên web." />
      <iframe
        title="Máy tính Casio"
        src={CALCULATOR_URL}
        className="h-[78vh] w-full rounded-xl border bg-card"
        sandbox="allow-scripts allow-same-origin allow-popups"
        referrerPolicy="no-referrer"
        allow="clipboard-read; clipboard-write"
      />
      <p className="mt-3 text-sm text-muted-foreground">
        Máy tính không hiện?{" "}
        <a className="text-primary underline" href={CALCULATOR_URL} target="_blank" rel="noopener noreferrer">Mở trong tab mới</a>.
      </p>
    </div>
  );
}
