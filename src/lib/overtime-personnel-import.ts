import type { OvertimePerson } from "./overtime";
import { overtimeNameKey } from "./overtime-personnel";
export const personnelKey = (value: string) =>
  overtimeNameKey(value).replace(/ /g, "");
export type OvertimeImportMatch = {
  existing: OvertimePerson;
  incoming: OvertimePerson;
  sourceRow: number;
};
export function parseOvertimePersonnel(
  table: unknown[][],
  existing: OvertimePerson[] = [],
) {
  const nonempty = table.filter((row) =>
    row.some((value) => String(value ?? "").trim()),
  );
  if (!nonempty.length || nonempty.length > 1001)
    throw new Error("Liste boş veya 1.000 satır sınırını aşıyor.");
  const headers = nonempty[0].map((value) => personnelKey(String(value ?? "")));
  const index = (names: string[]) =>
    headers.findIndex((value) => names.includes(value));
  const columns = {
    name: index(["adsoyad", "adisoyadi", "personeladisoyadi", "personel"]),
    firstName: index(["ad", "adi", "isim", "name", "firstname"]),
    lastName: index(["soyad", "soyadi", "surname", "lastname"]),
    department: index(["birim", "departman", "bolum", "birimdepartman", "hatdepartman", "hat"]),
    section: index(['kisim', 'altbolum', 'section']),
    job: index(["gorev", "unvan", "pozisyon"]),
  };
  if (columns.name < 0 && columns.firstName < 0)
    throw new Error(
      "İlk satırda Ad Soyad başlığı bulunmalı. Diğer başlıklar: Hat/Departman, Kısım, Görev.",
    );
  const known = new Map(
    existing.map((person) => [overtimeNameKey(person.name), person]),
  );
  const inFile = new Set<string>();
  const matches: OvertimeImportMatch[] = [];
  const rows: OvertimePerson[] = [],
    warnings: string[] = [];
  for (const [i, source] of nonempty.slice(1).entries()) {
    const cell = (key: keyof typeof columns) =>
      columns[key] < 0 ? "" : String(source[columns[key]] ?? "").trim();
    if (
      columns.name < 0 &&
      columns.lastName >= 0 &&
      (!cell("firstName") || !cell("lastName"))
    ) {
      warnings.push(`${i + 2}. satır: ad ve soyad birlikte doldurulmalı.`);
      continue;
    }
    const name =
        columns.name >= 0
          ? cell("name")
          : [cell("firstName"), cell("lastName")].filter(Boolean).join(" "),
      department = cell("department"),
      section = cell('section'),
      job = cell("job"),
      key = overtimeNameKey(name);
    if (
      !key ||
      name.length > 150 ||
      department.length > 120 ||
      section.length > 120 ||
      job.length > 120
    ) {
      warnings.push(i + 2 + ". satır: eksik veya uzun bilgi; alınmadı.");
      continue;
    }
    if (inFile.has(key)) {
      warnings.push(
        i +
          2 +
          ". satır: " +
          name +
          " dosyada tekrar ediyor; tek satır kullanılacak.",
      );
      continue;
    }
    inFile.add(key);
    const incoming = { id: "", name, department, section, job, code: "", active: true };
    const found = known.get(key);
    if (found) matches.push({ existing: found, incoming, sourceRow: i + 2 });
    else rows.push(incoming);
  }
  return { rows, warnings, matches };
}
