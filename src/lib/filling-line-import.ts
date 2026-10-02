import type { FillingLineField, FillingLineRecord } from './filling-line';

export type FillingImportRow = {
  rowNumber: number;
  date: string;
  shift: string;
  machineName: string;
  values: Record<string, string>;
  errors: string[];
  duplicate: boolean;
};

const headerKey = (value: unknown) => String(value ?? '').trim().toLocaleLowerCase('tr-TR').replace(/\s+/g, ' ');
export const importNumber = (value: unknown) => {
  if (typeof value === 'number') return value;
  let text = String(value ?? '').trim().replace(/\s/g, '');
  if (/^\d{1,3}(\.\d{3})+(,\d+)?$/.test(text)) text = text.replace(/\./g, '');
  return text ? Number(text.replace(',', '.')) : 0;
};
export const importDate = (value: unknown) => {
  let text = String(value ?? '').trim();
  if (value instanceof Date) text = `${value.getFullYear()}-${String(value.getMonth() + 1).padStart(2, '0')}-${String(value.getDate()).padStart(2, '0')}`;
  const turkish = /^(\d{1,2})[./](\d{1,2})[./](\d{4})$/.exec(text);
  if (turkish) text = `${turkish[3]}-${turkish[2].padStart(2, '0')}-${turkish[1].padStart(2, '0')}`;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(text)) return '';
  const [year, month, day] = text.split('-').map(Number);
  const parsed = new Date(year, month - 1, day);
  return parsed.getFullYear() === year && parsed.getMonth() === month - 1 && parsed.getDate() === day ? text : '';
};

export const fillingImportFingerprint = (row: Pick<FillingImportRow, 'date' | 'shift' | 'machineName' | 'values'>, fields: FillingLineField[]) => JSON.stringify([
  row.date, row.shift.trim(), row.machineName.trim(),
  ...fields.filter(field => !field.computed).slice().sort((a, b) => a.key.localeCompare(b.key)).map(field => [field.key, field.type === 'number' ? importNumber(row.values[field.key]) : (row.values[field.key] || '').trim()]),
]);

export function previewFillingImport(matrix: unknown[][], fields: FillingLineField[], workOrderNumber: string, machineNames: string[], defaultMachine: string, existingRecords: FillingLineRecord[]): FillingImportRow[] {
  if (!matrix.length) throw new Error('Excel dosyası boş.');
  const headers = matrix[0].map(headerKey);
  const index = (label: string) => headers.indexOf(headerKey(label));
  const requiredHeaders = ['Tarih', 'Vardiya', ...fields.filter(field => field.required && !field.computed).map(field => field.label)];
  const missing = requiredHeaders.filter(label => index(label) < 0);
  if (missing.length) throw new Error(`Eksik sütunlar: ${missing.join(', ')}. Bu bölümün Excel şablonunu kullanın.`);
  const dataColumns = ['Tarih', 'Vardiya', 'İş Emri', 'Makine', ...fields.filter(field => !field.computed).map(field => field.label)];
  if (dataColumns.some(label => headers.filter(header => header === headerKey(label)).length > 1)) throw new Error('Excel sütun adları tekrarlanıyor. Her veri sütununun adı farklı olmalıdır.');
  const existing = new Set(existingRecords.filter(record => record.syncStatus !== 'failed').map(record => fillingImportFingerprint({ date: record.date, shift: record.shift || '', machineName: record.machineName || record.values?.machine || '', values: record.values || {} }, fields)));
  const seen = new Set<string>();
  const result: FillingImportRow[] = [];
  matrix.slice(1).forEach((cells, offset) => {
    const read = (label: string) => index(label) < 0 ? '' : cells[index(label)] ?? '';
    if (!dataColumns.some(label => String(read(label)).trim())) return;
    const row: FillingImportRow = { rowNumber: offset + 2, date: importDate(read('Tarih')), shift: String(read('Vardiya')).trim().replace(/–/g, '-'), machineName: String(read('Makine')).trim() || defaultMachine, values: {}, errors: [], duplicate: false };
    if (!row.date) row.errors.push('Tarih geçersiz');
    if (!row.shift) row.errors.push('Vardiya eksik');
    if (!machineNames.includes(row.machineName)) row.errors.push('Bu bölümden geçerli bir makine seçilmeli');
    const order = String(read('İş Emri')).trim();
    if (order && order !== workOrderNumber) row.errors.push(`İş emri ${workOrderNumber} olmalı`);
    fields.filter(field => !field.computed).forEach(field => {
      const value = read(field.label);
      if (field.type === 'number') {
        const number = importNumber(value);
        if (!Number.isSafeInteger(number) || number < 0) row.errors.push(`${field.label}: sıfır veya pozitif tam sayı girin`);
        row.values[field.key] = String(value).trim() ? String(number) : '';
      } else row.values[field.key] = String(value).trim();
      if (field.required && !row.values[field.key]) row.errors.push(`${field.label} eksik`);
    });
    if (!fields.some(field => ['production', 'scrap', 'secondQuality'].includes(field.group || '') && importNumber(row.values[field.key]) > 0)) row.errors.push('Üretim, hurda veya B kalite adedi girin');
    const fingerprint = fillingImportFingerprint(row, fields);
    row.duplicate = existing.has(fingerprint) || seen.has(fingerprint);
    if (!row.errors.length) seen.add(fingerprint);
    result.push(row);
  });
  if (result.length > 500) throw new Error('Bir dosyada en fazla 500 kayıt aktarabilirsiniz. Dosyayı bölerek yükleyin.');
  if (!result.length) throw new Error('Aktarılacak veri satırı bulunamadı.');
  return result;
}
