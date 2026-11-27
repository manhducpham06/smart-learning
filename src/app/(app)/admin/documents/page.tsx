import { DocumentManager, type AdminDoc, type Category } from "@/components/admin/document-manager";
import { PageHeader } from "@/components/ui/misc";
import { createClient } from "@/lib/supabase/server";

export const metadata = { title: "Quản lý tài liệu chung" };

type Raw = Omit<AdminDoc, "subject_name" | "exam_name" | "uploader_name"> & {
  subject: { name: string } | null; exam: { name: string } | null; uploader: { full_name: string } | null;
};

export default async function AdminDocumentsPage() {
  const supabase = await createClient();
  const [d, c] = await Promise.all([
    supabase.from("documents")
      .select("id,title,file_ext,file_size,is_published,download_count,created_at,subject:doc_categories!subject_id(name),exam:doc_categories!exam_id(name),uploader:profiles!created_by(full_name)")
      .order("created_at", { ascending: false }).limit(200),
    supabase.from("doc_categories").select("id,kind,name").order("position").order("name"),
  ]);
  const docs: AdminDoc[] = ((d.data ?? []) as unknown as Raw[]).map(({ subject, exam, uploader, ...x }) => ({
    ...x, subject_name: subject?.name ?? null, exam_name: exam?.name ?? null, uploader_name: uploader?.full_name ?? null,
  }));
  return (
    <div>
      <PageHeader title="Tài liệu chung" description="Mọi người đều đóng góp được. Tại đây bạn quản lý danh mục môn, kỳ thi và gỡ tài liệu vi phạm." />
      <DocumentManager docs={docs} categories={(c.data ?? []) as Category[]} />
    </div>
  );
}
