"use client";
import { useState } from 'react';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import {
  AlertTriangle, Box, Calendar, CheckCircle2, CircleDot, FileText,
  LogIn, LogOut, Pencil, Plus, Trash2, User, Wrench, X,
} from 'lucide-react';
import { ARMORY_STATUSES, type ArmoryHistoryType, type CatalogRow } from '@/lib/armory-catalog';

export function statusBadgeStyle(status?: string) {
  const s = (status || 'Faal').trim();
  if (s === 'Faal') return { label: s, cls: 'border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-400', dot: 'bg-emerald-500' };
  if (s === 'Bakımda') return { label: s, cls: 'border-amber-500/30 bg-amber-500/10 text-amber-700 dark:text-amber-400', dot: 'bg-amber-500' };
  if (s === 'Arızalı') return { label: s, cls: 'border-rose-500/30 bg-rose-500/10 text-rose-700 dark:text-rose-400', dot: 'bg-rose-500' };
  if (s === 'Zimmetli') return { label: s, cls: 'border-sky-500/30 bg-sky-500/10 text-sky-700 dark:text-sky-400', dot: 'bg-sky-500' };
  if (s === 'Kullanım Dışı') return { label: s, cls: 'border-zinc-500/30 bg-zinc-500/10 text-zinc-700 dark:text-zinc-400', dot: 'bg-zinc-500' };
  return { label: s, cls: 'border-primary/25 bg-primary/10 text-primary', dot: 'bg-primary' };
}

type Props = {
  row: CatalogRow | null;
  defaultActor: string;
  busy: boolean;
  error: string;
  onClose: () => void;
  onEdit: (row: CatalogRow) => void;
  onPreviewImage: (src: string, title: string) => void;
  onAddHistory: (payload: {
    row: CatalogRow;
    entry: { type: ArmoryHistoryType; date: string; title: string; description: string; performedBy: string; resolved?: boolean };
    newStatus?: string;
  }) => Promise<boolean>;
  onToggleResolved: (row: CatalogRow, entryId: string) => Promise<void>;
  onDeleteHistory: (row: CatalogRow, entryId: string) => Promise<void>;
};

