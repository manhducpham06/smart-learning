import { requireUser } from "@/lib/auth";

export default async function LearnLayout({ children }: { children: React.ReactNode }) {
  await requireUser();
  return <div className="min-h-screen bg-background">{children}</div>;
}
