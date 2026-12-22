-- 0009: Đề thi dạng bảng: chương/chủ đề và số thứ tự
alter table public.documents
  add column if not exists chapter text check (char_length(chapter) <= 150),
  add column if not exists sort_order int check (sort_order > 0);
create index if not exists documents_chapter_idx on public.documents(subject_id, chapter, sort_order);
