import {
  FieldPath,
  type Firestore,
  type DocumentData,
} from "firebase-admin/firestore";
import { overtimeNameHash, overtimeNameKey } from "./overtime-personnel";

export class OvertimePurgeError extends Error {
  constructor(
    message: string,
    public status = 409,
  ) {
    super(message);
  }
}
export type OvertimePurgeInput = {
  personId: string;
  name: string;
  updatedAt: string;
  deletedAt: string;
  confirmation: string;
};
export async function purgeUnusedOvertimePerson(
  db: Firestore,
  actorId: string,
  input: OvertimePurgeInput,
) {
  if (
    !actorId ||
    !input ||
    !/^[\w-]{1,200}$/.test(input.personId || "") ||
    typeof input.name !== "string" ||
    !overtimeNameKey(input.name) ||
    input.name.length > 150 ||
    typeof input.updatedAt !== "string" ||
    input.updatedAt.length > 80 ||
    typeof input.deletedAt !== "string" ||
    input.deletedAt.length > 80 ||
    input.confirmation !== "KALICI SİL"
  )
    throw new OvertimePurgeError(
      "Kalıcı silme onayı veya kayıt bilgileri geçersiz.",
      400,
    );
  const nameKey = overtimeNameKey(input.name),
    hash = await overtimeNameHash(input.name);
  const auditRef = db.collection("overtimePersonnelEvents").doc();
  return db.runTransaction(
    async (tx) => {
      const actor = await tx.get(db.collection("users").doc(actorId));
      if (!actor.exists)
        throw new OvertimePurgeError("ERP hesabı bulunamadı.", 403);
      const user = actor.data()!;
      const role =
        user.role === "Admin"
          ? null
          : await tx.get(db.collection("roles").doc(user.role));
      const allowed = (permission: string) =>
        user.role === "Admin" ||
        (user.customPermissions?.[permission] ??
          role?.data()?.permissions?.[permission]) === true;
      if (
        ![
          "view_overtime",
          "manage_overtime_personnel",
          "purge_overtime_personnel",
        ].every(allowed)
      )
        throw new OvertimePurgeError(
          "Kalıcı personel silme yetkiniz yok.",
          403,
        );
      const ref = db.collection("overtimePersonnel").doc(input.personId),
        selected = await tx.get(ref);
      if (!selected.exists)
        throw new OvertimePurgeError(
          "Personel zaten kaldırılmış. Listeyi yenileyin.",
        );
      const current = selected.data()!;
      if (
        !current.deleted ||
        current.active !== false ||
        overtimeNameKey(current.name || "") !== nameKey ||
        (current.updatedAt || "") !== input.updatedAt ||
        (current.deletedAt || "") !== input.deletedAt
      )
        throw new OvertimePurgeError(
          "Personel değişti veya geri yüklendi. Listeyi yenileyin.",
        );
      if (
        input.personId.startsWith("user-") ||
        current.userId ||
        current.linkedAt
      )
        throw new OvertimePurgeError(
          "ERP hesabı veya hesap eşleştirmesi olan personel kalıcı silinemez.",
        );
      const bounded = (snapshot: { size: number }, cap: number) => {
        if (snapshot.size >= cap)
          throw new OvertimePurgeError(
            "Güvenli silme kontrolü kayıt sınırına ulaştı. Kalıcı silme yapılmadı; personel arşivde korundu.",
          );
      };
      // Full-name matching must include legacy records without normalizedName.
      // These bounded audits run only on an explicit purge, never on page load.
      const accounts = await tx.get(
        db.collection("users").select("name").limit(2001),
      );
      bounded(accounts, 2001);
      if (
        accounts.docs.some(
          (item) => overtimeNameKey(item.data().name || "") === nameKey,
        )
      )
        throw new OvertimePurgeError(
          "Aynı ad-soyadda ERP hesabı bulundu. Personel kalıcı silinemez.",
        );
      const personnel = await tx.get(
        db.collection("overtimePersonnel").limit(2001),
      );
      bounded(personnel, 2001);
      const aliases = personnel.docs.filter(
        (item) => overtimeNameKey(item.data().name || "") === nameKey,
      );
      if (
        !aliases.length ||
        aliases.length > 100 ||
        aliases.some(
          (item) =>
            !item.data().deleted ||
            item.data().active !== false ||
            item.id.startsWith("user-") ||
            item.data().userId ||
            item.data().linkedAt,
        )
      )
        throw new OvertimePurgeError(
          "Aynı isimde aktif veya hesaba bağlı personel kaydı var. Kalıcı silinemez.",
        );
      const ids = new Set(aliases.map((item) => item.id));
      const links = await tx.get(
        db
          .collection("overtimeAccountLinks")
          .select("personId", "personIds")
          .limit(2001),
      );
      bounded(links, 2001);
      if (
        links.docs.some(
          (item) =>
            ids.has(item.data().personId) ||
            (item.data().personIds || []).some((id: string) => ids.has(id)),
        )
      )
        throw new OvertimePurgeError(
          "Bu personelin hesap eşleştirmesi var. Kalıcı silinemez.",
        );
      const used = () => {
        throw new OvertimePurgeError(
          "Bu personel mesai işlemlerinde kullanılmış. Geçmişi korumak için yalnızca arşivde tutulabilir.",
        );
      };
      for (const id of ids) {
        const slots = await tx.get(
          db
            .collection("overtimeSlots")
            .orderBy(FieldPath.documentId())
            .startAt(`${id}--`)
            .endAt(`${id}--\uf8ff`)
            .limit(1),
        );
        if (!slots.empty) used();
        const approved = await tx.get(
          db
            .collection("overtimeApprovedRows")
            .where("row.personId", "==", id)
            .limit(1),
        );
        if (!approved.empty) used();
      }
      const hasRows = (data: DocumentData | undefined) => {
        if (
          !Array.isArray(data?.rows) ||
          data.rows.some(
            (row: { personId?: unknown }) =>
              !row || typeof row.personId !== "string" || !row.personId,
          )
        )
          throw new OvertimePurgeError(
            "Bazı mesai kayıtları doğrulanamadı. Kalıcı silme yapılmadı; kayıt arşivde korundu.",
          );
        return data.rows.some((row: { personId: string }) =>
          ids.has(row.personId),
        );
      };
      // Keep rejected, soft-deleted and edited-away history protected as well.
      const requests = await tx.get(
        db.collection("overtimeRequests").select("rows").limit(1001),
      );
      bounded(requests, 1001);
      if (requests.docs.some((item) => hasRows(item.data()))) used();
      const events = await tx.get(
        db.collectionGroup("events").select("previous.rows").limit(3001),
      );
      bounded(events, 3001);
      if (
        events.docs.some(
          (item) =>
            /^overtimeRequests\/[^/]+\/events\/[^/]+$/.test(item.ref.path) &&
            item.data().previous !== undefined &&
            hasRows(item.data().previous),
        )
      )
        used();
      const indexRef = db.collection("overtimePersonnelNames").doc(hash),
        index = await tx.get(indexRef);
      if (index.data()?.personId && !ids.has(index.data()!.personId))
        throw new OvertimePurgeError(
          "Personel ad kaydı değişti. Listeyi yenileyin.",
        );
      // The query and document reads above are in the same transaction: restoring
      // a person or inserting a concurrent reference cannot race the deletion.
      for (const item of aliases) tx.delete(item.ref);
      if (index.exists) tx.delete(indexRef);
      tx.set(auditRef, {
        action: "Kullanılmamış deneme personeli kalıcı silindi",
        personId: input.personId,
        personIds: [...ids],
        name: current.name,
        actorId,
        actorName: String(user.name || "Yetkili"),
        at: new Date().toISOString(),
      });
      return { deletedCount: aliases.length };
    },
    { maxAttempts: 2 },
  );
}
