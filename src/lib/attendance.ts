import { validOvertimeDate } from './overtime';

export const attendanceStatuses = {
  present: 'Geldi', leave: 'İzinli', sick: 'Raporlu', late: 'Geç Geldi',
} as const;
export type AttendanceStatus = keyof typeof attendanceStatuses;
export const attendanceShiftLabels = {
  morning: '08:00–16:00',
  evening: '16:00–24:00',
} as const;
export type AttendanceShift = keyof typeof attendanceShiftLabels;
export type AttendanceShifts = Record<AttendanceShift, boolean>;
export function readAttendanceShifts(value?: Partial<AttendanceShifts>): AttendanceShifts {
  return { morning: value?.morning === true, evening: value?.evening === true };
}
export type AttendanceRecord = {
  id: string; date: string; personId: string; name: string; department: string;
  status: AttendanceStatus | ''; note: string; shifts?: AttendanceShifts; late?: boolean; revision: number;
  updatedBy: string; updatedByName: string; updatedAt: string;
};
type AttendanceMarks = Pick<AttendanceRecord, 'status' | 'shifts' | 'late'>;
export function attendanceWasPresent(record?: AttendanceMarks) {
  const shifts = readAttendanceShifts(record?.shifts);
  return shifts.morning || shifts.evening || record?.status === 'present' || record?.status === 'late';
}
export function attendanceWasLate(record?: Pick<AttendanceMarks, 'late' | 'status'>) {
  return record?.late ?? (record?.status === 'late');
}
const personnelOrder = new Intl.Collator('tr', { sensitivity: 'base', numeric: true });
export function compareAttendanceNames(a: { name: string; id: string }, b: { name: string; id: string }) {
  return personnelOrder.compare(a.name, b.name) || a.id.localeCompare(b.id);
}
export function attendanceDisplayStatus(record?: AttendanceMarks) {
  const status = record?.status;
  return [attendanceWasPresent(record) && 'Geldi', (status === 'leave' || status === 'sick') && attendanceStatuses[status]]
    .filter(Boolean).join(' / ') || (attendanceWasLate(record) ? attendanceStatuses.late : 'İşaretlenmedi');
}
export function summarizeAttendance(rows: readonly (AttendanceMarks | undefined)[]) {
  return rows.reduce((result, record) => {
    const arrived = attendanceWasPresent(record), late = attendanceWasLate(record);
    const shifts = readAttendanceShifts(record?.shifts);
    if (arrived) result.present++;
    if (late) result.late++;
    if (record?.status === 'leave' || record?.status === 'sick') result[record.status]++;
    if (!arrived && !late && !record?.status) result.unmarked++;
    if (shifts.morning) result.morning++;
    if (shifts.evening) result.evening++;
    return result;
  }, { present: 0, leave: 0, sick: 0, late: 0, unmarked: 0, morning: 0, evening: 0 });
}
export function attendanceKey(date: string, personId: string) {
  if (!validOvertimeDate(date) || !/^[\w-]{1,200}$/.test(personId)) throw new Error('Tarih veya personel geçersiz.');
  return `${date}--${personId}`;
}
export function validateAttendance(input: { date: string; personId: string; status: string; note: string; shifts?: AttendanceShifts; late?: boolean; revision: number }) {
  attendanceKey(input.date, input.personId);
  if (input.status !== '' && !Object.hasOwn(attendanceStatuses, input.status)) throw new Error('Yoklama durumu geçersiz.');
  if (typeof input.note !== 'string' || input.note.length > 1000) throw new Error('Açıklama en fazla 1.000 karakter olabilir.');
  if (!Number.isSafeInteger(input.revision) || input.revision < 0) throw new Error('Kayıt sürümü geçersiz.');
  if (input.shifts !== undefined && (!input.shifts || Object.keys(input.shifts).length !== 2 || typeof input.shifts.morning !== 'boolean' || typeof input.shifts.evening !== 'boolean')) throw new Error('Vardiya işaretleri geçersiz.');
  if (input.late !== undefined && typeof input.late !== 'boolean') throw new Error('Geç geldi işareti geçersiz.');
  return { ...input, status: input.status as AttendanceStatus | '', note: input.note.trim() };
}
