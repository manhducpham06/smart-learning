import { CurriculumEditor } from "@/components/admin/curriculum-editor";
import { PageHeader } from "@/components/ui/misc";
import { getClassTree } from "@/lib/curriculum";

export const metadata = { title: "Chương trình học" };

export default async function CurriculumPage({ searchParams }: { searchParams: Promise<{ class?: string }> }) {
  const sp = await searchParams;
  const all = await getClassTree();
  const current = all.find((c) => c.id === sp.class) ?? all[0] ?? null;
  return (
    <div>
      <PageHeader title="Chương trình học" description="Tạo lớp, chương và bài giảng. Bài mới tự xếp xuống cuối chương; dùng mũi tên để sắp xếp lại, hoặc chuyển bài sang chương khác." />
      <CurriculumEditor
        classes={all.map((c) => ({ id: c.id, name: c.name, is_published: c.is_published, is_locked: !!c.is_locked }))}
        current={current && {
          id: current.id, name: current.name, description: current.description, is_published: current.is_published, is_locked: !!current.is_locked,
          chapters: current.chapters.map((ch) => ({ id: ch.id, name: ch.name, lessons: ch.lessons.map((l) => ({ id: l.id, title: l.title, is_published: l.is_published })) })),
        }}
      />
    </div>
  );
}
