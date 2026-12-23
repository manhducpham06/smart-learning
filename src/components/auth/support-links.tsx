import { SupportLinksView } from "@/components/auth/support-links-view";
import { getSupportLinks } from "@/lib/site-settings";

export async function SupportLinksFooter() {
  return <SupportLinksView {...(await getSupportLinks())} />;
}
