import { isMasterParameter, isValueWithinTolerance, parseTolerance, qcProductGroup, templateForRecord, type QCRecord, type QCTemplate } from './quality-control';

export const QC_STATS_RECORD_LIMIT = 500;
export const QC_STATS_MAX_DAYS = 31;
export const QC_STATS_CACHE_MS = 5 * 60 * 1000;

export function validateQCStatisticsDates(start: string, end: string) {
  const parse = (value: string) => {
    const stamp = Date.parse(`${value}T00:00:00Z`);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(value) || !Number.isFinite(stamp) || new Date(stamp).toISOString().slice(0, 10) !== value) throw new Error('Geçerli bir tarih seçin.');
    return stamp;
  };
  const days = (parse(end) - parse(start)) / 86400000 + 1;
  if (days < 1) throw new Error('Başlangıç tarihi bitişten sonra olamaz.');
  if (days > QC_STATS_MAX_DAYS) throw new Error('Tek raporda en fazla 31 gün seçebilirsiniz.');
}

type Person = { name: string; checks: number; issues: number; photos: number };
type Machine = { name: string; checks: number; issues: number };
export function qcStatistics(records: QCRecord[], templates: QCTemplate[]) {
  const people = new Map<string, Person>();
  const machines = new Map<string, Machine>();
  const seen = new Set<string>();
  let checks = 0, issues = 0, photos = 0, unresolved = 0, legacyChecks = 0;
  const person = (name?: string) => {
    const key = name?.trim() || 'Belirtilmemiş';
    if (!people.has(key)) people.set(key, { name: key, checks: 0, issues: 0, photos: 0 });
    return people.get(key)!;
  };
  for (const record of records) {
    if (seen.has(record.id)) continue;
    seen.add(record.id);
    const template = templateForRecord(record, templates.find(item => item.id === record.templateId));
    const parameters = new Map(template?.parameters.map(item => [item.id, item]) || []);
    // Count one parameter at one control hour once, not Min + Maks as two defects.
    for (const [hour, values] of Object.entries(record.measurements || {})) {
      for (const [id, value] of Object.entries(values || {})) {
        const entered = [value?.min, value?.max].map(item => String(item ?? '').trim()).filter(Boolean);
        if (!entered.length) continue;
        const parameter = parameters.get(id);
        const master = parameter ? isMasterParameter(parameter) : entered.every(item => ['OK', 'REJ', 'UYGUN'].includes(item.toUpperCase()));
        if (!parameter || (!master && !parseTolerance(parameter.tolerance))) { unresolved++; continue; }
        const actor = person(value.inspector || record.inspectors?.[hour]);
        if (!value.inspector?.trim()) legacyChecks++;
        const bad = entered.some(item => !isValueWithinTolerance(item, parameter.tolerance, master));
        const machineName = `${qcProductGroup(template!)} · ${parameter.machineNo?.trim() ? `Makine ${parameter.machineNo.trim()}` : 'Makine belirtilmemiş'}${parameter.hatNo?.trim() ? ` · Hat ${parameter.hatNo.trim()}` : ''}`;
        if (!machines.has(machineName)) machines.set(machineName, { name: machineName, checks: 0, issues: 0 });
        const machine = machines.get(machineName)!;
        checks++; actor.checks++; machine.checks++;
        if (bad) { issues++; actor.issues++; machine.issues++; }
      }
    }
    const photoIds = new Set<string>();
    for (const photo of record.attachments || []) {
      if (photoIds.has(photo.id)) continue;
      photoIds.add(photo.id); photos++; person(photo.uploadedBy).photos++;
    }
  }
  return { forms: seen.size, checks, issues, photos, unresolved, legacyChecks,
    people: [...people.values()].sort((a, b) => b.issues - a.issues || b.photos - a.photos || a.name.localeCompare(b.name, 'tr')),
    machines: [...machines.values()].sort((a, b) => b.issues - a.issues || b.checks - a.checks || a.name.localeCompare(b.name, 'tr')) };
}

export type QCStatistics = ReturnType<typeof qcStatistics>;
