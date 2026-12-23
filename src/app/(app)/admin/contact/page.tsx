import { SupportLinksForm } from "@/components/admin/support-links-form";
import { PageHeader } from "@/components/ui/misc";
import { getSupportLinks } from "@/lib/site-settings";

export const metadata = { title: "Liên hệ hỗ trợ" };

export default async function AdminContactPage() {
  const links = await getSupportLinks();
  return (
    <div>
      <PageHeader title="Liên hệ hỗ trợ" description="Facebook và Zalo hiện ở cuối màn hình đăng nhập và đăng ký để mọi người liên hệ bạn." />
      <SupportLinksForm initial={links} />
    </div>
  );
}
