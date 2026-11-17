"use client";
import { Download, Printer, ArrowUpRight } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { dailyOvertimeEntries, type DailyOvertimeGroup } from '@/lib/overtime-request-list';
import { overtimeDuration, summarizeOvertimeMinutes, type OvertimeRecord, type OvertimeRow } from '@/lib/overtime';

function duration(row: OvertimeRow) { const result = summarizeOvertimeMinutes([row]); return result.invalidCount ? 'Saati kontrol edin' : overtimeDuration(result.minutes); }
export function OvertimeDailyList({ group, busy, canExport, complete, onOpen, onReport }: {
  group: DailyOvertimeGroup; busy: boolean; canExport: boolean; complete: boolean;
  onOpen: (record: OvertimeRecord) => void; onReport: (mode: 'pdf' | 'print') => void;
}) {
  const entries = dailyOvertimeEntries(group), summary = summarizeOvertimeMinutes(entries.map(entry => entry.row));
  const counts = { pending: 0, approved: 0, rejected: 0 };
  entries.forEach(entry => counts[entry.row.decision]++);
  return <section className="min-w-0 overflow-hidden rounded-xl border bg-card shadow-sm" aria-label="Günlük mesai listesi">
    <header className="flex flex-wrap items-center justify-between gap-3 border-b p-3">
      <div><h2 className="font-semibold">{group.date.split('-').reverse().join('.')} · Günlük Talepler</h2><p className="mt-1 text-xs text-muted-foreground">{group.creator || 'Hazırlayan belirtilmemiş'} · {group.records.length} talep · {entries.length} personel satırı</p></div>
      {canExport && <div className="flex gap-1"><Button size="sm" variant="outline" disabled={busy || !complete || !!summary.invalidCount} onClick={() => onReport('pdf')}><Download className="mr-1 size-4" />Günlük PDF</Button><Button size="sm" variant="outline" disabled={busy || !complete || !!summary.invalidCount} onClick={() => onReport('print')}><Printer className="mr-1 size-4" />Yazdır</Button></div>}
    </header>
    <div className="flex flex-wrap items-center gap-x-4 gap-y-1 border-b bg-muted/20 px-3 py-2 text-xs"><span className="text-amber-700">Bekleyen: {counts.pending}</span><span className="text-emerald-700">Onaylı: {counts.approved}</span><span className="text-red-700">Reddedilen: {counts.rejected}</span><strong className="ml-auto">Toplam: {summary.invalidCount ? 'Saatleri kontrol edin' : overtimeDuration(summary.minutes)}</strong></div>
    {!complete && <p className="border-b px-3 py-2 text-xs text-amber-800">Liste yüklenen kayıtları içeriyor. Tam günlük rapor için kalan kayıtları yükleyin.</p>}
    <div className="max-h-[65dvh] overflow-auto"><table className="w-full min-w-[950px] text-left text-xs">
      <thead className="sticky top-0 z-10 bg-muted"><tr>{['Ad Soyad', 'Hat/Departman', 'Kısım', 'Görev', 'Mesai Tarihi', 'İş Başl.', 'İş Bitiş', 'Mola', 'Fazla Mesai', 'Durum', 'Talep', ''].map((label, i) => <th key={i} className="border-b px-2 py-2 font-semibold">{label}</th>)}</tr></thead>
      <tbody className="divide-y">{entries.map(({key, record, row}) => <tr key={key} className={row.decision === 'approved' ? 'bg-emerald-50/50' : row.decision === 'rejected' ? 'bg-red-50/50' : 'hover:bg-muted/30'}>
        <td className="min-w-[140px] px-2 py-2 font-medium">{row.name}</td><td className="px-2 py-2">{row.department || '-'}</td><td className="px-2 py-2">{row.section || '-'}</td><td className="px-2 py-2">{row.job || '-'}</td>
        <td className="whitespace-nowrap px-2 py-2">{row.date.split('-').reverse().join('.')}</td><td className="px-2 py-2">{row.start}</td><td className="px-2 py-2">{row.end}{row.endDate !== row.date ? ' (+1)' : ''}</td><td className="whitespace-nowrap px-2 py-2">{row.breakMinutes} dk</td><td className="whitespace-nowrap px-2 py-2 font-semibold">{duration(row)}</td>
        <td className="whitespace-nowrap px-2 py-2"><strong className={row.decision === 'approved' ? 'text-emerald-700' : row.decision === 'rejected' ? 'text-red-700' : 'text-amber-700'}>{row.decision === 'approved' ? 'Onaylandı' : row.decision === 'rejected' ? 'Reddedildi' : 'Bekliyor'}</strong></td><td className="whitespace-nowrap px-2 py-2 text-muted-foreground">{record.number}</td>
        <td className="px-2 py-2"><Button size="sm" variant="ghost" disabled={busy} onClick={() => onOpen(record)} aria-label={`${row.name} için ${record.number} talebini aç`}><ArrowUpRight className="mr-1 size-3.5" />Talebi Aç</Button></td>
      </tr>)}</tbody>
    </table></div>
  </section>;
}
