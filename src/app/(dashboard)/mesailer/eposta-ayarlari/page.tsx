"use client";

import Link from "next/link";
import { ArrowLeft, Loader2 } from "lucide-react";
import { OvertimeMailPanel } from "@/components/overtime-mail-panel";
import { Button } from "@/components/ui/button";
import { useStore } from "@/lib/store";

export default function OvertimeMailSettingsPage() {
  const { hasPermission, isLoading } = useStore();
  if (isLoading) return <Loader2 className="m-4 size-5 animate-spin" aria-label="Yükleniyor" />;
  if (!hasPermission("view_overtime") || !hasPermission("manage_overtime_email")) {
    return <p className="p-3 text-sm" role="alert">Mesai e-posta ayarlarını yönetme yetkiniz yok.</p>;
  }
  return <main className="grid w-full max-w-3xl gap-3">
    <header className="flex items-center gap-2">
      <Button asChild size="icon" variant="ghost" className="size-8"><Link href="/mesailer" aria-label="Mesai taleplerine dön"><ArrowLeft className="size-4" /></Link></Button>
      <h1 className="text-lg font-semibold sm:text-xl">Mesai E-posta Ayarları</h1>
    </header>
    <OvertimeMailPanel mode="settings" />
  </main>;
}
