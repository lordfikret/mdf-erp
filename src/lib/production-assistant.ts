import type { Machine, ProductionEntry } from './data';
import { calculateGoodProduction, calculateProductionEntryTotals } from './production-calculations';

export const ASSISTANT_TIMEZONE = 'Asia/Famagusta';
export const ASSISTANT_MAX_RECORDS = 10000;
export type AssistantScope = { from: string; to: string; machineIds: string[]; workOrder: string };
export type AssistantMessage = { role: 'user' | 'assistant'; text: string };
export type AssistantAnswer = { reply: string; report: AssistantReport | null; needsClarification: boolean };
export type AssistantPlan = AssistantScope & { question: string; explanation: string; clarification: string; machines: { id: string; name: string; department: string }[] };
export type AssistantTotals = { production: number; good: number; scrap: number; bQuality: number; secondary: number; records: number };
export type AssistantGroup = AssistantTotals & { name: string; department?: string };
export type AssistantReport = {
  id: string; scope: AssistantScope; machines: string[]; totals: AssistantTotals;
  byMachine: AssistantGroup[]; byDepartment: AssistantGroup[]; daily: AssistantGroup[];
  generatedAt: string; scanned: number; cached: boolean; warnings: string[]; summary: string[];
};
export const emptyAssistantTotals = (): AssistantTotals => ({ production: 0, good: 0, scrap: 0, bQuality: 0, secondary: 0, records: 0 });
export function assistantDate(value: Date | string) {
  const parts = new Intl.DateTimeFormat('en-CA', { timeZone: ASSISTANT_TIMEZONE, year: 'numeric', month: '2-digit', day: '2-digit' }).formatToParts(new Date(value));
  return ['year','month','day'].map(key => parts.find(part => part.type === key)?.value).join('-');
}
export function validAssistantDay(day: string) {
  return /^\d{4}-\d{2}-\d{2}$/.test(day) && Number.isFinite(Date.parse(`${day}T00:00:00Z`)) && new Date(`${day}T00:00:00Z`).toISOString().slice(0,10) === day;
}
export function assistantBounds(scope: AssistantScope) {
  if (!validAssistantDay(scope.from) || !validAssistantDay(scope.to)) throw new Error('Geçerli başlangıç ve bitiş tarihi seçin.');
  const duration = (Date.parse(scope.to) - Date.parse(scope.from)) / 86400000;
  if (duration < 0 || duration > 92) throw new Error('Tarih aralığı en fazla 93 gün olabilir.');
  const midnight = (day: string) => {
    const target = Date.parse(`${day}T00:00:00Z`);
    let instant = target;
    for (let i = 0; i < 3; i++) {
      const parts = new Intl.DateTimeFormat('en-CA', { timeZone: ASSISTANT_TIMEZONE, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23' }).formatToParts(new Date(instant));
      const part = (key: string) => parts.find(p => p.type === key)!.value;
      const wall = Date.parse(`${part('year')}-${part('month')}-${part('day')}T${part('hour')}:${part('minute')}:${part('second')}Z`);
      instant += target - wall;
    }
    return new Date(instant).toISOString();
  };
  const next = new Date(`${scope.to}T00:00:00Z`); next.setUTCDate(next.getUTCDate() + 1);
  return { from: midnight(scope.from), until: midnight(next.toISOString().slice(0,10)) };
}
export function assistantRate(value: number, totals: AssistantTotals) {
  const denominator = totals.good + totals.scrap + totals.bQuality;
  return denominator > 0 ? value / denominator * 100 : 0;
}
export function aggregateAssistant(entries: ProductionEntry[], machines: Machine[]) {
  const known = new Map(machines.map(machine => [machine.name, machine]));
  const totals = emptyAssistantTotals();
  const machineGroups = new Map<string, AssistantGroup>(), departmentGroups = new Map<string, AssistantGroup>(), days = new Map<string, AssistantGroup>();
  const ids = new Set<string>();
  for (const entry of entries) {
    if (ids.has(entry.id)) continue;
    ids.add(entry.id);
    const machine = known.get(entry.machine);
    if (!machine?.metricDefinitions?.length && !entry.metricDefinitionsSnapshot?.length && !entry.fillingLineTotals) throw new Error(`${entry.machine}: metrik tanımı bulunamadığı için doğru toplam hesaplanamadı.`);
    const calculated = calculateProductionEntryTotals(machine, entry);
    const amount: AssistantTotals = { production: calculated.production, good: calculateGoodProduction(machine, entry), scrap: calculated.scrap, bQuality: calculated.bQuality, secondary: calculated.secondaryProduction, records: 1 };
    if (Object.values(amount).some(value => !Number.isFinite(value))) throw new Error('Sonlu olmayan bir üretim değeri bulundu.');
    const department = entry.department || machine?.department || 'Bölümsüz';
    const date = assistantDate(entry.queryTimestamp || entry.timestamp);
    const groups: AssistantTotals[] = [totals];
    for (const [map, key] of [[machineGroups, entry.machine], [departmentGroups, department], [days, date]] as const) {
      if (!map.has(key)) map.set(key, { ...emptyAssistantTotals(), name: key, ...(map === machineGroups ? { department } : {}) });
      groups.push(map.get(key)!);
    }
    for (const group of groups) for (const key of Object.keys(amount) as (keyof AssistantTotals)[]) group[key] += amount[key];
  }
  const byMachine = [...machineGroups.values()].sort((a,b) => b.production - a.production);
  const byDepartment = [...departmentGroups.values()].sort((a,b) => a.name.localeCompare(b.name, 'tr'));
  const warnings = byDepartment.length > 1 ? ['Farklı işlem aşamaları birlikte seçili. Toplamlar nihai ürün adedi değil, işlem toplamıdır.'] : [];
  return { totals, byMachine, byDepartment, daily: [...days.values()].sort((a,b) => a.name.localeCompare(b.name)), warnings,
    summary: totals.records ? [`${totals.records.toLocaleString('tr-TR')} kayıt, ${byMachine.length} makine değerlendirildi.`, `Hurda oranı %${assistantRate(totals.scrap, totals).toFixed(2)}.`, `En yüksek üretim: ${byMachine[0].name} (${byMachine[0].production.toLocaleString('tr-TR')} adet).`] : ['Seçilen kapsamda üretim kaydı bulunamadı.'] };
}
