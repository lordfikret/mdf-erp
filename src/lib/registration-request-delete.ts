import { doc, runTransaction } from "firebase/firestore";
import { db } from "@/lib/firebase/config";
import type { RegistrationRequest } from "./registration-requests";

export async function deleteRegistrationRequest(
  actorId: string,
  request: Pick<
    RegistrationRequest,
    "id" | "createdAt" | "status" | "reviewedAt"
  >,
) {
  if (!actorId || !/^[a-f0-9]{64}$/.test(request.id))
    throw new Error("Geçersiz kayıt talebi.");
  await runTransaction(db, async (tx) => {
    const actor = await tx.get(doc(db, "users", actorId));
    if (!actor.exists()) throw new Error("Oturum bulunamadı.");
    const user = actor.data();
    const role =
      user.role === "Admin" ? null : await tx.get(doc(db, "roles", user.role));
    const allowed = (key: string) =>
      user.role === "Admin" ||
      (user.customPermissions?.[key] ?? role?.data()?.permissions?.[key]) ===
        true;
    if (
      !allowed("view_registration_requests") ||
      !allowed("delete_registration_requests")
    )
      throw new Error("Kayıt talebi silme yetkiniz yok.");
    const ref = doc(db, "registrationRequests", request.id),
      current = await tx.get(ref);
    if (!current.exists()) return;
    const value = current.data();
    if (
      value.createdAt !== request.createdAt ||
      value.status !== request.status ||
      (value.reviewedAt || "") !== (request.reviewedAt || "")
    )
      throw new Error("Bu talep değişti. Listeyi yenileyip tekrar deneyin.");
    // Delete only the application. Never touch users, Auth accounts, or rate limits.
    tx.delete(ref);
  });
}
