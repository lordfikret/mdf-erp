import {
  collection,
  doc,
  getDocs,
  limit,
  orderBy,
  query,
  runTransaction,
  startAfter,
  where,
  type QueryDocumentSnapshot,
  type Transaction,
} from "firebase/firestore";
import { db } from "@/lib/firebase/config";
import type { Permission } from "@/lib/permissions";
import {
  decideOvertimeRows,
  overtimeToday,
  validOvertimeDate,
  validateOvertimeDraft,
  type OvertimeDraft,
  type OvertimeEvent,
  type OvertimePerson,
  type OvertimeRecord,
  type OvertimeRow,
} from "./overtime";

const records = () => collection(db, "overtimeRequests");
const personnel = () => collection(db, "overtimePersonnel");
type Slot = { requestId: string; rowId: string; start: string; end: string };
async function reserveOvertime(
  tx: Transaction,
  requestId: string,
  before: OvertimeRow[],
  after: OvertimeRow[],
) {
  const keys = (row: OvertimeRow) =>
    [...new Set([row.date, row.endDate])].map(
      (day) => `${row.personId}--${day}`,
    );
  const allKeys = new Set([...before, ...after].flatMap(keys));
  const pending: { ref: ReturnType<typeof doc>; slots: Slot[] }[] = [];
  for (const key of allKeys) {
    const ref = doc(db, "overtimeSlots", key);
    const snapshot = await tx.get(ref);
    const slots: Slot[] = (snapshot.data()?.slots || []).filter(
      (slot: Slot) => slot.requestId !== requestId,
    );
    for (const row of after.filter(
      (row) => row.decision !== "rejected" && keys(row).includes(key),
    )) {
      const start = `${row.date}T${row.start}`,
        end = `${row.endDate}T${row.end}`;
      if (slots.some((slot) => start < slot.end && slot.start < end))
        throw new Error(
          `${row.name} için bu saatlerde başka bir mesai talebi var.`,
        );
      slots.push({ requestId, rowId: row.id, start, end });
    }
    pending.push({ ref, slots });
  }
  // All reads precede writes. Competing requests cannot reserve the same hours.
  return () => {
    for (const item of pending) tx.set(item.ref, { slots: item.slots });
  };
}
async function snapshotPersonnel(
  tx: Transaction,
  draft: OvertimeDraft,
  previous?: OvertimeRecord,
) {
  const people = new Map<string, OvertimePerson>();
  for (const row of draft.rows) {
    // Existing rows retain the original historical identity, even if the person
    // has since left the company or their directory entry has changed.
    const old = previous?.rows.find(
      (item) => item.id === row.id && item.personId === row.personId,
    );
    if (old || people.has(row.personId)) continue;
    const saved = await tx.get(doc(personnel(), row.personId));
    if (saved.exists()) {
      const person = saved.data() as OvertimePerson;
      if (person.active === false)
        throw new Error("Pasif personel yeni mesaiye eklenemez.");
      people.set(row.personId, person);
    } else if (row.personId.startsWith("user-")) {
      const user = await tx.get(doc(db, "users", row.personId.slice(5)));
      if (!user.exists()) throw new Error("Seçilen personel bulunamadı.");
      people.set(row.personId, {
        id: row.personId,
        name: user.data().name,
        department: "",
        code: "",
        active: true,
      });
    } else throw new Error("Seçilen personel bulunamadı.");
  }
  return {
    ...draft,
    rows: draft.rows.map((row) => {
      const person =
        previous?.rows.find(
          (item) => item.id === row.id && item.personId === row.personId,
        ) || people.get(row.personId)!;
      return {
        ...row,
        name: person.name,
        department: person.department,
        code: person.code,
        job: person.job || "",
      };
    }),
  };
}
async function authorize(
  tx: Transaction,
  actorId: string,
  permission: Permission,
) {
  if (!actorId) throw new Error("Oturum bulunamadı.");
  const snapshot = await tx.get(doc(db, "users", actorId));
  if (!snapshot.exists()) throw new Error("Kullanıcı bulunamadı.");
  const user = snapshot.data();
  const role =
    user.role === "Admin" ? null : await tx.get(doc(db, "roles", user.role));
  const allowed = (key: Permission) =>
    user.role === "Admin" ||
    (user.customPermissions?.[key] ?? role?.data()?.permissions?.[key]) ===
      true;
  if (!allowed("view_overtime") || !allowed(permission))
    throw new Error("Bu mesai işlemi için yetkiniz yok.");
  return { id: actorId, name: String(user.name || "Personel") };
}
export async function listOvertime(
  from: string,
  to: string,
  cursor?: QueryDocumentSnapshot,
) {
  if (!validOvertimeDate(from) || !validOvertimeDate(to) || from > to)
    throw new Error("Tarih aralığını kontrol edin.");
  const snap = await getDocs(
    query(
      records(),
      where("startDate", ">=", from),
      where("startDate", "<=", to),
      orderBy("startDate", "desc"),
      ...(cursor ? [startAfter(cursor)] : []),
      limit(50),
    ),
  );
  return {
    rows: snap.docs
      .map((item) => ({ ...item.data(), id: item.id }) as OvertimeRecord)
      .filter((row) => !row.deleted),
    cursor: snap.docs.at(-1),
    more: snap.size === 50,
  };
}
export async function listOvertimePersonnel() {
  // Separate personnel records never create or modify a login account.
  const [people, users] = await Promise.all([
    getDocs(query(personnel(), orderBy("name"), limit(2000))),
    getDocs(query(collection(db, "users"), orderBy("name"), limit(2000))),
  ]);
  const linked = new Set(
    people.docs.map((item) => item.data().userId).filter(Boolean),
  );
  const rows: OvertimePerson[] = people.docs.map(
    (item) => ({ ...item.data(), id: item.id }) as OvertimePerson,
  );
  users.docs.forEach((item) => {
    if (!linked.has(item.id))
      rows.push({
        id: `user-${item.id}`,
        userId: item.id,
        name: item.data().name || "",
        department: "",
        code: "",
        active: true,
      });
  });
  return {
    rows: rows.sort((a, b) => a.name.localeCompare(b.name, "tr")),
    capped: people.size === 2000 || users.size === 2000,
  };
}
export async function saveOvertimePerson(
  actorId: string,
  person: OvertimePerson,
) {
  const name = person.name.trim(),
    department = person.department.trim(),
    code = person.code.trim();
  const job = (person.job || "").trim();
  if (
    !name ||
    name.length > 150 ||
    department.length > 120 ||
    code.length > 60 ||
    job.length > 120
  )
    throw new Error("Personel bilgilerini kontrol edin.");
  const ref = person.id.startsWith("user-")
    ? doc(personnel(), person.id)
    : person.id
      ? doc(personnel(), person.id)
      : doc(personnel());
  await runTransaction(db, async (tx) => {
    const actor = await authorize(tx, actorId, "manage_overtime_personnel");
    const existing = await tx.get(ref);
    tx.set(ref, {
      name,
      department,
      code,
      job,
      active: person.active !== false,
      ...(person.userId ? { userId: person.userId } : {}),
      updatedBy: actor.id,
      updatedAt: new Date().toISOString(),
      createdAt: existing.data()?.createdAt || new Date().toISOString(),
    });
  });
}
export function newOvertimeId() {
  return doc(records()).id;
}
export async function importOvertimePersonnel(
  actorId: string,
  people: OvertimePerson[],
) {
  if (!people.length || people.length > 1000)
    throw new Error("1–1.000 personel seçin.");
  // Stable source keys make a failed/partially completed import safe to retry.
  const { personnelKey } = await import("./overtime-personnel-import");
  const source = await Promise.all(
    people.map(async (person) => {
      const name = person.name.trim(),
        department = person.department.trim(),
        code = person.code.trim(),
        job = (person.job || "").trim();
      if (
        !name ||
        name.length > 150 ||
        department.length > 120 ||
        code.length > 60 ||
        job.length > 120
      )
        throw new Error("Geçersiz personel bilgisi.");
      const key = code
        ? `c:${personnelKey(code)}`
        : `n:${personnelKey(name)}:${personnelKey(department)}`;
      const hash = Array.from(
        new Uint8Array(
          await crypto.subtle.digest("SHA-256", new TextEncoder().encode(key)),
        ),
      )
        .map((x) => x.toString(16).padStart(2, "0"))
        .join("");
      return {
        ref: doc(
          personnel(),
          person.userId && person.id === `user-${person.userId}`
            ? person.id
            : `import-${hash}`,
        ),
        value: {
          name,
          department,
          code,
          job,
          active: true,
          ...(person.userId ? { userId: person.userId } : {}),
        },
      };
    }),
  );
  let count = 0;
  for (let offset = 0; offset < source.length; offset += 50) {
    const batch = source.slice(offset, offset + 50);
    count += await runTransaction(db, async (tx) => {
      const actor = await authorize(tx, actorId, "manage_overtime_personnel");
      const snapshots = await Promise.all(
        batch.map((item) => tx.get(item.ref)),
      );
      let saved = 0;
      batch.forEach((item, i) => {
        if (!snapshots[i].exists()) {
          tx.set(item.ref, {
            ...item.value,
            updatedBy: actor.id,
            updatedAt: new Date().toISOString(),
            createdAt: new Date().toISOString(),
          });
          saved++;
        }
      });
      return saved;
    });
  }
  return count;
}
export async function createOvertime(
  actorId: string,
  id: string,
  draft: OvertimeDraft,
) {
  const input = validateOvertimeDraft(draft),
    ref = doc(records(), id),
    eventRef = doc(collection(ref, "events"));
  await runTransaction(db, async (tx) => {
    const actor = await authorize(tx, actorId, "create_overtime");
    const existing = await tx.get(ref);
    // Same form submit/retry keeps its ID: it cannot create a second request.
    if (existing.exists()) {
      if (existing.data().createdBy !== actor.id)
        throw new Error("Kayıt numarası kullanılıyor.");
      const content = (value: OvertimeDraft) => JSON.stringify({ department: value.department, reason: value.reason, rows: value.rows.map(row => ({ id: row.id, personId: row.personId, date: row.date, start: row.start, end: row.end, endDate: row.endDate, breakMinutes: row.breakMinutes, note: row.note })) });
      if (content(existing.data() as OvertimeDraft) !== content(input)) throw new Error('Bu talep önceki göndermede kaydedilmiş. Listeyi yenileyin.');
      return;
    }
    const clean = await snapshotPersonnel(tx, input);
    const commitSlots = await reserveOvertime(tx, id, [], clean.rows);
    const at = new Date().toISOString();
    commitSlots();
    tx.set(ref, {
      ...clean,
      number: `MS-${overtimeToday().replaceAll("-", "")}-${id.slice(-6).toUpperCase()}`,
      revision: 1,
      startDate: [...clean.rows].sort((a, b) => a.date.localeCompare(b.date))[0]
        .date,
      endDate: [...clean.rows].sort((a, b) =>
        b.endDate.localeCompare(a.endDate),
      )[0].endDate,
      createdBy: actor.id,
      createdByName: actor.name,
      createdAt: at,
      updatedAt: at,
      deleted: false,
    });
    tx.set(eventRef, {
      action: "Talep oluşturuldu",
      actorName: actor.name,
      actorId: actor.id,
      at,
      detail: `${clean.rows.length} satır mesai talebi`,
    });
  });
}
type Change =
  | { kind: "edit"; draft: OvertimeDraft }
  | {
      kind: "review";
      ids: string[];
      decision: "approved" | "rejected";
      note: string;
    }
  | { kind: "delete" };
