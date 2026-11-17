"use client";
import { overtimeDuration, overtimeMinutes, type OvertimeRow } from '@/lib/overtime';
import { compareOvertimePersonnel } from '@/lib/overtime-personnel';
function duration(row: OvertimeRow) { try { return overtimeDuration(overtimeMinutes(row)); } catch { return 'Saati kontrol edin'; } }

export function OvertimeRequestRows({ rows, busy, canApprove, picked, onPick }: {
  rows: OvertimeRow[]; busy: boolean; canApprove: boolean; picked: string[]; onPick: (id: string, checked: boolean) => void;
}) {
  return <div className="max-h-[65dvh] overflow-auto border-t">
    <table className="w-full min-w-[850px] text-left text-xs">
      <thead className="sticky top-0 z-10 bg-muted"><tr>{['', 'Ad Soyad', 'Hat/Departman', 'Kısım', 'Görev', 'Tarih', 'İş Başl.', 'İş Bitiş', 'Mola', 'Fazla Mesai', 'Karar'].map((label, index) => <th key={index} className="border-b px-2 py-2 font-semibold">{label}</th>)}</tr></thead>
      <tbody className="divide-y">{[...rows].sort(compareOvertimePersonnel).map(row => <tr key={row.id} className={row.decision === 'approved' ? 'bg-emerald-50/50' : row.decision === 'rejected' ? 'bg-red-50/50' : 'hover:bg-muted/30'}>
        <td className="px-2 py-2"><input type="checkbox" aria-label={`${row.name} onay için seç`} disabled={busy || !canApprove || row.decision !== 'pending'} checked={picked.includes(row.id)} onChange={event => onPick(row.id, event.target.checked)} /></td>
        <td className="min-w-[140px] px-2 py-2 font-medium">{row.name}{(row.note || row.decisionNote || row.reviewedAt) && <details className="mt-1 text-[11px] font-normal"><summary className="cursor-pointer text-muted-foreground">Ayrıntı</summary>{row.note && <p className="max-w-60 whitespace-pre-wrap break-words">{row.note}</p>}{row.decisionNote && <p className="max-w-60 whitespace-pre-wrap break-words">Karar: {row.decisionNote}</p>}{row.reviewedAt && <p>{new Date(row.reviewedAt).toLocaleString('tr-TR', { timeZone: 'Asia/Famagusta' })}</p>}</details>}</td>
        <td className="px-2 py-2">{row.department || '-'}</td><td className="px-2 py-2">{row.section || '-'}</td><td className="px-2 py-2">{row.job || '-'}</td>
        <td className="whitespace-nowrap px-2 py-2">{row.date.split('-').reverse().join('.')}</td><td className="px-2 py-2">{row.start}</td><td className="px-2 py-2">{row.end}{row.endDate !== row.date && <span className="ml-1 text-muted-foreground">(+1)</span>}</td>
        <td className="whitespace-nowrap px-2 py-2">{row.breakMinutes} dk</td><td className="whitespace-nowrap px-2 py-2 font-semibold">{duration(row)}</td>
        <td className="px-2 py-2"><strong className={row.decision === 'approved' ? 'text-emerald-700' : row.decision === 'rejected' ? 'text-red-700' : 'text-amber-700'}>{row.decision === 'approved' ? 'Onaylandı' : row.decision === 'rejected' ? 'Reddedildi' : 'Bekliyor'}</strong>{row.reviewedBy && <p className="mt-0.5 text-[11px]">{row.reviewedBy}</p>}</td>
      </tr>)}</tbody>
    </table>
  </div>;
}
