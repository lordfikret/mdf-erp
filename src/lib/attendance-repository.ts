import { collection, doc, getDocs, limit, query, runTransaction, serverTimestamp, where } from 'firebase/firestore';
import { db } from '@/lib/firebase/config';
import { attendanceKey, validateAttendance, type AttendanceRecord } from './attendance';
import { validOvertimeDate } from './overtime';

export async function listAttendance(date: string) {
  if (!validOvertimeDate(date)) throw new Error('Tarihi kontrol edin.');
  const snapshot = await getDocs(query(collection(db, 'attendanceRecords'), where('date', '==', date), limit(2001)));
  if (snapshot.size > 2000) throw new Error('Bu gün için 2.000 kayıt sınırı aşıldı; liste eksik gösterilmedi.');
  return snapshot.docs.map(item => ({ ...item.data(), id: item.id }) as AttendanceRecord);
}

export async function saveAttendance(actorId: string, input: Parameters<typeof validateAttendance>[0]) {
  const value = validateAttendance(input);
  if (!actorId) throw new Error('Oturum bulunamadı.');
  const ref = doc(db, 'attendanceRecords', attendanceKey(value.date, value.personId));
  // This reference stays stable when Firestore retries the transaction.
  const audit = doc(collection(ref, 'events'));
  return runTransaction(db, async tx => {
    const account = await tx.get(doc(db, 'users', actorId));
    if (!account.exists()) throw new Error('Kullanıcı bulunamadı.');
    const user = account.data();
    const role = user.role === 'Admin' ? null : await tx.get(doc(db, 'roles', user.role));
    const allowed = (key: string) => user.role === 'Admin' || (user.customPermissions?.[key] ?? role?.data()?.permissions?.[key]) === true;
    if (!allowed('view_attendance') || !allowed('manage_attendance')) throw new Error('Yoklama düzenleme yetkiniz yok.');
    const old = await tx.get(ref);
    const previous = old.data();
    if ((previous?.revision ?? 0) !== value.revision) throw new Error('Bu satır başka bir kullanıcı tarafından değiştirildi. Yenileyip tekrar deneyin.');
    // A historical row keeps its identity if the directory was later changed.
    let identity = previous;
    if (!identity) {
      const person = await tx.get(doc(db, 'overtimePersonnel', value.personId));
      if (person.exists()) {
        if (person.data().deleted || person.data().active === false) throw new Error('Personel listeden çıkarılmış. Listeyi yenileyin.');
        identity = person.data();
      } else if (value.personId.startsWith('user-')) {
        const personAccount = await tx.get(doc(db, 'users', value.personId.slice(5)));
        if (!personAccount.exists()) throw new Error('Personel bulunamadı.');
        identity = { name: personAccount.data().name, department: '' };
      } else throw new Error('Personel bulunamadı.');
    }
    if (previous && previous.status === value.status && previous.note === value.note) return { ...previous, id: ref.id } as AttendanceRecord;
    const record: AttendanceRecord = {
      ...value, id: ref.id, name: String(identity.name || ''), department: String(identity.department || ''),
      revision: value.revision + 1, updatedBy: actorId, updatedByName: String(user.name || 'Personel'), updatedAt: new Date().toISOString(),
    };
    tx.set(ref, record);
    tx.set(audit, { before: previous ? { status: previous.status, note: previous.note } : null, after: { status: value.status, note: value.note }, actorId, actorName: record.updatedByName, at: serverTimestamp() });
    return record;
  });
}
