"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { saveSupportLinksAction } from "@/app/(app)/admin/actions";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input, Label } from "@/components/ui/input";
import { SupportLinksView } from "@/components/auth/support-links-view";
import { normalizeFacebook, normalizeZalo } from "@/lib/support-links";

export function SupportLinksForm({ initial }: { initial: { facebook: string; zalo: string } }) {
  const router = useRouter();
  const [facebook, setFacebook] = useState(initial.facebook);
  const [zalo, setZalo] = useState(initial.zalo);
  const [saving, setSaving] = useState(false);

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const r = await saveSupportLinksAction(facebook, zalo);
      if (!r.ok) return void toast.error(r.error);
      setFacebook(normalizeFacebook(facebook) ?? facebook);
      setZalo(normalizeZalo(zalo) ?? zalo);
      toast.success("Đã lưu. Link hiện ở màn hình đăng nhập.");
      router.refresh();
    } catch {
      toast.error("Không lưu được, hãy thử lại");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="grid gap-6 lg:grid-cols-2">
      <Card>
        <CardContent className="pt-6">
          <form onSubmit={save} className="space-y-5">
            <div className="space-y-1.5">
              <Label htmlFor="facebook">Link Facebook</Label>
              <Input id="facebook" inputMode="url" maxLength={250} placeholder="https://facebook.com/ten-cua-ban" value={facebook} onChange={(e) => setFacebook(e.target.value)} />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="zalo">Zalo</Label>
              <Input id="zalo" inputMode="url" maxLength={250} placeholder="Số điện thoại 0912345678 hoặc https://zalo.me/..." value={zalo} onChange={(e) => setZalo(e.target.value)} />
            </div>
            <p className="text-xs text-muted-foreground">Để trống ô nào thì biểu tượng đó sẽ ẩn đi.</p>
            <Button type="submit" loading={saving}>Lưu</Button>
          </form>
        </CardContent>
      </Card>
      <Card>
        <CardContent className="pt-6">
          <p className="mb-2 text-sm font-medium">Xem trước ở màn hình đăng nhập</p>
          <div className="rounded-lg bg-secondary/50 p-6">
            {normalizeFacebook(facebook) || normalizeZalo(zalo)
              ? <SupportLinksView facebook={normalizeFacebook(facebook) ?? ""} zalo={normalizeZalo(zalo) ?? ""} />
              : <p className="text-center text-sm text-muted-foreground">Chưa có link hợp lệ nào.</p>}
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