export function ArmoryDetailDialog({
  row, defaultActor, busy, error, onClose, onEdit, onPreviewImage,
  onAddHistory, onToggleResolved, onDeleteHistory,
}: Props) {
  const [tab, setTab] = useState<'all' | 'movements' | 'maintenance' | 'fault' | 'note'>('all');
  const [adding, setAdding] = useState(false);
  const [entryType, setEntryType] = useState<'maintenance' | 'fault' | 'note'>('maintenance');
  const [date, setDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [performedBy, setPerformedBy] = useState(defaultActor);
  const [newStatus, setNewStatus] = useState('');

  if (!row) return null;

  const history = row.history ?? [];
  const movementCount = history.filter(h => h.type === 'checkout' || h.type === 'checkin').length;
  const maintCount = history.filter(h => h.type === 'maintenance').length;
  const faultCount = history.filter(h => h.type === 'fault').length;
  const openFaultCount = history.filter(h => h.type === 'fault' && !h.resolved).length;
  const noteCount = history.filter(h => h.type === 'note').length;
  const filtered = tab === 'all'
    ? history
    : tab === 'movements'
      ? history.filter(h => h.type === 'checkout' || h.type === 'checkin')
      : history.filter(h => h.type === tab);
  const badge = statusBadgeStyle(row.status);
  const displayName = [row.brand, row.model].filter(Boolean).join(' ') || `Envanter #${row.number}`;

  function openAddForm(type: 'maintenance' | 'fault' | 'note') {
    setEntryType(type);
    setDate(new Date().toISOString().slice(0, 10));
    setTitle('');
    setDescription('');
    setPerformedBy(defaultActor);
    setNewStatus(type === 'fault' ? 'Arızalı' : '');
    setAdding(true);
  }

  async function submitEntry(e: React.FormEvent) {
    e.preventDefault();
    if (!row || !title.trim() || busy) return;
    const ok = await onAddHistory({
      row,
      entry: { type: entryType, date, title: title.trim(), description: description.trim(), performedBy: performedBy.trim(), resolved: false },
      newStatus: newStatus || undefined,
    });
    if (ok) {
      setAdding(false);
      setTitle('');
      setDescription('');
      setNewStatus('');
    }
  }

  const specs = [
    ['Türü', row.type],
    ['Kalibre', row.caliber],
    ['Namlu', row.barrelLength],
    ['Seri No', row.serial],
    ['Silah Kutusu', row.case],
    ['Askı Kayışı', row.sling],
    ['Bakım Kiti', row.maintenanceKit],
  ].filter(([, v]) => Boolean(v)) as [string, string][];

  return (
    <Dialog open={!!row} onOpenChange={open => { if (!open && !busy) { setAdding(false); onClose(); } }}>
      <DialogContent className="max-h-[92dvh] w-[calc(100%-1.5rem)] max-w-3xl overflow-y-auto rounded-2xl p-0">
        <div className="border-b bg-muted/20 p-5">
          <DialogHeader className="text-left">
            <div className="flex flex-col gap-4 sm:flex-row sm:items-start">
              {row.image ? (
                <button
                  type="button"
                  onClick={() => onPreviewImage(row.image!, displayName)}
                  className="shrink-0 overflow-hidden rounded-xl border bg-white p-1.5 shadow-sm transition hover:opacity-90"
                  title="Büyütmek için tıklayın"
                >
                  <img src={row.image} alt={displayName} className="h-24 w-36 object-contain" />
                </button>
              ) : (
                <div className="flex h-24 w-36 shrink-0 items-center justify-center rounded-xl border border-dashed bg-muted/40 text-muted-foreground/50">
                  <Box aria-hidden className="size-8" />
                </div>
              )}
              <div className="min-w-0 flex-1 space-y-2">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="rounded-md bg-muted px-2 py-0.5 font-mono text-xs font-semibold tabular-nums text-muted-foreground">#{row.number}</span>
                  <span className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-medium ${badge.cls}`}>
                    <span className={`size-1.5 rounded-full ${badge.dot}`} />
                    {badge.label}
                  </span>
                  {row.archived && <span className="rounded-full border bg-muted px-2 py-0.5 text-xs text-muted-foreground">Arşivde</span>}
                  {openFaultCount > 0 && (
                    <span className="inline-flex items-center gap-1 rounded-full bg-rose-500/15 px-2 py-0.5 text-xs font-medium text-rose-700 dark:text-rose-400">
                      <AlertTriangle className="size-3" /> {openFaultCount} açık arıza
                    </span>
                  )}
                </div>
                <DialogTitle className="text-xl font-semibold leading-tight">{displayName}</DialogTitle>
                <DialogDescription className="sr-only">Silah künyesi, açıklama, bakım ve arıza geçmişi</DialogDescription>
                {specs.length > 0 && (
                  <div className="flex flex-wrap gap-1.5 pt-0.5">
                    {specs.map(([label, val]) => (
                      <span key={label} className="inline-flex items-center gap-1 rounded-md border bg-background px-2 py-0.5 text-xs">
                        <span className="text-muted-foreground">{label}:</span>
                        <span className={label === 'Seri No' ? 'font-mono font-medium' : 'font-medium'}>{val}</span>
                      </span>
                    ))}
                  </div>
                )}
              </div>
              {!row.archived && (
                <Button size="sm" variant="outline" className="shrink-0 gap-1.5 rounded-lg" onClick={() => onEdit(row)}>
                  <Pencil className="size-3.5" /> Düzenle
                </Button>
              )}
            </div>
          </DialogHeader>

          <div className="mt-4 rounded-xl border bg-background/80 p-3">
            <p className="mb-1 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">Silah Açıklaması / Notlar</p>
            {row.notes ? (
              <p className="whitespace-pre-wrap text-sm leading-relaxed text-foreground">{row.notes}</p>
            ) : (
              <p className="text-xs italic text-muted-foreground">Bu silah için henüz açıklama eklenmemiş.</p>
            )}
          </div>
        </div>

        <div className="space-y-4 p-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="inline-flex flex-wrap items-center gap-1 rounded-xl border bg-muted/40 p-1">
              {([
                ['all', 'Tümü', history.length],
                ['movements', 'Giriş/Çıkış', movementCount],
                ['maintenance', 'Bakım', maintCount],
                ['fault', 'Arıza', faultCount],
                ['note', 'Not', noteCount],
              ] as const).map(([key, label, count]) => (
                <button
                  key={key}
                  type="button"
                  onClick={() => setTab(key)}
                  className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-xs font-medium transition ${tab === key ? 'bg-background text-foreground shadow-sm' : 'text-muted-foreground hover:text-foreground'}`}
                >
                  {label}
                  <span className="rounded-full bg-muted px-1.5 py-0.5 text-[10px] leading-none tabular-nums">{count}</span>
                </button>
              ))}
            </div>
            {!row.archived && (
              <div className="flex items-center gap-1.5">
                <Button size="sm" variant="outline" className="h-8 gap-1.5 rounded-lg text-xs" onClick={() => openAddForm('maintenance')}>
                  <Wrench className="size-3.5 text-sky-600 dark:text-sky-400" /> Bakım Ekle
                </Button>
                <Button size="sm" variant="outline" className="h-8 gap-1.5 rounded-lg text-xs" onClick={() => openAddForm('fault')}>
                  <AlertTriangle className="size-3.5 text-rose-600 dark:text-rose-400" /> Arıza Ekle
                </Button>
              </div>
            )}
          </div>

          {adding && (
            <form onSubmit={submitEntry} className="space-y-3 rounded-xl border bg-muted/20 p-4">
              <div className="flex items-center justify-between gap-2">
                <p className="text-sm font-semibold">Yeni Geçmiş Kaydı</p>
                <button type="button" onClick={() => setAdding(false)} className="rounded-md p-1 text-muted-foreground hover:bg-muted hover:text-foreground" aria-label="Formu kapat">
                  <X className="size-4" />
                </button>
              </div>
              <div className="grid grid-cols-3 gap-2">
                {([
                  ['maintenance', 'Bakım', Wrench, 'border-sky-500/40 bg-sky-500/10 text-sky-700 dark:text-sky-300'],
                  ['fault', 'Arıza', AlertTriangle, 'border-rose-500/40 bg-rose-500/10 text-rose-700 dark:text-rose-300'],
                  ['note', 'Not / İşlem', FileText, 'border-primary/40 bg-primary/10 text-primary'],
                ] as const).map(([key, label, Icon, activeCls]) => (
                  <button
                    key={key}
                    type="button"
                    onClick={() => { setEntryType(key); setNewStatus(key === 'fault' ? 'Arızalı' : ''); }}
                    className={`flex items-center justify-center gap-1.5 rounded-lg border px-2.5 py-2 text-xs font-medium transition ${entryType === key ? activeCls : 'bg-background text-muted-foreground hover:text-foreground'}`}
                  >
                    <Icon className="size-3.5" /> {label}
                  </button>
                ))}
              </div>
              <div className="grid gap-3 sm:grid-cols-2">
                <label className="grid gap-1 text-xs font-medium">
                  Tarih
                  <Input type="date" value={date} onChange={e => setDate(e.target.value)} required className="h-9 bg-background" />
                </label>
                <label className="grid gap-1 text-xs font-medium">
                  İşlemi Yapan / Kaydeden
                  <Input value={performedBy} onChange={e => setPerformedBy(e.target.value)} maxLength={100} placeholder="Personel adı" className="h-9 bg-background" />
                </label>
              </div>
              <label className="grid gap-1 text-xs font-medium">
                Başlık *
                <Input
                  value={title}
                  onChange={e => setTitle(e.target.value)}
                  required
                  maxLength={160}
                  placeholder={entryType === 'fault' ? 'Örn: İğne kırılması, besleme tutukluğu…' : entryType === 'maintenance' ? 'Örn: Periyodik temizlik ve yağlama…' : 'Örn: Yıllık sayım kontrolü…'}
                  className="h-9 bg-background"
                />
              </label>
              <label className="grid gap-1 text-xs font-medium">
                Detay / Açıklama
                <textarea
                  value={description}
                  onChange={e => setDescription(e.target.value)}
                  rows={2}
                  maxLength={1000}
                  placeholder="Yapılan işlem, değişen parça veya arıza detayı…"
                  className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm shadow-sm focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
                />
              </label>
              <div className="flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
                <label className="grid gap-1 text-xs font-medium sm:w-56">
                  Silah durumunu güncelle (opsiyonel)
                  <select
                    value={newStatus}
                    onChange={e => setNewStatus(e.target.value)}
                    className="h-9 rounded-md border border-input bg-background px-2.5 text-sm shadow-sm focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
                  >
                    <option value="">Değiştirme ({row.status || 'Faal'})</option>
                    {ARMORY_STATUSES.map(s => <option key={s} value={s}>{s}</option>)}
                  </select>
                </label>
                <div className="flex items-center justify-end gap-2">
                  <Button type="button" size="sm" variant="ghost" disabled={busy} onClick={() => setAdding(false)}>Vazgeç</Button>
                  <Button type="submit" size="sm" disabled={busy || !title.trim()} className="gap-1.5">
                    <Plus className="size-3.5" /> {busy ? 'Kaydediliyor…' : 'Kaydet'}
                  </Button>
                </div>
              </div>
            </form>
          )}

          {error && <p role="alert" className="rounded-lg border border-destructive/30 bg-destructive/10 px-3 py-2 text-xs text-destructive">{error}</p>}

          {filtered.length === 0 ? (
            <div className="flex flex-col items-center justify-center gap-2 rounded-xl border border-dashed py-10 text-center">
              <Wrench aria-hidden className="size-7 text-muted-foreground/40" />
              <p className="text-sm font-medium text-muted-foreground">
                {tab === 'all' ? 'Henüz bakım veya arıza kaydı yok.' : tab === 'maintenance' ? 'Bakım geçmişi boş.' : tab === 'fault' ? 'Arıza kaydı bulunmuyor.' : 'Not kaydı bulunmuyor.'}
              </p>
              {!row.archived && !adding && (
                <Button size="sm" variant="outline" className="mt-1 h-8 text-xs" onClick={() => openAddForm(tab === 'fault' ? 'fault' : 'maintenance')}>
                  İlk kaydı ekle
                </Button>
              )}
            </div>
          ) : (
            <ol className="space-y-2.5">
              {filtered.map(item => {
                const isFault = item.type === 'fault';
                const isMaint = item.type === 'maintenance';
                const isOut = item.type === 'checkout';
                const isIn = item.type === 'checkin';
                const iconBoxCls = isFault
                  ? 'bg-rose-500/10 text-rose-600 dark:text-rose-400'
                  : isMaint
                    ? 'bg-sky-500/10 text-sky-600 dark:text-sky-400'
                    : isOut
                      ? 'bg-amber-500/10 text-amber-600 dark:text-amber-400'
                      : isIn
                        ? 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400'
                        : 'bg-muted text-muted-foreground';
                const tagCls = isFault
                  ? 'bg-rose-500/10 text-rose-700 dark:text-rose-400'
                  : isMaint
                    ? 'bg-sky-500/10 text-sky-700 dark:text-sky-400'
                    : isOut
                      ? 'bg-amber-500/10 text-amber-700 dark:text-amber-400'
                      : isIn
                        ? 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-400'
                        : 'bg-muted text-muted-foreground';
                const tagText = isFault ? 'Arıza' : isMaint ? 'Bakım' : isOut ? 'Çıkış' : isIn ? 'Giriş' : 'Not';
                return (
                  <li key={item.id} className="rounded-xl border bg-card p-3.5 shadow-sm">
                    <div className="flex items-start gap-3">
                      <div className={`mt-0.5 flex size-8 shrink-0 items-center justify-center rounded-lg ${iconBoxCls}`}>
                        {isFault ? <AlertTriangle className="size-4" /> : isMaint ? <Wrench className="size-4" /> : isOut ? <LogOut className="size-4" /> : isIn ? <LogIn className="size-4" /> : <FileText className="size-4" />}
                      </div>
                      <div className="min-w-0 flex-1 space-y-1">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="text-sm font-semibold text-foreground">{item.title}</span>
                            <span className={`rounded-md px-1.5 py-0.5 text-[11px] font-medium ${tagCls}`}>
                              {tagText}
                            </span>
                            {isFault && (
                              <span className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-medium ${item.resolved ? 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-400' : 'bg-rose-500/15 text-rose-700 dark:text-rose-400'}`}>
                                {item.resolved ? <CheckCircle2 className="size-3" /> : <CircleDot className="size-3" />}
                                {item.resolved ? 'Çözüldü' : 'Açık Arıza'}
                              </span>
                            )}
                          </div>
                          <div className="flex items-center gap-1">
                            {isFault && !row.archived && (
                              <Button
                                size="sm"
                                variant="ghost"
                                disabled={busy}
                                className="h-7 rounded-md px-2 text-xs"
                                onClick={() => void onToggleResolved(row, item.id)}
                              >
                                {item.resolved ? 'Tekrar aç' : 'Çözüldü işaretle'}
                              </Button>
                            )}
                            {!row.archived && (
                              <Button
                                size="icon"
                                variant="ghost"
                                disabled={busy}
                                className="size-7 rounded-md text-muted-foreground hover:bg-destructive/10 hover:text-destructive"
                                title="Kaydı sil"
                                aria-label="Geçmiş kaydını sil"
                                onClick={() => void onDeleteHistory(row, item.id)}
                              >
                                <Trash2 className="size-3.5" />
                              </Button>
                            )}
                          </div>
                        </div>
                        {item.description && <p className="whitespace-pre-wrap text-xs leading-relaxed text-muted-foreground">{item.description}</p>}
                        <div className="flex flex-wrap items-center gap-3 pt-0.5 text-[11px] text-muted-foreground">
                          <span className="inline-flex items-center gap-1 tabular-nums"><Calendar className="size-3" /> {item.date}</span>
                          {item.performedBy && <span className="inline-flex items-center gap-1"><User className="size-3" /> {item.performedBy}</span>}
                        </div>
                      </div>
                    </div>
                  </li>
                );
              })}
            </ol>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}
