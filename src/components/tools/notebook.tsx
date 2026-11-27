"use client";

import Link from "next/link";
import { useRef, useState } from "react";
import { Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/input";
import { createClient } from "@/lib/supabase/client";
import { formatDuration, formatRelative } from "@/lib/utils";

export type NotebookNote = { id: string; body: string; timestamp_sec: number | null; created_at: string; lesson_id: string | null; lesson_title: string | null };

export function Notebook({ userId, initial }: { userId: string; initial: NotebookNote[] }) {
  const supabase = useRef(createClient()).current;
  const [notes, setNotes] = useState(initial);
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);

  const add = async () => {
    const body = text.trim(); if (!body) return;
    setBusy(true);
    const { data, error } = await supabase.from("notes").insert({ user_id: userId, body }).select("id,body,timestamp_sec,created_at,lesson_id").single();
    setBusy(false);
    if (error || !data) return void toast.error("Không lưu được");
    setNotes((n) => [{ ...(data as Omit<NotebookNote, "lesson_title">), lesson_title: null }, ...n]);
    setText("");
  };
  const del = async (id: string) => {
    const { error } = await supabase.from("notes").delete().eq("id", id);
    if (error) return void toast.error("Không xóa được");
    setNotes((n) => n.filter((x) => x.id !== id));
  };

  return (
    <div className="space-y-6">
      <div className="rounded-xl border bg-card p-4 shadow-soft">
        <Textarea value={text} onChange={(e) => setText(e.target.value)} maxLength={5000} placeholder="Viết ghi chú mới: công thức cần nhớ, việc cần làm…" aria-label="Ghi chú mới" />
        <Button className="mt-2" loading={busy} disabled={!text.trim()} onClick={add}>Lưu ghi chú</Button>
      </div>
      {notes.length === 0 ? <p className="text-center text-sm text-muted-foreground">Chưa có ghi chú nào.</p> : (
        <ul className="grid gap-3 md:grid-cols-2">
          {notes.map((n) => (
            <li key={n.id} className="rounded-xl border bg-card p-4 shadow-soft">
              <p className="whitespace-pre-wrap text-sm">{n.body}</p>
              <div className="mt-3 flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                {n.lesson_id && n.lesson_title && <Link href={`/learn/${n.lesson_id}`} className="rounded bg-accent px-1.5 py-0.5 font-medium text-accent-foreground hover:underline">{n.lesson_title}{n.timestamp_sec != null ? ` · ${formatDuration(n.timestamp_sec)}` : ""}</Link>}
                <span>{formatRelative(n.created_at)}</span>
                <button onClick={() => del(n.id)} aria-label="Xóa ghi chú" className="ml-auto hover:text-destructive"><Trash2 className="h-3.5 w-3.5" /></button>
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
