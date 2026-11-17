import { overtimeNameKey } from './overtime-personnel';
export type AttendancePerson = { id: string; name: string; department: string; active: boolean };
export type AttendanceRoster = { people: AttendancePerson[]; revision: number };
export function validateAttendancePeople(people: AttendancePerson[]) {
  if (!Array.isArray(people) || people.length > 2000) throw new Error('Yoklama listesinde en fazla 2.000 kişi olabilir.');
  const ids = new Set<string>(), names = new Set<string>();
  const result = people.map(person => {
    if (!person || !/^[\w-]{1,200}$/.test(person.id) || typeof person.name !== 'string' || !overtimeNameKey(person.name) || person.name.length > 150 || typeof person.department !== 'string' || person.department.length > 120 || typeof person.active !== 'boolean') throw new Error('Personelin ad soyad ve birim bilgilerini kontrol edin.');
    const key = overtimeNameKey(person.name);
    if (ids.has(person.id) || names.has(key)) throw new Error(`${person.name}: aynı isim listede zaten var. Çıkarılanları kontrol edin.`);
    ids.add(person.id); names.add(key);
    return { id: person.id, name: person.name.trim(), department: person.department.trim(), active: person.active };
  });
  if (new TextEncoder().encode(JSON.stringify(result)).length > 750000) throw new Error('Personel listesinin boyutu fazla.');
  return result;
}
