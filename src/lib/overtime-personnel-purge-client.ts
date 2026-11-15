import { auth } from "@/lib/firebase/config";
import type { OvertimePerson } from "./overtime";

export async function purgeOvertimePerson(person: OvertimePerson) {
  const user = auth.currentUser;
  if (!user || user.isAnonymous)
    throw new Error("Kalıcı silme için mevcut e-posta oturumu gerekli.");
  const response = await fetch("/api/overtime/personnel/purge", {
    method: "POST",
    cache: "no-store",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${await user.getIdToken()}`,
    },
    body: JSON.stringify({
      personId: person.id,
      name: person.name,
      updatedAt: person.updatedAt || "",
      deletedAt: person.deletedAt || "",
      confirmation: "KALICI SİL",
    }),
    signal: AbortSignal.timeout(45000),
  });
  if (
    !(response.headers.get("content-type") || "").includes("application/json")
  )
    throw new Error(
      "Silme sonucu doğrulanamadı. Listeyi yenileyip kontrol edin.",
    );
  const result = await response.json();
  if (!response.ok) throw new Error(result.error || "Kayıt kalıcı silinemedi.");
  return result as { deletedCount: number };
}
