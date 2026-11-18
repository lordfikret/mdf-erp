"use client";
import * as React from 'react';
import { Check, ChevronDown, Download, Printer, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@/components/ui/dropdown-menu';
import { Textarea } from '@/components/ui/textarea';
import { dailyOvertimeEntries, type DailyOvertimeGroup } from '@/lib/overtime-request-list';
import { overtimeDateLabel, overtimeDecisionLabel, overtimeHoursLabel, overtimePeriods } from '@/lib/overtime-sheet';
import { summarizeOvertimeMinutes, type OvertimeRecord } from '@/lib/overtime';

type Entry = ReturnType<typeof dailyOvertimeEntries>[number];
export type OvertimeReviewItem = { record: OvertimeRecord; ids: string[] };

export function OvertimeDailyList({ group, busy, canApprove, canExport, complete, onManage, onReport, onReview, mailStatus }: {
  group: DailyOvertimeGroup; busy: boolean; canApprove: boolean; canExport: boolean; complete: boolean;
  onManage?: (record: OvertimeRecord) => void; onReport: (mode: 'pdf' | 'print') => void;
  onReview: (items: OvertimeReviewItem[], decision: 'approved' | 'rejected', note: string) => Promise<void>;
  mailStatus?: string[];
}) {
  const entries = dailyOvertimeEntries(group);
  const pending = entries.filter(entry => entry.row.decision === 'pending');
  const showDecisions = canApprove && pending.length > 0;
  const manageByName = group.decision === 'pending' && onManage;
  const showManageMenu = !!onManage && !manageByName;
  const [chosen, setChosen] = React.useState<string[]>([]);
  const [rejectEntries, setRejectEntries] = React.useState<Entry[] | null>(null);
  const reviewLock = React.useRef(false);
  const openingRequest = React.useRef(false);
  const [note, setNote] = React.useState('');
  const picked = pending.filter(entry => chosen.includes(entry.key));
  const all = !!pending.length && picked.length === pending.length;
  const checkAll = React.useRef<HTMLInputElement>(null);
  React.useEffect(() => { if (checkAll.current) checkAll.current.indeterminate = !all && !!picked.length; }, [all, picked.length]);
  const start = (entries: Entry[], decision: 'approved' | 'rejected') => {
    if (decision === 'approved') void submit(entries, decision, '');
    else { setNote(''); setRejectEntries(entries); }
  };
  const periods = overtimePeriods(entries.map(entry => entry.row));
  const reasons = [...new Set(group.records.map(record => record.reason).filter(Boolean))];
  const submit = async (entries: Entry[], decision: 'approved' | 'rejected', explanation: string) => {
    if (!canApprove || !entries.length || busy || reviewLock.current) return;
    reviewLock.current = true;
    const byRecord = new Map<string, OvertimeReviewItem>();
    for (const { record, row } of entries) {
      const item = byRecord.get(record.id) || { record, ids: [] };
      item.ids.push(row.id); byRecord.set(record.id, item);
    }
    try { await onReview([...byRecord.values()], decision, explanation.trim()); }
    catch { /* Workspace displays the exact saved / remaining count. */ }
    finally { reviewLock.current = false; setRejectEntries(null); setChosen([]); }
  };
  return <section className="min-w-0 rounded-xl border bg-card" aria-label="Günlük mesai listesi">
    <header className="flex flex-wrap items-center justify-between gap-1 border-b px-2.5 py-2 sm:px-4">
      <div className="min-w-0">
        <h2 className="break-words text-sm font-semibold"><time dateTime={group.date} title={overtimeDateLabel(group.date)}>{overtimeDateLabel(group.date, true)}</time> · {group.creator || 'Mesai talepleri'}</h2>
        {group.decision === 'pending' && <p className="text-[11px] text-muted-foreground">{entries.length} bekleyen mesai</p>}
      </div>
      {(canExport || showManageMenu) && <div className="flex gap-1">
        {canExport && <>
          <Button size="icon" variant="ghost" className="size-9" title="Günlük PDF" aria-label="Günlük PDF" disabled={busy || !complete || !!summarizeOvertimeMinutes(entries.map(entry => entry.row)).invalidCount} onClick={() => onReport('pdf')}><Download className="size-4" /></Button>
          <Button size="icon" variant="ghost" className="size-9" title="Yazdır" aria-label="Yazdır" disabled={busy || !complete || !!summarizeOvertimeMinutes(entries.map(entry => entry.row)).invalidCount} onClick={() => onReport('print')}><Printer className="size-4" /></Button>
        </>}
        {showManageMenu && onManage && <DropdownMenu modal={false}>
          <DropdownMenuTrigger asChild><Button size="sm" variant="ghost" className="h-9 gap-1 px-2 text-xs" disabled={busy}>İşlemler <ChevronDown className="size-3.5" /></Button></DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="max-h-[var(--radix-dropdown-menu-content-available-height)] w-56 overflow-y-auto"
            onCloseAutoFocus={event => { if (openingRequest.current) event.preventDefault(); openingRequest.current = false; }}>
            {group.records.map(record => <DropdownMenuItem key={record.id} onSelect={() => { openingRequest.current = true; onManage(record); }}>
              <span className="min-w-0">
                <span className="block font-medium">{record.number}</span>
                <span className="block truncate text-xs text-muted-foreground">{record.rows.length === 1 ? record.rows[0].name : `${record.rows.length} personel`}</span>
              </span>
            </DropdownMenuItem>)}
          </DropdownMenuContent>
        </DropdownMenu>}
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
            <td className="break-words px-1 py-1.5 font-medium">
              {manageByName ? <button type="button" className="max-w-full break-words text-left text-primary underline decoration-dotted underline-offset-2 hover:decoration-solid disabled:opacity-60"
                disabled={busy} title="Talep ayrıntıları" aria-label={`${row.name} · ${record.number} talep ayrıntıları`} onClick={() => manageByName(record)}>{row.name}</button> : row.name}
              {periods.length > 1 && <span className="block text-[10px] font-normal tabular-nums text-muted-foreground">{overtimeDateLabel(row.date, true)} · {overtimeHoursLabel(row)}</span>}
            </td>
            <td className="px-1 text-right font-medium">{overtimeDecisionLabel(row)}</td>
          </tr>;
        })}
      </tbody>
    </table>
    <Dialog open={!!rejectEntries} onOpenChange={open => { if (!open && !busy) setRejectEntries(null); }}>
      <DialogContent className="max-h-[94dvh] w-[calc(100%_-_1rem)] max-w-xl gap-2 overflow-y-auto rounded-lg p-3 pt-5 sm:p-5" onOpenAutoFocus={event => event.preventDefault()}>
        <DialogTitle>Mesaiyi Reddet</DialogTitle>
        <DialogDescription>{rejectEntries?.length} kayıt · {overtimePeriods(rejectEntries?.map(entry => entry.row) || []).slice(0, 3).join(' / ')}</DialogDescription>
        <Textarea aria-label="Red gerekçesi" placeholder="Red gerekçesi" maxLength={1000} rows={2} value={note} onChange={event => setNote(event.target.value)} />
        <div className="sticky bottom-0 flex justify-end gap-2 border-t bg-background py-2">
          <Button size="sm" variant="outline" disabled={busy} onClick={() => setRejectEntries(null)}>Vazgeç</Button>
          <Button size="sm" variant="destructive" disabled={busy || !rejectEntries || !note.trim()} onClick={() => void submit(rejectEntries || [], 'rejected', note)}>Reddi Kaydet</Button>
        </div>
      </DialogContent>
    </Dialog>
  </section>;
}
