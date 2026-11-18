import type { OvertimePerson, OvertimeRow } from "./overtime";

export function overtimeDepartmentFromRows(rows: Pick<OvertimeRow, 'department'>[]) {
  const departments = [...new Set(rows.map(row => (row.department || '').trim()).filter(Boolean))];
  return departments.length === 1 ? departments[0] : departments.length > 1 ? 'Birden Fazla Hat/Departman' : 'Belirtilmemiş';
}
export function selectVisibleOvertimePersonnel(rows: OvertimeRow[], visible: OvertimePerson[], checked: boolean, makeRow: (person: OvertimePerson) => OvertimeRow) {
  const people = new Map(selectableOvertimePersonnel(visible).map(person => [person.id, person]));
  if (!checked) return rows.filter(row => !people.has(row.personId));
  const selected = new Set(rows.map(row => row.personId));
  const additions = [...people.values()].filter(person => !selected.has(person.id));
  if (rows.length + additions.length > 100) throw new Error('Bir talepte en fazla 100 personel olabilir. Hat/Departman veya Kısım filtresini daraltın.');
  return [...rows, ...additions.map(makeRow)];
}

export const overtimeNameKey = (value: string) =>
  value
    .toLocaleLowerCase("tr")
    .replace(/ı/g, "i")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
export const overtimeReportDepartment = (row: Pick<OvertimeRow, 'department'>) =>
  (row.department || '').trim();

export function matchesOvertimeReportFilters(
  row: Pick<OvertimeRow, 'personId' | 'name' | 'department'>,
  { personId, search, department }: { personId?: string; search?: string; department?: string },
) {
  return (!personId || row.personId === personId) &&
    (!search || overtimeNameKey(row.name || '').includes(overtimeNameKey(search))) &&
    (!department || overtimeReportDepartment(row) === department);
}
export type OvertimeRosterPerson = OvertimePerson & {
  aliases?: string[];
  duplicateCount?: number;
  accountCount?: number;
  accountCandidates?: { id: string; name: string }[];
};
export function selectableOvertimePersonnel(people: OvertimePerson[]) {
  return people.filter((person) => person.active !== false && !person.deleted);
}
export function activeOvertimeDepartments(people: OvertimePerson[]) {
  return [
    ...new Set(
      selectableOvertimePersonnel(people)
        .map((person) => (person.department || "").trim())
        .filter(Boolean),
    ),
  ].sort((a, b) => a.localeCompare(b, "tr"));
}
export function activeOvertimeSections(people: OvertimePerson[], department = '') {
  return [...new Set(selectableOvertimePersonnel(people)
    .filter(person => !department || (person.department || '').trim() === department)
    .map(person => (person.section || '').trim()).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'tr'));
}
export function compareOvertimePersonnel(a: Pick<OvertimePerson, 'department' | 'section' | 'name'>, b: Pick<OvertimePerson, 'department' | 'section' | 'name'>) {
  return (a.department || '').localeCompare(b.department || '', 'tr') || (a.section || '').localeCompare(b.section || '', 'tr') || a.name.localeCompare(b.name, 'tr');
}

/** Read-only consolidation. Accounts and historical request snapshots are never changed. */
export function uniqueOvertimePersonnel(
  people: OvertimePerson[],
  users: OvertimePerson[],
) {
  const linked = new Set(people.map((person) => person.userId).filter(Boolean));
  const groups = new Map<string, OvertimePerson[]>();
  for (const person of [
    ...people,
    ...users.filter((user) => !linked.has(user.userId)),
  ]) {
    const key = overtimeNameKey(person.name);
    if (!key) continue;
    groups.set(key, [...(groups.get(key) || []), person]);
  }
  const rows: OvertimeRosterPerson[] = [];
  for (const [key, group] of groups) {
    // An explicit removal wins over an implicit fallback from the users list.
    const sorted = [...group].sort(
      (a, b) =>
        Number(b.deleted === true) - Number(a.deleted === true) ||
        Number(a.active !== false) - Number(b.active !== false) ||
        Number(!people.some((p) => p.id === a.id)) -
          Number(!people.some((p) => p.id === b.id)) ||
        a.id.localeCompare(b.id),
    );
    const accounts = [
      ...new Set(
        [
          ...users
            .filter((person) => overtimeNameKey(person.name) === key)
            .map((person) => person.userId),
          ...group.map((person) => person.userId),
        ].filter(Boolean),
      ),
    ];
    rows.push({
      ...sorted[0],
      // A matching name is only a suggestion, never an identity binding.
      accountCandidates:
        people.some((p) => p.id === sorted[0].id) &&
        !sorted[0].linkedAt &&
        !sorted[0].id.startsWith("user-")
          ? users
              .filter(
                (user) => overtimeNameKey(user.name) === key && user.userId,
              )
              .map((user) => ({ id: user.userId!, name: user.name }))
          : [],
      aliases: group.map((person) => person.id),
      duplicateCount: group.length,
      accountCount: accounts.length,
    });
  }
  return rows.sort((a, b) => a.name.localeCompare(b.name, "tr"));
}

export async function overtimeNameHash(name: string) {
  const key = overtimeNameKey(name);
  if (!key) throw new Error("Geçerli bir ad soyad girin.");
  return Array.from(
    new Uint8Array(
      await crypto.subtle.digest("SHA-256", new TextEncoder().encode(key)),
    ),
  )
    .map((byte) => byte.toString(16).padStart(2, "0"))
    .join("");
}
