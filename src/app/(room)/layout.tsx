import { requireUser } from "@/lib/auth";

export default async function RoomLayout({ children }: { children: React.ReactNode }) {
  await requireUser();
  return <div className="min-h-screen bg-neutral-950">{children}</div>;
}
