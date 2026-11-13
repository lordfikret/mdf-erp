import type { OvertimePerson } from "./overtime";
export const personnelKey = (value: string) =>
  value
    .toLocaleLowerCase("tr")
    .replace(/ı/g, "i")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]/g, "");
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
    code: index(["sicil", "sicilno", "sicilnumarasi", "personelno"]),
    department: index(["birim", "departman", "bolum", "birimdepartman"]),
    job: index(["gorev", "unvan", "pozisyon"]),
  };
  if (columns.name < 0)
    throw new Error(
      "İlk satırda Ad Soyad başlığı bulunmalı. Diğer başlıklar: Sicil No, Birim, Görev.",
    );
  const known = new Set(
    existing.map((person) =>
      person.code
        ? `c:${personnelKey(person.code)}`
        : `n:${personnelKey(person.name)}:${personnelKey(person.department)}`,
    ),
  );
  const rows: OvertimePerson[] = [];
  const warnings: string[] = [];
  for (const [i, source] of nonempty.slice(1).entries()) {
    const cell = (key: keyof typeof columns) =>
      columns[key] < 0 ? "" : String(source[columns[key]] ?? "").trim();
    const name = cell("name"),
      department = cell("department"),
      code = cell("code"),
      job = cell("job");
    if (
      !name ||
      name.length > 150 ||
      department.length > 120 ||
      code.length > 60 ||
      job.length > 120
    ) {
      warnings.push(`${i + 2}. satır: eksik veya uzun bilgi; alınmadı.`);
      continue;
    }
    const key = code
      ? `c:${personnelKey(code)}`
      : `n:${personnelKey(name)}:${personnelKey(department)}`;
    if (known.has(key)) {
      warnings.push(`${i + 2}. satır: ${name} zaten listede; alınmadı.`);
      continue;
    }
    const accounts = existing.filter(
      (person) =>
        person.userId &&
        person.id === `user-${person.userId}` &&
        personnelKey(person.name) === personnelKey(name),
    );
    const linked = accounts.length === 1 ? accounts[0] : undefined;
    known.add(key);
    rows.push({
      id: linked?.id || "",
      ...(linked?.userId ? { userId: linked.userId } : {}),
      name,
      department,
      code,
      job,
      active: true,
    });
  }
  return { rows, warnings };
}
