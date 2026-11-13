import type { OvertimePerson } from "./overtime";
import { overtimeNameKey } from "./overtime-personnel";
export const personnelKey = overtimeNameKey;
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
    name: index([
      "adsoyad",
      "adisoyadi",
      "personeladisoyadi",
      "personel",
      "isim",
      "name",
    ]),
    department: index(["birim", "departman", "bolum", "birimdepartman"]),
    job: index(["gorev", "unvan", "pozisyon"]),
  };
  if (columns.name < 0)
    throw new Error(
      "İlk satırda Ad Soyad başlığı bulunmalı. Diğer başlıklar: Birim, Görev.",
    );
  const known = new Set(existing.map((person) => personnelKey(person.name)));
  const rows: OvertimePerson[] = [],
    warnings: string[] = [];
  for (const [i, source] of nonempty.slice(1).entries()) {
    const cell = (key: keyof typeof columns) =>
      columns[key] < 0 ? "" : String(source[columns[key]] ?? "").trim();
    const name = cell("name"),
      department = cell("department"),
      job = cell("job"),
      key = personnelKey(name);
    if (
      !key ||
      name.length > 150 ||
      department.length > 120 ||
      job.length > 120
    ) {
      warnings.push(i + 2 + ". satır: eksik veya uzun bilgi; alınmadı.");
      continue;
    }
    if (known.has(key)) {
      warnings.push(i + 2 + ". satır: " + name + " zaten listede; alınmadı.");
      continue;
    }
    known.add(key);
    rows.push({ id: "", name, department, job, code: "", active: true });
  }
  return { rows, warnings };
}
