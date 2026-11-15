"use client";
import { Loader2 } from "lucide-react";
import { MyOvertime } from "@/components/my-overtime";
import { useStore } from "@/lib/store";

export default function MyOvertimePage() {
  const { currentUser, hasPermission, isLoading } = useStore();
  if (isLoading) return <Loader2 className="m-6 size-6 animate-spin" />;
  if (
    !currentUser ||
    !(hasPermission("view_own_overtime") || hasPermission("view_overtime"))
  )
    return (
      <p className="p-6">Mesailerinizi görüntüleme yetkiniz bulunmuyor.</p>
    );
  // This route never mounts management components or downloads the personnel directory.
  return (
    <main className="w-full min-w-0">
      <MyOvertime key={currentUser.id} ownerId={currentUser.id} />
    </main>
  );
}
