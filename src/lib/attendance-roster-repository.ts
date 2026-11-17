import { doc, collection, getDocFromServer, getDocsFromServer, query, where, limit, runTransaction, serverTimestamp } from 'firebase/firestore';
import { db } from '@/lib/firebase/config';
import { validateAttendancePeople, type AttendancePerson, type AttendanceRoster } from './attendance-roster';
export async function loadAttendanceRoster(): Promise<AttendanceRoster | null> {
  const saved = await getDocFromServer(doc(db, 'settings', 'attendance-roster'));
  if (!saved.exists()) return null;
  return { people: validateAttendancePeople(saved.data().people), revision: saved.data().revision };
}
export function saveAttendanceRoster(actorId: string, people: AttendancePerson[], revision: number) {
  return writeAttendanceRoster(actorId, people, revision);
}
export async function purgeAttendancePerson(actorId: string, roster: AttendanceRoster, personId: string) {
  const person = roster.people.find(person => person.id === personId);
  if (!person || person.active) throw new Error('Kalıcı silme için önce personeli yoklama listesinden çıkarın.');
  const history = await getDocsFromServer(query(collection(db, 'attendanceRecords'), where('personId', '==', personId), limit(1)));
  if (!history.empty) throw new Error(`${person.name} için geçmiş yoklama kaydı var. Kalıcı silinemez; listeden çıkarılmış olarak tutulabilir.`);
  // While inactive no new attendance can be recorded. A concurrent restore
  // changes the roster revision, so the transaction below refuses stale removal.
  return writeAttendanceRoster(actorId, roster.people.filter(person => person.id !== personId), roster.revision, personId);
}
async function writeAttendanceRoster(actorId: string, people: AttendancePerson[], revision: number, purgeId?: string) {
  const clean = validateAttendancePeople(people);
  if (!actorId || !Number.isSafeInteger(revision) || revision < 0) throw new Error('Oturum veya liste sürümü geçersiz.');
  const ref = doc(db, 'settings', 'attendance-roster'), audit = doc(collection(ref, 'events'));
  return runTransaction(db, async tx => {
    const account = await tx.get(doc(db, 'users', actorId));
    if (!account.exists()) throw new Error('Kullanıcı bulunamadı.');
    const user = account.data(), role = user.role === 'Admin' ? null : await tx.get(doc(db, 'roles', user.role));
    const allowed = (key: string) => user.role === 'Admin' || (user.customPermissions?.[key] ?? role?.data()?.permissions?.[key]) === true;
    if (!allowed('view_attendance') || !allowed('manage_attendance_personnel')) throw new Error('Yoklama personel yönetimi yetkiniz yok.');
    const saved = await tx.get(ref), before = saved.data();
    if ((before?.revision ?? 0) !== revision) throw new Error('Personel listesi değişti. Yenileyip tekrar deneyin.');
    const removed = (before?.people || []).filter((person: AttendancePerson) => !clean.some(item => item.id === person.id));
    if (purgeId) {
      if (!allowed('purge_attendance_personnel')) throw new Error('Kalıcı yoklama personeli silme yetkiniz yok.');
      if (removed.length !== 1 || removed[0].id !== purgeId || removed[0].active) throw new Error('Personel değişti; kalıcı silme iptal edildi.');
    } else if (removed.length) throw new Error('Personelleri silmek yerine listeden çıkarın. Kalıcı silme ayrı işlem gerektirir.');
    const next = { people: clean, revision: revision + 1 };
    tx.set(ref, { ...next, updatedBy: actorId, updatedAt: serverTimestamp() });
    const previous = new Map<string, AttendancePerson>((before?.people || []).map((person: AttendancePerson) => [person.id, person]));
    const changedIds = [...new Set([...clean.filter(person => JSON.stringify(previous.get(person.id)) !== JSON.stringify(person)).map(person => person.id), ...[...previous.keys()].filter(id => !clean.some(person => person.id === id))])];
    tx.set(audit, { action: purgeId ? 'permanently_removed' : 'roster_updated', previousRevision: revision, revision: next.revision, changedIds, personCount: clean.length, actorId, at: serverTimestamp() });
    return next;
  });
}
