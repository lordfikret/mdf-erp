"use client";
import * as React from 'react';
import { Check, Download, Ellipsis, Printer, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog';
import { Textarea } from '@/components/ui/textarea';
import { dailyOvertimeEntries, dailyOvertimeReport, type DailyOvertimeGroup } from '@/lib/overtime-request-list';
import { overtimeDateLabel, overtimeDecisionLabel, overtimeHoursLabel, overtimePeriods } from '@/lib/overtime-sheet';
import { overtimeReportHtml, overtimeReportPages } from '@/lib/overtime-report';
import { summarizeOvertimeMinutes, type OvertimeRecord } from '@/lib/overtime';

type Entry = ReturnType<typeof dailyOvertimeEntries>[number];
export type OvertimeReviewItem = { record: OvertimeRecord; ids: string[] };

function SheetPreview({ pages }: { pages: string[] }) {
  const outer = React.useRef<HTMLDivElement>(null);
  const [page, setPage] = React.useState(0);
  const [width, setWidth] = React.useState(0);
  React.useEffect(() => {
    if (!outer.current) return;
    const node = outer.current;
    const measure = () => setWidth(node.clientWidth);
    const observer = new ResizeObserver(measure);
    observer.observe(node); measure();
    return () => observer.disconnect();
  }, []);
  const scale = width / 800;
  return <div className="grid gap-1">
    <div ref={outer} className="relative mx-auto w-full max-w-[470px] overflow-hidden border bg-white shadow-sm" style={{ aspectRatio: '210/297' }}>
      {width > 0 && <iframe title="A4 mesai formu önizlemesi" sandbox="" scrolling="no" srcDoc={overtimeReportHtml([pages[page]])} className="pointer-events-none absolute inset-0 origin-top-left border-0" style={{ width: 800, height: 1131, transform: `scale(${scale})` }} />}
    </div>
    {pages.length > 1 && <div className="flex items-center justify-center gap-2">
      <Button type="button" size="sm" variant="outline" disabled={page === 0} onClick={() => setPage(page - 1)}>Önceki</Button>
      <span className="text-xs">{page + 1} / {pages.length}</span>
      <Button type="button" size="sm" variant="outline" disabled={page === pages.length - 1} onClick={() => setPage(page + 1)}>Sonraki</Button>
    </div>}
  </div>;
}

export function OvertimeDailyList({ group, busy, canApprove, canExport, complete, onManage, onReport, onReview, mailStatus }: {
  group: DailyOvertimeGroup; busy: boolean; canApprove: boolean; canExport: boolean; complete: boolean;
  onManage: (record: OvertimeRecord) => void; onReport: (mode: 'pdf' | 'print') => void;
  onReview: (items: OvertimeReviewItem[], decision: 'approved' | 'rejected', note: string) => Promise<void>;
  mailStatus?: string[];
}) {
  const entries = dailyOvertimeEntries(group);
  const pending = entries.filter(entry => entry.row.decision === 'pending');
  const showDecisions = canApprove && pending.length > 0;
  const [chosen, setChosen] = React.useState<string[]>([]);
  const [review, setReview] = React.useState<{ entries: Entry[]; decision: 'approved' | 'rejected' } | null>(null);
  const [note, setNote] = React.useState('');
  const picked = pending.filter(entry => chosen.includes(entry.key));
  const all = !!pending.length && picked.length === pending.length;
  const checkAll = React.useRef<HTMLInputElement>(null);
  React.useEffect(() => { if (checkAll.current) checkAll.current.indeterminate = !all && !!picked.length; }, [all, picked.length]);
  const start = (entries: Entry[], decision: 'approved' | 'rejected') => {
    setNote(''); setReview({ entries, decision });
  };
  const periods = overtimePeriods(entries.map(entry => entry.row));
  const reasons = [...new Set(group.records.map(record => record.reason).filter(Boolean))];
  let pages: string[] = [];
  if (review?.decision === 'approved') {
    const record = dailyOvertimeReport(group);
    const rows = review.entries.map(({ row, key }) => ({ ...row, id: key, decision: 'approved' as const }));
    try {
      const dates = rows.map(row => row.date).sort();
      pages = overtimeReportPages({ ...record, rows, startDate: dates[0], endDate: dates.at(-1)!,
        reason: [...new Set(review.entries.map(entry => entry.record.reason).filter(Boolean))].join(' · ') });
    } catch { /* Invalid source data remains unconfirmed. */ }
  }
  const submit = async () => {
    if (!review || busy) return;
    const byRecord = new Map<string, OvertimeReviewItem>();
    for (const { record, row } of review.entries) {
      const item = byRecord.get(record.id) || { record, ids: [] };
      item.ids.push(row.id); byRecord.set(record.id, item);
    }
    try { await onReview([...byRecord.values()], review.decision, note.trim()); }
    catch { /* Workspace displays the exact saved / remaining count. */ }
    finally { setReview(null); setChosen([]); }
  };
  return <section className="min-w-0 rounded-xl border bg-card" aria-label="Günlük mesai listesi">
    <header className="flex flex-wrap items-center justify-between gap-1 border-b px-2.5 py-2 sm:px-4">
      <h2 className="min-w-0 break-words text-sm font-semibold"><time dateTime={group.date} title={overtimeDateLabel(group.date)}>{overtimeDateLabel(group.date, true)}</time> · {group.creator || 'Mesai talepleri'}</h2>
      {canExport && <div className="flex gap-1">
        <Button size="icon" variant="ghost" className="size-9" title="Günlük PDF" aria-label="Günlük PDF" disabled={busy || !complete || !!summarizeOvertimeMinutes(entries.map(entry => entry.row)).invalidCount} onClick={() => onReport('pdf')}><Download className="size-4" /></Button>
        <Button size="icon" variant="ghost" className="size-9" title="Yazdır" aria-label="Yazdır" disabled={busy || !complete || !!summarizeOvertimeMinutes(entries.map(entry => entry.row)).invalidCount} onClick={() => onReport('print')}><Printer className="size-4" /></Button>
      </div>}
    </header>
    <div className="space-y-1 border-b px-2.5 py-2 text-xs sm:px-4">
      <p className="tabular-nums font-medium">{periods.length <= 3 ? periods.join(' / ') : 'Çalışma saatleri personel adının altında'}</p>
      {!!reasons.length && (reasons.join(' · ').length > 160 ? <details className="text-muted-foreground"><summary>Açıklama</summary><p className="whitespace-pre-wrap break-words">{reasons.join(' · ')}</p></details> : <p className="whitespace-pre-wrap break-words text-muted-foreground">{reasons.join(' · ')}</p>)}
      {!!mailStatus?.length && <p className="text-muted-foreground" role="status">{mailStatus.join(' · ')}</p>}
      {!complete && canExport && <p className="text-muted-foreground">Tam günlük PDF için kalan talepleri yükleyin.</p>}
    </div>
    {showDecisions && picked.length > 0 && <div className="flex flex-wrap items-center gap-1.5 border-b px-2.5 py-2">
      <span className="mr-auto text-xs">{picked.length} seçili</span>
      <Button size="sm" disabled={busy} onClick={() => start(picked, 'approved')}>Onayla</Button>
      <Button size="sm" variant="outline" className="text-destructive" disabled={busy} onClick={() => start(picked, 'rejected')}>Reddet</Button>
    </div>}
    <table className="w-full table-fixed text-left text-xs">
      <thead className="border-b bg-muted/40">
        <tr>
          {showDecisions && <th scope="col" className="w-7 pl-2.5">
            <input ref={checkAll} type="checkbox" className="size-4 align-middle" checked={all} disabled={!pending.length || busy} aria-label="Bekleyenlerin tümünü seç" title="Bekleyenlerin tümünü seç" onChange={event => setChosen(event.target.checked ? pending.map(e => e.key) : [])} />
          </th>}
          {showDecisions && <th scope="col" className="w-[74px]"><span className="sr-only">Karar işlemleri</span></th>}
          <th scope="col" className="px-1 py-2">Ad Soyad</th>
          <th scope="col" className="w-[74px] px-1 text-right">Durum</th>
          <th scope="col" className="w-9"><span className="sr-only">Talep işlemleri</span></th>
        </tr>
      </thead>
      <tbody className="divide-y">
        {entries.map(entry => {
          const { key, record, row } = entry;
          const actionable = row.decision === 'pending';
          return <tr key={key} className={row.decision === 'approved' ? 'bg-emerald-500/5' : row.decision === 'rejected' ? 'bg-red-500/5' : ''}>
            {showDecisions && <td className="pl-2.5">{actionable && <input type="checkbox" className="size-4 align-middle" checked={chosen.includes(key)} disabled={busy} aria-label={`${row.name} seç`} onChange={event => setChosen(old => event.target.checked ? [...new Set([...old, key])] : old.filter(id => id !== key))} />}</td>}
            {showDecisions && <td>{actionable && <div className="flex">
              <Button size="icon" variant="ghost" className="size-9 text-emerald-700 dark:text-emerald-400" title="Onayla" aria-label={`${row.name} onayla`} disabled={busy} onClick={() => start([entry], 'approved')}><Check className="size-4" /></Button>
              <Button size="icon" variant="ghost" className="size-9 text-destructive" title="Reddet" aria-label={`${row.name} reddet`} disabled={busy} onClick={() => start([entry], 'rejected')}><X className="size-4" /></Button>
            </div>}</td>}
            <td className="break-words px-1 py-1.5 font-medium">{row.name}{periods.length > 1 && <span className="block text-[10px] font-normal tabular-nums text-muted-foreground">{overtimeDateLabel(row.date, true)} · {overtimeHoursLabel(row)}</span>}</td>
            <td className="px-1 text-right font-medium">{overtimeDecisionLabel(row)}</td>
            <td><Button size="icon" variant="ghost" className="size-9" title="Talep işlemleri" aria-label={`${record.number} işlemleri`} disabled={busy} onClick={() => onManage(record)}><Ellipsis className="size-4" /></Button></td>
          </tr>;
        })}
      </tbody>
    </table>
    <Dialog open={!!review} onOpenChange={open => { if (!open && !busy) setReview(null); }}>
      <DialogContent className="max-h-[94dvh] w-[calc(100%_-_1rem)] max-w-xl gap-2 overflow-y-auto rounded-lg p-3 pt-5 sm:p-5" onOpenAutoFocus={event => event.preventDefault()}>
        <DialogTitle>{review?.decision === 'approved' ? 'Mesai Onay Önizlemesi' : 'Mesaiyi Reddet'}</DialogTitle>
        <DialogDescription>{review?.entries.length} kayıt · {overtimePeriods(review?.entries.map(entry => entry.row) || []).slice(0, 3).join(' / ')}</DialogDescription>
        {review?.decision === 'approved' ? (pages.length ? <SheetPreview pages={pages} /> : <p className="text-sm text-destructive">Tarih veya saat bilgisi hatalı. Rapor hazırlanamadı.</p>) : <Textarea aria-label="Red gerekçesi" placeholder="Red gerekçesi" maxLength={1000} rows={2} value={note} onChange={event => setNote(event.target.value)} />}
        <div className="sticky bottom-0 flex justify-end gap-2 border-t bg-background py-2">
          <Button size="sm" variant="outline" disabled={busy} onClick={() => setReview(null)}>Vazgeç</Button>
          <Button size="sm" variant={review?.decision === 'rejected' ? 'destructive' : 'default'} disabled={busy || !review || (review.decision === 'rejected' ? !note.trim() : !pages.length)} onClick={() => void submit()}>
            {review?.decision === 'approved' ? 'Onayı Kaydet' : 'Reddi Kaydet'}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  </section>;
}
