import { doc, collection, getDocFromServer, runTransaction, serverTimestamp } from 'firebase/firestore';
import { db } from '@/lib/firebase/config';
import { validateAttendancePeople, type AttendancePerson, type AttendanceRoster } from './attendance-roster';
export async function loadAttendanceRoster(): Promise<AttendanceRoster | null> {
  const saved = await getDocFromServer(doc(db, 'settings', 'attendance-roster'));
  if (!saved.exists()) return null;
  return { people: validateAttendancePeople(saved.data().people), revision: saved.data().revision };
}
export async function saveAttendanceRoster(actorId: string, people: AttendancePerson[], revision: number) {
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
    const next = { people: clean, revision: revision + 1 };
    tx.set(ref, { ...next, updatedBy: actorId, updatedAt: serverTimestamp() });
    const previous = new Map<string, AttendancePerson>((before?.people || []).map((person: AttendancePerson) => [person.id, person]));
    const changedIds = [...new Set([...clean.filter(person => JSON.stringify(previous.get(person.id)) !== JSON.stringify(person)).map(person => person.id), ...[...previous.keys()].filter(id => !clean.some(person => person.id === id))])];
    tx.set(audit, { previousRevision: revision, revision: next.revision, changedIds, personCount: clean.length, actorId, at: serverTimestamp() });
    return next;
  });
}
