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
  status: AttendanceStatus | ''; note: string; shifts?: AttendanceShifts; revision: number;
  updatedBy: string; updatedByName: string; updatedAt: string;
};
export function attendanceKey(date: string, personId: string) {
  if (!validOvertimeDate(date) || !/^[\w-]{1,200}$/.test(personId)) throw new Error('Tarih veya personel geçersiz.');
  return `${date}--${personId}`;
}
export function validateAttendance(input: { date: string; personId: string; status: string; note: string; shifts?: AttendanceShifts; revision: number }) {
  attendanceKey(input.date, input.personId);
  if (input.status !== '' && !Object.hasOwn(attendanceStatuses, input.status)) throw new Error('Yoklama durumu geçersiz.');
  if (typeof input.note !== 'string' || input.note.length > 1000) throw new Error('Açıklama en fazla 1.000 karakter olabilir.');
  if (!Number.isSafeInteger(input.revision) || input.revision < 0) throw new Error('Kayıt sürümü geçersiz.');
  if (input.shifts !== undefined && (!input.shifts || Object.keys(input.shifts).length !== 2 || typeof input.shifts.morning !== 'boolean' || typeof input.shifts.evening !== 'boolean')) throw new Error('Vardiya işaretleri geçersiz.');
  return { ...input, status: input.status as AttendanceStatus | '', note: input.note.trim() };
}
