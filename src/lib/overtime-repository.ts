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
import { prepareWorkflowNotification } from './workflow-notification-client';
import { overtimeCreationRange } from './overtime-request-list';
import {
  overtimeNameHash,
  overtimeNameKey,
  uniqueOvertimePersonnel,
} from "./overtime-personnel";
import {
  decideOvertimeRows,
  undoOvertimeDecision,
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

// Keep independent document reads inside the same transaction, without sending
// hundreds of requests at once from a phone connection.
const OVERTIME_READ_BATCH = 12;
async function readOvertimeBatch<T, R>(items: T[], read: (item: T) => Promise<R>) {
  const results: R[] = [];
  for (let index = 0; index < items.length; index += OVERTIME_READ_BATCH) {
    results.push(...await Promise.all(items.slice(index, index + OVERTIME_READ_BATCH).map(read)));
  }
  return results;
}

function transactionPersonnelReader(tx: Transaction) {
  const read = (id: string) => tx.get(doc(personnel(), id));
  const cache = new Map<string, ReturnType<typeof read>>();
  return (id: string) => {
    let result = cache.get(id);
    if (!result) {
      result = read(id);
      cache.set(id, result);
    }
    return result;
  };
}

const slotSignature = (slots: Slot[]) => slots.map(slot => JSON.stringify([slot.rowId, slot.start, slot.end])).sort().join("\n");

async function reserveOvertime(
  tx: Transaction,
  requestId: string,
  before: OvertimeRow[],
  after: OvertimeRow[],
  readPerson = transactionPersonnelReader(tx),
) {
  const personIds = [...new Set([...before, ...after].map(row => row.personId))];
  const people = await readOvertimeBatch(personIds, async personId => {
    const userId: string | undefined = personId.startsWith("user-")
      ? personId.slice(5)
      : (await readPerson(personId)).data()?.userId;
    return { personId, userId };
  });
  const userIds = [...new Set(people.flatMap(({ userId }) => userId ? [userId] : []))];
  const bindings = new Map(await readOvertimeBatch(userIds, async userId => {
    const binding = await tx.get(doc(db, "overtimeAccountLinks", userId));
    const linked = binding.data()?.personIds || [];
    if (!Array.isArray(linked) || linked.length > 100 ||
      linked.some(id => typeof id !== "string" || !/^[\w-]{1,200}$/.test(id)))
      throw new Error("Personel eşleştirmesi kontrol edilmeli.");
    return [userId, [...new Set<string>([`user-${userId}`, ...linked])]] as const;
  }));
  const aliases = new Map<string, readonly string[]>();
  for (const { personId, userId } of people) {
    const linked = userId ? bindings.get(userId) : undefined;
    aliases.set(personId, linked?.includes(personId) ? linked : [personId]);
  }
  const keys = (row: OvertimeRow) =>
    aliases
      .get(row.personId)!
      .flatMap((id) =>
        [...new Set([row.date, row.endDate])].map((day) => `${id}--${day}`),
      );
  const rowsByKey = new Map<string, OvertimeRow[]>();
  for (const row of before) for (const key of keys(row)) rowsByKey.set(key, []);
  for (const row of after) for (const key of keys(row)) {
    const rows = rowsByKey.get(key) || [];
    if (row.decision !== "rejected") rows.push(row);
    rowsByKey.set(key, rows);
  }
  if (rowsByKey.size > 350)
    throw new Error(
      "Bu talepte çok fazla personel/gün bağlantısı var. Talebi bölerek kaydedin.",
    );
  const pending = await readOvertimeBatch([...rowsByKey], async ([key, rows]) => {
    const ref = doc(db, "overtimeSlots", key);
    const snapshot = await tx.get(ref);
    const stored: Slot[] = snapshot.data()?.slots || [];
    const other = stored.filter(slot => slot.requestId !== requestId);
    const own: Slot[] = [];
    for (const row of rows) {
      const start = `${row.date}T${row.start}`,
        end = `${row.endDate}T${row.end}`;
      const overlaps = (slot: Slot) => start < slot.end && slot.start < end;
      if (other.some(overlaps) || own.some(overlaps))
        throw new Error(
          `${row.name} için bu saatlerde başka bir mesai talebi var.`,
        );
      own.push({ requestId, rowId: row.id, start, end });
    }
    const unchanged = slotSignature(own) === slotSignature(stored.filter(slot => slot.requestId === requestId));
    return { ref, slots: [...other, ...own], unchanged };
  });
  // All reads precede writes. Competing requests cannot reserve the same hours.
  return () => {
    for (const item of pending) if (!item.unchanged) tx.set(item.ref, { slots: item.slots });
  };
}
async function snapshotPersonnel(
  tx: Transaction,
  draft: OvertimeDraft,
  previous?: OvertimeRecord,
  readPerson = transactionPersonnelReader(tx),
) {
  const people = new Map<string, OvertimePerson>();
  // Existing rows retain their recorded identity; only new rows need a directory snapshot.
  const addedPeople = [...new Set(draft.rows.filter(row => !previous?.rows.some(
    item => item.id === row.id && item.personId === row.personId,
  )).map(row => row.personId))];
  const snapshots = await readOvertimeBatch(addedPeople, readPerson);
  const missingUsers: string[] = [];
  for (const [index, personId] of addedPeople.entries()) {
    const saved = snapshots[index];
    if (saved.exists()) {
      const person = saved.data() as OvertimePerson;
      if (person.active === false || person.deleted)
        throw new Error("Pasif personel yeni mesaiye eklenemez.");
      people.set(personId, person);
    } else if (personId.startsWith("user-")) {
      missingUsers.push(personId);
    } else throw new Error("Seçilen personel bulunamadı.");
  }
  const users = await readOvertimeBatch(missingUsers, personId => tx.get(doc(db, "users", personId.slice(5))));
  for (const [index, personId] of missingUsers.entries()) {
    const user = users[index];
    if (!user.exists()) throw new Error("Seçilen personel bulunamadı.");
    people.set(personId, { id: personId, name: user.data().name, department: "", code: "", active: true });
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
        section: person.section || '',
        code: person.code,
        job: person.job || "",
      };
    }),
  };
}
async function authorize(
  tx: Transaction,
  actorId: string,
  permission: Permission | Permission[],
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
  if (
    !allowed("view_overtime") ||
    !(Array.isArray(permission) ? permission : [permission]).some(allowed)
  )
    throw new Error("Bu mesai işlemi için yetkiniz yok.");
  return {
    id: actorId,
    name: String(user.name || "Personel"),
    hasPermission: allowed,
  };
}
export async function listOvertime(
  from: string,
  to: string,
  cursor?: QueryDocumentSnapshot,
) {
  if (!validOvertimeDate(from) || !validOvertimeDate(to) || from > to)
    throw new Error("Tarih aralığını kontrol edin.");
  const bounds = overtimeCreationRange(from, to);
  const snap = await getDocs(
    query(
      records(),
      where("createdAt", ">=", bounds.from),
      where("createdAt", "<", bounds.until),
      orderBy("createdAt", "desc"),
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
export async function listPendingOvertime() {
  const snap = await getDocs(
    query(
      records(),
      orderBy("createdAt", "desc"),
      limit(250),
    ),
  );
  return snap.docs
    .map((item) => ({ ...item.data(), id: item.id }) as OvertimeRecord)
    .filter((row) => !row.deleted && Array.isArray(row.rows) && row.rows.some((r) => r.decision === "pending"));
}
export async function listOvertimePersonnel() {
  const [people, users] = await Promise.all([
    getDocs(query(personnel(), orderBy("name"), limit(2000))),
    getDocs(query(collection(db, "users"), orderBy("name"), limit(2000))),
  ]);
  const entries = people.docs.map(
    (item) => ({ ...item.data(), id: item.id }) as OvertimePerson,
  );
  const accounts = users.docs.map((item) => ({
    id: "user-" + item.id,
    userId: item.id,
    name: item.data().name || "",
    department: "",
    job: "",
    code: "",
    active: true,
  }));
  return {
    rows: uniqueOvertimePersonnel(entries, accounts),
    capped: people.size === 2000 || users.size === 2000,
  };
}
export async function saveOvertimePerson(
  actorId: string,
  person: OvertimePerson,
  expected?: OvertimePerson,
) {
  const name = person.name.trim(),
    department = person.department.trim(),
    section = (person.section || '').trim(),
    job = (person.job || "").trim();
  if (
    !overtimeNameKey(name) ||
    name.length > 150 ||
    department.length > 120 ||
    section.length > 120 ||
    job.length > 120
  )
    throw new Error("Personel bilgilerini kontrol edin.");
  const roster = await listOvertimePersonnel();
  if (roster.capped)
    throw new Error(
      "İsim kontrolü için personel listesinin tamamı gerekli. Yöneticiyle görüşün.",
    );
  const match = roster.rows.find(
    (row) => overtimeNameKey(row.name) === overtimeNameKey(name),
  );
  if (
    match &&
    (!person.id || !(match.aliases || [match.id]).includes(person.id))
  )
    throw new Error(
      "Bu isim mesai listesinde zaten kayıtlı. Mevcut kaydı düzenleyin veya aktifleştirin.",
    );
  const hash = await overtimeNameHash(name),
    id = person.id || "named-" + hash,
    ref = doc(personnel(), id),
    guard = doc(db, "overtimePersonnelNames", hash);
  await runTransaction(db, async (tx) => {
    const actor = await authorize(tx, actorId, "manage_overtime_personnel");
    const [existing, index] = await Promise.all([tx.get(ref), tx.get(guard)]);
    if (existing.data()?.deleted)
      throw new Error(
        "Silinen personeli önce Silinenleri Göster alanından geri yükleyin.",
      );
    let linkedUserId = existing.data()?.userId;
    if (!linkedUserId && id.startsWith("user-")) {
      const account = await tx.get(doc(db, "users", id.slice(5)));
      if (!account.exists()) throw new Error("ERP hesabı bulunamadı.");
      linkedUserId = id.slice(5);
    }
    if (expected) {
      const same = (a: OvertimePerson, b: OvertimePerson) =>
        overtimeNameKey(a.name) === overtimeNameKey(b.name) &&
        (a.department || "") === b.department &&
        (a.section || '') === (b.section || '') &&
        (a.job || "") === (b.job || "") &&
        (a.active !== false) === (b.active !== false);
      const current = existing.exists()
        ? existing.data()
        : expected.userId
          ? (await tx.get(doc(db, "users", expected.userId))).data()
          : undefined;
      if (!current)
        throw new Error(
          "Personel değişti veya kaldırıldı. Listeyi veya önizlemeyi yenileyin.",
        );
      if (!same(current as OvertimePerson, expected)) {
        if (same(current as OvertimePerson, person)) return;
        throw new Error(
          "Personel bilgileri bu ekran açıldıktan sonra değişti. Listeyi veya önizlemeyi yenileyin.",
        );
      }
    }
    const owner = index.data()?.personId;
    if (owner && owner !== id && !(match?.aliases || []).includes(owner))
      throw new Error("Bu isim mesai listesinde zaten kayıtlı.");
    if (!person.id && existing.exists())
      throw new Error("Bu isim mesai listesinde zaten kayıtlı.");
    let previousGuard: ReturnType<typeof doc> | undefined;
    if (
      existing.exists() &&
      overtimeNameKey(existing.data().name) !== overtimeNameKey(name)
    ) {
      previousGuard = doc(
        db,
        "overtimePersonnelNames",
        await overtimeNameHash(existing.data().name),
      );
      const previous = await tx.get(previousGuard);
      if (previous.data()?.personId !== id) previousGuard = undefined;
    }
    tx.set(ref, {
      name,
      department,
      section,
      job,
      code: existing.data()?.code || "",
      active: person.active !== false,
      // Only the explicit linking workflow may bind a directory record.
      ...(linkedUserId ? { userId: linkedUserId } : {}),
      ...(existing.data()?.linkedAt
        ? {
            linkedAt: existing.data()!.linkedAt,
            linkedBy: existing.data()!.linkedBy || "",
            linkedByName: existing.data()!.linkedByName || "",
          }
        : {}),
      normalizedName: overtimeNameKey(name),
      updatedBy: actor.id,
      updatedAt: new Date().toISOString(),
      createdAt: existing.data()?.createdAt || new Date().toISOString(),
    });
    tx.set(guard, { personId: id });
    if (previousGuard) tx.set(previousGuard, { personId: "" });
  });
}
export function newOvertimeId() {
  return doc(records()).id;
}
/** Directory-only recoverable deletion. Accounts, bindings and historical rows stay intact. */
export async function setOvertimePersonDeleted(
  actorId: string,
  expected: import("./overtime-personnel").OvertimeRosterPerson,
  deleted: boolean,
) {
  const roster = await listOvertimePersonnel();
  if (roster.capped)
    throw new Error("Silme için personel listesinin tamamı gerekli.");
  const person = roster.rows.find((item) => item.id === expected.id);
  const signature = (item: OvertimePerson) =>
    JSON.stringify([
      overtimeNameKey(item.name),
      item.department || "",
      item.section || '',
      item.job || "",
      item.active !== false,
      item.deleted === true,
      item.userId || "",
      item.linkedAt || "",
    ]);
  if (!person || signature(person) !== signature(expected))
    throw new Error("Personel değişti. Listeyi yenileyin.");
  if (!!person.deleted === deleted) return;
  const ids = [...new Set(person.aliases || [person.id])];
  if (!ids.length || ids.length > 100)
    throw new Error("Personel kayıtları kontrol edilmeli.");
  await runTransaction(db, async (tx) => {
    const actor = await authorize(tx, actorId, "manage_overtime_personnel");
    const pending: { id: string; data: Record<string, unknown> }[] = [];
    for (const id of ids) {
      const snapshot = await tx.get(doc(personnel(), id));
      let data = snapshot.data();
      if (!snapshot.exists() && id.startsWith("user-")) {
        const account = await tx.get(doc(db, "users", id.slice(5)));
        if (!account.exists())
          throw new Error("ERP hesabı değişti. Listeyi yenileyin.");
        data = {
          name: account.data().name,
          department: "",
          job: "",
          code: "",
          active: true,
          userId: id.slice(5),
        };
      }
      if (
        !data ||
        overtimeNameKey(data.name || "") !== overtimeNameKey(person.name)
      )
        throw new Error("Personel değişti. Listeyi yenileyin.");
      if (
        id === person.id &&
        signature(data as OvertimePerson) !== signature(expected)
      )
        throw new Error("Personel değişti. Listeyi yenileyin.");
      pending.push({ id, data });
    }
    const at = new Date().toISOString();
    for (const item of pending)
      tx.set(doc(personnel(), item.id), {
        ...item.data,
        deleted,
        active: deleted ? false : item.data.activeBeforeDeletion !== false,
        ...(deleted
          ? { activeBeforeDeletion: item.data.active !== false }
          : {}),
        deletedBy: deleted ? actor.id : "",
        deletedAt: deleted ? at : "",
        updatedBy: actor.id,
        updatedAt: at,
      });
    tx.set(doc(collection(db, "overtimePersonnelEvents")), {
      personId: person.id,
      personIds: ids,
      name: person.name,
      action: deleted
        ? "Personel listeden silindi"
        : "Silinen personel geri yüklendi",
      actorId: actor.id,
      actorName: actor.name,
      at,
    });
  });
}
/** Keep historical IDs; attach every confirmed alias without rewriting requests. */
export async function linkOvertimeAccount(
  actorId: string,
  personId: string,
  userId: string,
) {
  const roster = await listOvertimePersonnel();
  if (roster.capped)
    throw new Error("Eşleştirme için personel listesinin tamamı gerekli.");
  const person = roster.rows.find((p) => p.id === personId);
  if (person?.deleted) throw new Error("Silinen personeli önce geri yükleyin.");
  if (!person?.accountCandidates?.some((candidate) => candidate.id === userId))
    throw new Error("Eşleştirme önerisi değişti. Listeyi yenileyin.");
  const ids = (person.aliases || [personId]).filter(
    (id) => !id.startsWith("user-"),
  );
  if (!ids.length || ids.length > 100)
    throw new Error("Personel eşleştirmesi kontrol edilmeli.");
  await runTransaction(db, async (tx) => {
    const actor = await authorize(tx, actorId, "manage_overtime_personnel");
    const account = await tx.get(doc(db, "users", userId));
    const guard = doc(db, "overtimeAccountLinks", userId);
    const previous = await tx.get(guard);
    const snapshots = [];
    for (const id of ids) snapshots.push(await tx.get(doc(personnel(), id)));
    if (
      !account.exists() ||
      overtimeNameKey(account.data().name || "") !==
        overtimeNameKey(person.name)
    )
      throw new Error("Hesap adı değişti. Listeyi yenileyin.");
    if (previous.exists() && previous.data().personId !== personId)
      throw new Error("Bu ERP hesabı başka bir personele bağlanmış.");
    for (const snapshot of snapshots) {
      if (
        !snapshot.exists() ||
        overtimeNameKey(snapshot.data().name || "") !==
          overtimeNameKey(person.name) ||
        (snapshot.data().userId && snapshot.data().userId !== userId)
      )
        throw new Error("Personel eşleştirmesi değişti. Listeyi yenileyin.");
    }
    const at = new Date().toISOString();
    for (const id of ids)
      tx.update(doc(personnel(), id), {
        userId,
        linkedBy: actor.id,
        linkedByName: actor.name,
        linkedAt: at,
      });
    tx.set(guard, {
      personId,
      personIds: ids,
      userId,
      linkedBy: actor.id,
      linkedAt: at,
    });
  });
}
export async function importOvertimePersonnel(
  actorId: string,
  people: OvertimePerson[],
) {
  if (!people.length || people.length > 1000)
    throw new Error("1–1.000 personel seçin.");
  const roster = await listOvertimePersonnel();
  if (roster.capped)
    throw new Error("İsim kontrolü için personel listesinin tamamı gerekli.");
  const known = new Set(
    roster.rows.map((person) => overtimeNameKey(person.name)),
  );
  const source = [];
  for (const person of people) {
    const name = person.name.trim(),
      department = person.department.trim(),
      section = (person.section || '').trim(),
      job = (person.job || "").trim(),
      key = overtimeNameKey(name);
    if (
      !key ||
      name.length > 150 ||
      department.length > 120 ||
      section.length > 120 ||
      job.length > 120
    )
      throw new Error("Geçersiz personel bilgisi.");
    if (known.has(key)) continue;
    known.add(key);
    const hash = await overtimeNameHash(name),
      id = "named-" + hash;
    source.push({
      id,
      ref: doc(personnel(), id),
      guard: doc(db, "overtimePersonnelNames", hash),
      value: {
        name,
        department,
        section,
        job,
        code: "",
        active: true,
        normalizedName: key,
      },
    });
  }
  let count = 0;
  for (let offset = 0; offset < source.length; offset += 50) {
    const batch = source.slice(offset, offset + 50);
    count += await runTransaction(db, async (tx) => {
      const actor = await authorize(tx, actorId, "manage_overtime_personnel");
      const snapshots = await Promise.all(
        batch.map(async (item) => ({
          person: await tx.get(item.ref),
          guard: await tx.get(item.guard),
        })),
      );
      let saved = 0;
      batch.forEach((item, i) => {
        if (
          !snapshots[i].person.exists() &&
          !snapshots[i].guard.data()?.personId
        ) {
          tx.set(item.ref, {
            ...item.value,
            updatedBy: actor.id,
            updatedAt: new Date().toISOString(),
            createdAt: new Date().toISOString(),
          });
          tx.set(item.guard, { personId: item.id });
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
  const notice = await prepareWorkflowNotification({ id: actorId, name: '' }, 'overtime', id);
  const created = await runTransaction(db, async (tx) => {
    const actor = await authorize(tx, actorId, "create_overtime");
    const existing = await tx.get(ref);
    // Same form submit/retry keeps its ID: it cannot create a second request.
    if (existing.exists()) {
      if (existing.data().deleted)
        throw new Error("Bu talep silinmiş. Yeni bir mesai talebi oluşturun.");
      if (existing.data().createdBy !== actor.id)
        throw new Error("Kayıt numarası kullanılıyor.");
      const content = (value: OvertimeDraft) =>
        JSON.stringify({
          department: value.department,
          reason: value.reason,
          rows: value.rows.map((row) => ({
            id: row.id,
            personId: row.personId,
            date: row.date,
            start: row.start,
            end: row.end,
            endDate: row.endDate,
            breakMinutes: row.breakMinutes,
            regularMinutes: row.regularMinutes ?? 0,
            note: row.note,
          })),
        });
      if (content(existing.data() as OvertimeDraft) !== content(input))
        throw new Error(
          "Bu talep önceki göndermede kaydedilmiş. Listeyi yenileyin.",
        );
      return;
    }
    const readPerson = transactionPersonnelReader(tx);
    const clean = await snapshotPersonnel(tx, input, undefined, readPerson);
    const commitSlots = await reserveOvertime(tx, id, [], clean.rows, readPerson);
    const numberDay = overtimeToday().replaceAll('-', '');
    const counterRef = doc(db, 'overtimeNumberCounters', numberDay);
    const counter = await tx.get(counterRef);
    const previousNumber = counter.data()?.value ?? 0;
    if (!Number.isSafeInteger(previousNumber) || previousNumber < 0 || previousNumber >= 1000000) throw new Error('Mesai numara sayacı kontrol edilmeli.');
    const sequence = previousNumber + 1;
    const at = new Date().toISOString();
    commitSlots();
    tx.set(counterRef, { value: sequence, date: numberDay });
    const record = {
      ...clean,
      number: `MS-${numberDay}-${String(sequence).padStart(2, '0')}`,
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
    };
    tx.set(ref, record);
    notice.write(tx, null, { ...record, notificationAuditId: eventRef.id, notificationActorName: actor.name });
    tx.set(eventRef, {
      action: "Talep oluşturuldu",
      actorName: actor.name,
      actorId: actor.id,
      at,
      detail: `${clean.rows.length} satır mesai talebi`,
      revision: 1,
      notificationEventId: notice.eventId,
    });
    return true;
  });
  if (created) notice.dispatch();
}
type Change =
  | { kind: "edit"; draft: OvertimeDraft }
  | {
      kind: "review";
      ids: string[];
      decision: "approved" | "rejected";
      note: string;
    }
  | { kind: "undo_decision"; id: string }
  | { kind: "delete" };
export async function changeOvertime(
  actorId: string,
  record: Pick<OvertimeRecord, "id" | "revision">,
  change: Change,
) {
  const required: Record<Change["kind"], Permission> = {
    edit: "edit_overtime",
    review: "approve_overtime",
    undo_decision: "approve_overtime",
    delete: "delete_overtime",
  };
  const ref = doc(records(), record.id),
    eventRef = doc(collection(ref, "events"));
  const notice = change.kind === 'review' ? await prepareWorkflowNotification({ id: actorId, name: '' }, 'overtime', record.id) : null;
  const saved = await runTransaction(db, async (tx) => {
    const actor = await authorize(
      tx,
      actorId,
      change.kind === "delete"
        ? ["delete_overtime", "delete_approved_overtime"]
        : required[change.kind],
    );
    const snapshot = await tx.get(ref);
    if (!snapshot.exists() || snapshot.data().deleted)
      throw new Error("Mesai kaydı bulunamadı.");
    const old = snapshot.data() as OvertimeRecord;
    const hasApproved = old.rows.some((row) => row.decision === "approved");
    if (hasApproved && change.kind === "edit")
      throw new Error("Onaylanmış mesai düzenlenemez.");
    if (
      change.kind === "delete" &&
      !actor.hasPermission(
        hasApproved ? "delete_approved_overtime" : "delete_overtime",
      )
    )
      throw new Error(
        hasApproved
          ? "Onaylanmış mesaiyi silme yetkiniz yok."
          : "Mesai silme yetkiniz yok.",
      );
    if (old.revision !== record.revision)
      throw new Error(
        "Bu talep başka bir kişi tarafından değiştirildi. Yenileyip tekrar deneyin.",
      );
    const at = new Date().toISOString();
    const readPerson = transactionPersonnelReader(tx);
    let update: Record<string, unknown> = {},
      action = "",
      detail = "";
    let previousDecision: OvertimeRow | undefined;
    if (change.kind === "edit") {
      if (old.rows.some((row) => row.actualMinutes != null))
        throw new Error(
          "Gerçekleşen süresi girilmiş talep düzenlenemez. Önce gerçekleşen süreleri temizleyin.",
        );
      const clean = await snapshotPersonnel(
        tx,
        validateOvertimeDraft(change.draft),
        old,
        readPerson,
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
    } else if (change.kind === "undo_decision") {
      const undone = undoOvertimeDecision(old.rows, change.id);
      update.rows = undone.rows;
      previousDecision = undone.previous;
      action = previousDecision.decision === "approved" ? "Mesai onayı geri alındı" : "Mesai reddi geri alındı";
      detail = previousDecision.name;
    } else {
      update.deleted = true;
      action = "Talep silindi";
      detail =
        "Kayıt listeden kaldırıldı; işlem geçmişi ve kayıt arşivde korundu.";
      if (hasApproved) {
        action = "Onaylı talep silindi";
        detail =
          "Onaylanmış talep özel silme yetkisiyle listeden ve aylık rapordan kaldırıldı; kaynak kayıt ve geçmiş korundu.";
      }
    }
    const commitSlots = await reserveOvertime(
      tx,
      record.id,
      old.rows,
      change.kind === "delete"
        ? []
        : (update.rows as OvertimeRow[]) || old.rows,
      readPerson,
    );
    commitSlots();
    if (change.kind === "delete") {
      for (const row of old.rows.filter((row) => row.decision === "approved"))
        tx.delete(doc(db, "overtimeApprovedRows", `${record.id}--${row.id}`));
    }
    if (previousDecision?.decision === "approved") {
      tx.delete(doc(db, "overtimeApprovedRows", `${record.id}--${previousDecision.id}`));
    }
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
    if (notice) notice.write(tx, old, { ...old, ...update, revision: old.revision + 1, notificationAuditId: eventRef.id, notificationActorName: actor.name });
    tx.set(eventRef, {
      action,
      detail,
      actorName: actor.name,
      actorId: actor.id,
      at,
      revision: old.revision + 1,
      ...(notice ? { notificationEventId: notice.eventId } : {}),
      ...(previousDecision ? { previousDecision: {
        rowId: previousDecision.id, decision: previousDecision.decision,
        decisionNote: previousDecision.decisionNote || '', reviewedBy: previousDecision.reviewedBy || '', reviewedAt: previousDecision.reviewedAt || '',
      } } : {}),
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
    return { ...old, ...update, id: record.id, revision: old.revision + 1, updatedAt: at } as OvertimeRecord;
  });
  notice?.dispatch();
  return saved;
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
