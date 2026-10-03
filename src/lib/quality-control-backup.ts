import { compareQCTemplates, normalizeQCRecord, shiftHours, templateForRecord, type QCRecord, type QCTemplate } from './quality-control';

export const QC_BACKUP_FOLDER = '1j8tmZOIDH9l5FTKlKmF0a6DSCfJXva8f';
export const QC_BACKUP_PDF_LIMIT = 50 * 1024 * 1024;

export function qcReportEntries(records: QCRecord[], templates: QCTemplate[]) {
  return records.map(record => {
    const template = templateForRecord(record, templates.find(item => item.id === record.templateId));
    if (!template) throw new Error(`${record.templateName}: kayıtlı şablon bulunamadı. Rapor eksiksiz oluşturulamıyor.`);
    return { record: normalizeQCRecord(record), template, hours: shiftHours(template, record.shift) };
  }).sort((a, b) => compareQCTemplates(a.template, b.template) || a.record.shift.localeCompare(b.record.shift, 'tr') || a.record.id.localeCompare(b.record.id));
}

// Compare the actual snapshot, not only updatedAt: legacy records may omit it.
export function qcBackupSnapshot(records: QCRecord[], templates: QCTemplate[] = []) {
  const canonical = (value: any): any => Array.isArray(value) ? value.map(canonical)
    : value && typeof value === 'object' ? Object.fromEntries(Object.keys(value).sort().map(key => [key, canonical(value[key])])) : value;
  return JSON.stringify(canonical(qcReportEntries(records, templates).sort((a, b) => a.record.id.localeCompare(b.record.id))));
}

export function validQCBackupDate(value: unknown): value is string {
  return typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value)
    && !Number.isNaN(Date.parse(`${value}T12:00:00Z`)) && new Date(`${value}T12:00:00Z`).toISOString().slice(0, 10) === value;
}