export async function changeOvertime(
  actorId: string,
  record: Pick<OvertimeRecord, "id" | "revision">,
  change: Change,
) {
  const required: Record<Change["kind"], Permission> = {
    edit: "edit_overtime",
    review: "approve_overtime",
    delete: "delete_overtime",
  };
  const ref = doc(records(), record.id),
    eventRef = doc(collection(ref, "events"));
  await runTransaction(db, async (tx) => {
    const actor = await authorize(tx, actorId, required[change.kind]);
    const snapshot = await tx.get(ref);
    if (!snapshot.exists() || snapshot.data().deleted)
      throw new Error("Mesai kaydı bulunamadı.");
    const old = snapshot.data() as OvertimeRecord;
    if (
      old.rows.some((row) => row.decision === "approved") &&
      change.kind !== "review"
    )
      throw new Error("Onaylanmış mesai değiştirilemez veya silinemez.");
    if (old.revision !== record.revision)
      throw new Error(
        "Bu talep başka bir kişi tarafından değiştirildi. Yenileyip tekrar deneyin.",
      );
    const at = new Date().toISOString();
    let update: Record<string, unknown> = {},
      action = "",
      detail = "";
    if (change.kind === "edit") {
      if (old.rows.some((row) => row.actualMinutes !== null))
        throw new Error(
          "Gerçekleşen süresi girilmiş talep düzenlenemez. Önce gerçekleşen süreleri temizleyin.",
        );
      const clean = await snapshotPersonnel(
        tx,
        validateOvertimeDraft(change.draft),
        old,
      );
      update = {
        ...clean,
        startDate: clean.rows.map((row) => row.date).sort()[0],
        endDate: clean.rows
          .map((row) => row.endDate)
          .sort()
          .at(-1),
      };
      action = "Talep düzenlendi";
      detail = "Onaylanmamış talep düzenlendi ve onaya gönderildi.";
    } else if (change.kind === "review") {
      update.rows = decideOvertimeRows(
        old.rows,
        change.ids,
        change.decision,
        change.note,
        actor.name,
        at,
      );
      action =
        change.decision === "approved" ? "Mesai onaylandı" : "Mesai reddedildi";
      detail = `${old.rows
        .filter((row) => change.ids.includes(row.id))
        .map((row) => row.name)
        .join(", ")}${change.note ? ` · ${change.note}` : ""}`;
    } else {
      update.deleted = true;
      action = "Talep silindi";
      detail =
        "Kayıt listeden kaldırıldı; işlem geçmişi ve kayıt arşivde korundu.";
    }
    const commitSlots = await reserveOvertime(
      tx,
      record.id,
      old.rows,
      change.kind === "delete"
        ? []
        : (update.rows as OvertimeRow[]) || old.rows,
    );
    commitSlots();
    if (change.kind === "review" && change.decision === "approved") {
      for (const row of (update.rows as OvertimeRow[]).filter((row) =>
        change.ids.includes(row.id),
      )) {
        tx.set(doc(db, "overtimeApprovedRows", `${record.id}--${row.id}`), {
          requestId: record.id,
          number: old.number,
          department: old.department,
          reason: old.reason,
          createdBy: old.createdBy,
          createdByName: old.createdByName,
          createdAt: old.createdAt,
          date: row.date,
          row,
        });
      }
    }
    tx.update(ref, { ...update, revision: old.revision + 1, updatedAt: at });
    tx.set(eventRef, {
      action,
      detail,
      actorName: actor.name,
      actorId: actor.id,
      at,
      revision: old.revision + 1,
      ...(change.kind === "edit"
        ? {
            previous: {
              department: old.department,
              reason: old.reason,
              rows: old.rows,
            },
          }
        : {}),
    });
  });
}
export async function listApprovedOvertime(
  from: string,
  to: string,
  cursor?: QueryDocumentSnapshot,
) {
  if (!validOvertimeDate(from) || !validOvertimeDate(to) || from > to)
    throw new Error("Tarih aralığını kontrol edin.");
  const snap = await getDocs(
    query(
      collection(db, "overtimeApprovedRows"),
      where("date", ">=", from),
      where("date", "<=", to),
      orderBy("date"),
      ...(cursor ? [startAfter(cursor)] : []),
      limit(100),
    ),
  );
  return {
    rows: snap.docs.map(
      (item) => ({ ...item.data(), id: item.id }) as ApprovedOvertimeRow,
    ),
    more: snap.size === 100,
    cursor: snap.docs.at(-1),
  };
}
export type ApprovedOvertimeRow = {
  id: string;
  requestId: string;
  number: string;
  department: string;
  reason: string;
  createdBy: string;
  createdByName: string;
  createdAt: string;
  date: string;
  row: OvertimeRow;
};
export async function overtimeHistory(
  id: string,
  cursor?: QueryDocumentSnapshot,
) {
  const snap = await getDocs(
    query(
      collection(db, "overtimeRequests", id, "events"),
      orderBy("at", "desc"),
      ...(cursor ? [startAfter(cursor)] : []),
      limit(10),
    ),
  );
  return {
    rows: snap.docs.map(
      (item) => ({ ...item.data(), id: item.id }) as OvertimeEvent,
    ),
    cursor: snap.docs.at(-1),
    more: snap.size === 10,
  };
}
