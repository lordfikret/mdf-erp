"use client";
import * as React from 'react';
import { Check, ChevronDown, Copy, Download, Loader2, Printer, Undo2, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@/components/ui/dropdown-menu';
import { Textarea } from '@/components/ui/textarea';
import { dailyOvertimeEntries, type DailyOvertimeGroup } from '@/lib/overtime-request-list';
import { overtimeDateLabel, overtimeDecisionLabel, overtimeHoursLabel, overtimePeriods } from '@/lib/overtime-sheet';
import { overtimeDuration, overtimeMinutes, summarizeOvertimeMinutes, type OvertimeRecord } from '@/lib/overtime';
import { cn } from '@/lib/utils';

type Entry = ReturnType<typeof dailyOvertimeEntries>[number];
export type OvertimeReviewItem = { record: OvertimeRecord; ids: string[] };

export function OvertimeDailyList({ group, busy, canApprove, canExport, complete, onManage, onDuplicate, onReport, onReview, onUndo, undoing, selectionActive = true, onActivateSelection, mailStatus }: {
  group: DailyOvertimeGroup; busy: boolean; canApprove: boolean; canExport: boolean; complete: boolean;
  onManage?: (record: OvertimeRecord) => void; onDuplicate?: (record: OvertimeRecord) => void; onReport: (mode: 'pdf' | 'print') => void;
  onReview: (items: OvertimeReviewItem[], decision: 'approved' | 'rejected', note: string) => Promise<void>;
  onUndo?: (record: OvertimeRecord, row: Entry['row']) => void;
  undoing?: string | null;
  selectionActive?: boolean;
  onActivateSelection?: () => void;
  mailStatus?: string[];
}) {
  const entries = dailyOvertimeEntries(group);
  const pending = entries.filter(entry => entry.row.decision === 'pending');
  const showDecisions = canApprove && pending.length > 0;
  const showUndo = canApprove && !!onUndo && entries.some(entry => entry.row.decision !== 'pending');
  const [chosen, setChosen] = React.useState<string[]>([]);
  const [rejectEntries, setRejectEntries] = React.useState<Entry[] | null>(null);
  const [submitting, setSubmitting] = React.useState<'approved' | 'rejected' | null>(null);
  const reviewLock = React.useRef(false);
  const openingRequest = React.useRef(false);
  const [note, setNote] = React.useState('');
  const picked = selectionActive ? pending.filter(entry => chosen.includes(entry.key)) : [];
  const showToolbar = showDecisions && picked.length > 0;
  const all = !!pending.length && picked.length === pending.length;
  const checkAll = React.useRef<HTMLInputElement>(null);
  React.useEffect(() => { if (!selectionActive) setChosen([]); }, [selectionActive]);
  React.useEffect(() => { if (checkAll.current) checkAll.current.indeterminate = !all && !!picked.length; }, [all, picked.length]);
  const start = (entries: Entry[], decision: 'approved' | 'rejected') => {
    if (decision === 'approved') void submit(entries, decision, '');
    else { setNote(''); setRejectEntries(entries); }
  };
  const periods = group.label ? [] : overtimePeriods(entries.map(entry => entry.row));
  const reasons = [...new Set(group.records.map(record => record.reason?.trim()).filter((value): value is string => Boolean(value)))];
  const submit = async (entries: Entry[], decision: 'approved' | 'rejected', explanation: string) => {
    if (!canApprove || !entries.length || busy || reviewLock.current) return;
    reviewLock.current = true;
    setSubmitting(decision);
    const byRecord = new Map<string, OvertimeReviewItem>();
    for (const { record, row } of entries) {
      const item = byRecord.get(record.id) || { record, ids: [] };
      item.ids.push(row.id); byRecord.set(record.id, item);
    }
    try { await onReview([...byRecord.values()], decision, explanation.trim()); }
    catch { /* Workspace displays the exact saved / remaining count. */ }
    finally { reviewLock.current = false; setSubmitting(null); setRejectEntries(null); setChosen([]); }
  };
  const toggleEntry = (key: string, checked?: boolean) => {
    if (busy) return;
    const isChecked = selectionActive && chosen.includes(key);
    const next = checked ?? !isChecked;
    if (next) onActivateSelection?.();
    setChosen(old => next ? [...new Set([...(selectionActive ? old : []), key])] : old.filter(id => id !== key));
  };
  return <section className="min-w-0 rounded-xl border bg-card" aria-label={group.label || 'Günlük mesai listesi'}>
    <header className="flex flex-wrap items-center justify-between gap-1 border-b px-2.5 py-2 sm:px-4 lg:px-5 lg:py-3">
      <div className="min-w-0">
        <h2 className="break-words text-sm font-semibold lg:text-base">{group.label || <><time dateTime={group.date} title={overtimeDateLabel(group.date)}>{overtimeDateLabel(group.date)}</time> · {group.creator || 'Mesai talepleri'}</>}</h2>
        {group.requestList && <p className="break-words text-xs text-muted-foreground">{group.creator ? `${group.creator} · ` : ''}{entries.length} personel</p>}
      </div>
      {(canExport || onManage || onDuplicate) && <div className="flex items-center gap-1">
        {onDuplicate && group.requestList && group.records[0] && (
          <Button
            size="sm"
            variant="outline"
            className="h-8 gap-1.5 border-primary/30 bg-primary/5 px-2.5 text-xs font-medium text-primary hover:bg-primary/10 lg:h-9 lg:px-3"
            disabled={busy}
            title="Bu mesai talebini kopyalayıp yeni talep olarak düzenle"
            onClick={() => onDuplicate(group.records[0])}
          >
            <Copy className="size-3.5" />
            <span>Kopyala</span>
          </Button>
        )}
        {canExport && <>
          <Button size="icon" variant="ghost" className="size-9" title="PDF İndir" aria-label={group.label ? 'PDF İndir' : 'Günlük PDF'} disabled={busy || !complete || !!summarizeOvertimeMinutes(entries.map(entry => entry.row)).invalidCount} onClick={() => onReport('pdf')}><Download className="size-4" /></Button>
          <Button size="icon" variant="ghost" className="size-9" title="Yazdır" aria-label="Yazdır" disabled={busy || !complete || !!summarizeOvertimeMinutes(entries.map(entry => entry.row)).invalidCount} onClick={() => onReport('print')}><Printer className="size-4" /></Button>
        </>}
        {onManage && group.requestList && group.records[0] && <Button size="sm" variant="ghost" className="h-9 px-2 text-xs lg:px-3 lg:text-sm" disabled={busy}
          onClick={() => onManage(group.records[0])}>İşlemler</Button>}
        {onManage && !group.requestList && <DropdownMenu modal={false}>
          <DropdownMenuTrigger asChild><Button size="sm" variant="ghost" className="h-9 gap-1 px-2 text-xs lg:px-3 lg:text-sm" disabled={busy}>İşlemler <ChevronDown className="size-3.5" /></Button></DropdownMenuTrigger>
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
    {(!group.label || !!reasons.length || !!mailStatus?.length || !!submitting || (!complete && canExport)) && <div className="space-y-1 border-b px-2.5 py-2 text-xs sm:px-4 lg:px-5 lg:py-3 lg:text-sm">
      {!group.label && <p className="tabular-nums font-medium">{periods.length <= 3 ? periods.join(' / ') : 'Çalışma saatleri personel adının altında'}</p>}
      {!!reasons.length && <p className="whitespace-pre-wrap break-words text-muted-foreground"><strong className="font-medium text-foreground">Mesai Gereği:</strong> {reasons.join(' · ')}</p>}
      {!!mailStatus?.length && <p className="text-muted-foreground" role="status">{mailStatus.join(' · ')}</p>}
      {submitting && !showToolbar && !rejectEntries && <p className="flex items-center gap-1.5 text-primary" role="status"><Loader2 className="size-3.5 animate-spin" />Kaydediliyor…</p>}
      {!complete && canExport && <p className="text-muted-foreground">Tüm listeyi PDF almak için kalan kayıtları yükleyin.</p>}
    </div>}
    {showToolbar && <div className={cn("fixed inset-x-0 bottom-0 z-40 flex items-center gap-2 border-t bg-background px-3 py-2 pb-[calc(.5rem+env(safe-area-inset-bottom))] shadow-sm lg:static lg:z-auto lg:flex-wrap lg:border-b lg:border-t-0 lg:pb-2 lg:shadow-none", rejectEntries && "invisible")}>
      <span className="mr-auto flex items-center gap-1.5 text-xs" role="status">
        {submitting ? <><Loader2 className="size-3.5 animate-spin" />Kaydediliyor…</> : `${picked.length} seçili`}
      </span>
      <Button size="sm" disabled={busy || !!submitting} onClick={() => start(picked, 'approved')}>Onayla</Button>
      <Button size="sm" variant="outline" className="text-destructive" disabled={busy || !!submitting} onClick={() => start(picked, 'rejected')}>Reddet</Button>
    </div>}
    {entries.length ? <table className="w-full table-fixed text-left text-xs lg:text-sm">
      <thead className="border-b bg-muted/40">
        <tr>
          {showDecisions && <th scope="col" className="w-10 pl-3 lg:w-11 lg:pl-5">
            <input ref={checkAll} type="checkbox" className="size-5 align-middle lg:size-4" checked={all} disabled={!pending.length || busy} aria-label={group.requestList ? `${group.label} · bekleyenlerin tümünü seç` : "Bekleyenlerin tümünü seç"} title="Bekleyenlerin tümünü seç" onChange={event => {
              if (event.target.checked) onActivateSelection?.();
              setChosen(event.target.checked ? pending.map(e => e.key) : []);
            }} />
          </th>}
          {showDecisions && <th scope="col" className="w-[74px] lg:w-24"><span className="sr-only">Karar işlemleri</span></th>}
          {showUndo && <th scope="col" className="w-10 lg:w-14"><span className="sr-only">Kararı geri al</span></th>}
          <th scope="col" className="px-1 py-2 lg:px-4 lg:py-3">Ad Soyad</th>
          <th scope="col" className="w-[74px] px-1 text-right lg:w-32 lg:pr-5">Durum</th>
        </tr>
      </thead>
      <tbody className="divide-y">
        {entries.map(entry => {
          const { key, record, row } = entry;
          const actionable = row.decision === 'pending';
          const isChecked = selectionActive && chosen.includes(key);
          let durationLabel = '';
          try { durationLabel = overtimeDuration(overtimeMinutes(row)); } catch { /* invalid hours */ }
          return <tr key={key} className={cn(row.decision === 'approved' ? 'bg-emerald-500/5' : row.decision === 'rejected' ? 'bg-red-500/5' : isChecked ? 'bg-primary/5' : '')}>
            {showDecisions && <td className={cn("pl-3 lg:pl-5", actionable && "cursor-pointer")} onClick={() => { if (actionable) toggleEntry(key); }}>{actionable && <input type="checkbox" className="size-5 align-middle lg:size-4" checked={isChecked} disabled={busy} aria-label={`${row.name} seç`} onClick={event => event.stopPropagation()} onChange={event => toggleEntry(key, event.target.checked)} />}</td>}
            {showDecisions && <td>{actionable && <div className="flex">
              <Button size="icon" variant="ghost" className="size-9 text-emerald-700 dark:text-emerald-400" title="Onayla" aria-label={`${row.name} onayla`} disabled={busy} onClick={() => start([entry], 'approved')}><Check className="size-4" /></Button>
              <Button size="icon" variant="ghost" className="size-9 text-destructive" title="Reddet" aria-label={`${row.name} reddet`} disabled={busy} onClick={() => start([entry], 'rejected')}><X className="size-4" /></Button>
            </div>}</td>}
            {showUndo && <td className="px-0.5 lg:pl-3">{!actionable && <Button size="icon" variant="ghost" className="size-9"
              disabled={busy || row.actualMinutes != null} title={row.actualMinutes != null ? 'Gerçekleşen süre girilmiş' : 'Kararı geri al'}
              aria-label={`${row.name} kararını geri al`} onClick={() => onUndo?.(record, row)}>
              {undoing === key ? <Loader2 className="size-4 animate-spin" /> : <Undo2 className="size-4" />}
            </Button>}</td>}
            <td className={cn("break-words px-1 py-2 font-medium lg:px-4 lg:py-2.5", showDecisions && actionable && "cursor-pointer select-none")} onClick={() => { if (showDecisions && actionable) toggleEntry(key); }}>{row.name}{row.department?.trim() && <span className="ml-1 text-[10px] font-normal text-muted-foreground lg:text-xs">({row.department.trim()})</span>}{(group.decision || periods.length > 1) && <span className="block text-[10px] font-normal tabular-nums text-muted-foreground lg:text-xs">{overtimeDateLabel(row.date || '', !group.decision)} · {overtimeHoursLabel(row)}{durationLabel && <> · <strong className="font-semibold text-foreground">{durationLabel}</strong></>}</span>}{row.note?.trim() && <span className="block text-[10px] font-normal italic text-muted-foreground lg:text-xs">{row.note.trim()}</span>}</td>
            <td className="px-1 text-right font-medium lg:pr-5">{overtimeDecisionLabel(row)}</td>
          </tr>;
        })}
      </tbody>
    </table> : <p className="p-4 text-sm text-muted-foreground">Bu listede mesai yok.</p>}
    {showToolbar && <div aria-hidden="true" className="h-[calc(3.5rem+env(safe-area-inset-bottom))] lg:hidden" />}
    <Dialog open={!!rejectEntries} onOpenChange={open => { if (!open && !busy) setRejectEntries(null); }}>
      <DialogContent className="max-h-[94dvh] w-[calc(100%_-_1rem)] max-w-xl gap-2 overflow-y-auto rounded-lg p-3 pt-5 sm:p-5" onOpenAutoFocus={event => event.preventDefault()}>
        <DialogTitle>Mesaiyi Reddet</DialogTitle>
        <DialogDescription>{rejectEntries?.length} kayıt · {overtimePeriods(rejectEntries?.map(entry => entry.row) || []).slice(0, 3).join(' / ')}</DialogDescription>
        <Textarea aria-label="Red gerekçesi (isteğe bağlı)" placeholder="Red gerekçesi (isteğe bağlı)" maxLength={1000} rows={2} value={note} onChange={event => setNote(event.target.value)} />
        <div className="sticky bottom-0 flex justify-end gap-2 border-t bg-background py-2">
          <Button size="sm" variant="outline" disabled={busy} onClick={() => setRejectEntries(null)}>Vazgeç</Button>
          <Button size="sm" variant="destructive" disabled={busy || !!submitting || !rejectEntries?.length} onClick={() => void submit(rejectEntries || [], 'rejected', note)}>{submitting === 'rejected' ? 'Kaydediliyor…' : 'Reddi Kaydet'}</Button>
        </div>
      </DialogContent>
    </Dialog>
  </section>;
}
