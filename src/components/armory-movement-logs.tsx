"use client";
import { useMemo, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Calendar, Clock, Download, FileSpreadsheet, Search, Trash2, User, Wrench, X } from 'lucide-react';
import type { CatalogRow } from '@/lib/armory-catalog';

type PairedRecord = {
  id: string;
  entryIds: string[];
  sortKey: string;
  filterDate: string;
  isOpen: boolean;
  number: number;
  brand: string;
  model: string;
  caliber: string;
  serial: string;
  reason: string;
  outDate: string;
  outTime: string;
  takenBy: string;
  inDate: string;
  inTime: string;
  returnedBy: string;
  maintenance: 'Yapıldı' | 'Yapılmadı' | '—';
  maintenanceNote: string;
  notes: string;
};

function splitDateTime(iso: string, fallbackDate: string) {
  try {
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return { date: fallbackDate, time: '' };
    const date = new Intl.DateTimeFormat('tr-TR', { day: '2-digit', month: '2-digit', year: 'numeric' }).format(d);
    const time = new Intl.DateTimeFormat('tr-TR', { hour: '2-digit', minute: '2-digit' }).format(d);
    return { date, time };
  } catch {
    return { date: fallbackDate, time: '' };
  }
}

function extractReason(title: string) {
  const parts = title.split('·');
  return parts.length > 1 ? parts.slice(1).join('·').trim() : title;
}

function extractCheckinNote(desc: string) {
  if (!desc) return '';
  return desc
    .split('·')
    .map(s => s.trim())
    .filter(s => s && !s.startsWith('Çıkış amacı:') && s !== 'Bakım yapıldı' && s !== 'Bakım işaretlenmedi')
    .join(' · ');
}

export function buildPairedRecords(rows: CatalogRow[]): PairedRecord[] {
  const result: PairedRecord[] = [];
  for (const r of rows) {
    const allHistory = r.history ?? [];
    const asc = [...allHistory].sort((a, b) => (a.createdAt || a.date).localeCompare(b.createdAt || b.date));

    // Match maintenance entries created at the same timestamp as a checkin
    const maintByTs = new Map<string, { id: string; desc: string }>();
    for (const h of asc) {
      if (h.type === 'maintenance' && h.createdAt) {
        maintByTs.set(h.createdAt, { id: h.id, desc: h.description || '' });
      }
    }

    let pending: PairedRecord | null = null;
    for (const h of asc) {
      if (h.type === 'checkout') {
        if (pending) result.push(pending);
        const dt = splitDateTime(h.createdAt, h.date);
        pending = {
          id: `${r.number}-${h.id}`,
          entryIds: [h.id],
          sortKey: h.createdAt || `${h.date}T00:00:00.000Z`,
          filterDate: h.date,
          isOpen: true,
          number: r.number,
          brand: r.brand || '',
          model: r.model || '',
          caliber: r.caliber || '',
          serial: r.serial || '',
          reason: extractReason(h.title),
          outDate: dt.date,
          outTime: dt.time,
          takenBy: h.performedBy || '—',
          inDate: '',
          inTime: '',
          returnedBy: '',
          maintenance: '—',
          maintenanceNote: '',
          notes: h.description || '',
        };
      } else if (h.type === 'checkin') {
        const dt = splitDateTime(h.createdAt, h.date);
        const desc = h.description || '';
        const maintEntry = h.createdAt ? maintByTs.get(h.createdAt) : undefined;
        const maintDone = desc.includes('Bakım yapıldı') || Boolean(maintEntry);
        const maintNote = maintEntry?.desc || '';
        const inNote = extractCheckinNote(desc);

        if (pending) {
          pending.entryIds.push(h.id);
          if (maintEntry?.id) pending.entryIds.push(maintEntry.id);
          pending.isOpen = false;
          pending.inDate = dt.date;
          pending.inTime = dt.time;
          pending.returnedBy = h.performedBy || '—';
          pending.maintenance = maintDone ? 'Yapıldı' : 'Yapılmadı';
          pending.maintenanceNote = maintNote;
          pending.notes = [pending.notes, inNote].filter(Boolean).join(' | ');
          result.push(pending);
          pending = null;
        } else {
          // Orphan checkin (if checkout entry was deleted)
          result.push({
            id: `${r.number}-${h.id}`,
            entryIds: maintEntry?.id ? [h.id, maintEntry.id] : [h.id],
            sortKey: h.createdAt || `${h.date}T00:00:00.000Z`,
            filterDate: h.date,
            isOpen: false,
            number: r.number,
            brand: r.brand || '',
            model: r.model || '',
            caliber: r.caliber || '',
            serial: r.serial || '',
            reason: extractReason(h.title),
            outDate: '',
            outTime: '',
            takenBy: '—',
            inDate: dt.date,
            inTime: dt.time,
            returnedBy: h.performedBy || '—',
            maintenance: maintDone ? 'Yapıldı' : 'Yapılmadı',
            maintenanceNote: maintNote,
            notes: inNote,
          });
        }
      }
    }
    if (pending) result.push(pending);
  }
  return result.sort((a, b) => b.sortKey.localeCompare(a.sortKey));
}

type Props = {
  rows: CatalogRow[];
  onOpenDetail: (number: number) => void;
  canDelete?: boolean;
  busy?: boolean;
  onDeleteRecord?: (payload: { number: number; entryIds: string[]; clearActiveCheckout: boolean }) => Promise<void>;
};

function localDateKey(daysOffset = 0) {
  const d = new Date();
  d.setDate(d.getDate() + daysOffset);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function ArmoryMovementLogs({ rows, onOpenDetail, canDelete = false, busy = false, onDeleteRecord }: Props) {
  const [stateFilter, setStateFilter] = useState<'all' | 'open' | 'closed' | 'maint'>('all');
  const [reasonFilter, setReasonFilter] = useState<string>('all');
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');
  const [query, setQuery] = useState('');
  const [exporting, setExporting] = useState(false);

  const defaultFromDate = useMemo(() => localDateKey(-6), []);
  const hasCustomDate = Boolean(fromDate || toDate);

  const records = useMemo(() => buildPairedRecords(rows), [rows]);

  const dateScopedRecords = useMemo(() => {
    return records.filter(m => {
      if (!hasCustomDate) {
        return m.filterDate >= defaultFromDate;
      }
      if (fromDate && m.filterDate < fromDate) return false;
      if (toDate && m.filterDate > toDate) return false;
      return true;
    });
  }, [records, hasCustomDate, defaultFromDate, fromDate, toDate]);

  const reasonOptions = useMemo(
    () => Array.from(new Set(dateScopedRecords.map(m => m.reason).filter(Boolean))).sort((a, b) => a.localeCompare(b, 'tr')),
    [dateScopedRecords],
  );

  const openCount = useMemo(() => dateScopedRecords.filter(m => m.isOpen).length, [dateScopedRecords]);
  const closedCount = useMemo(() => dateScopedRecords.filter(m => !m.isOpen).length, [dateScopedRecords]);
  const maintCount = useMemo(() => dateScopedRecords.filter(m => m.maintenance === 'Yapıldı').length, [dateScopedRecords]);

  const filtered = useMemo(() => {
    const q = query.trim().toLocaleLowerCase('tr');
    return dateScopedRecords.filter(m => {
      if (stateFilter === 'open' && !m.isOpen) return false;
      if (stateFilter === 'closed' && m.isOpen) return false;
      if (stateFilter === 'maint' && m.maintenance !== 'Yapıldı') return false;
      if (reasonFilter !== 'all' && m.reason !== reasonFilter) return false;
      if (!q) return true;
      return [m.number, m.brand, m.model, m.caliber, m.serial, m.reason, m.takenBy, m.returnedBy, m.maintenanceNote, m.notes]
        .join(' ')
        .toLocaleLowerCase('tr')
        .includes(q);
    });
  }, [dateScopedRecords, stateFilter, reasonFilter, query]);

  const hasFilters = stateFilter !== 'all' || reasonFilter !== 'all' || Boolean(fromDate) || Boolean(toDate) || Boolean(query);
  const resetFilters = () => {
    setStateFilter('all');
    setReasonFilter('all');
    setFromDate('');
    setToDate('');
    setQuery('');
  };

  async function exportExcel() {
    if (!filtered.length || exporting) return;
    setExporting(true);
    try {
      const XLSX = await import('xlsx');
      const data = filtered.map(m => ({
        'Silah No': `#${m.number}`,
        'Marka': m.brand,
        'Model': m.model,
        'Kalibre': m.caliber,
        'Seri No': m.serial,
        'Amaç': m.reason,
        'Çıkış Tarihi': m.outDate,
        'Çıkış Saati': m.outTime,
        'Teslim Alan': m.takenBy,
        'Giriş Tarihi': m.inDate || (m.isOpen ? 'Dışarıda' : ''),
        'Giriş Saati': m.inTime,
        'Teslim Eden': m.returnedBy || '',
        'Bakım': m.maintenance,
        'Bakım Notu': m.maintenanceNote,
        'Notlar': m.notes,
      }));
      const ws = XLSX.utils.json_to_sheet(data);
      ws['!cols'] = [
        { wch: 10 }, { wch: 16 }, { wch: 18 }, { wch: 12 }, { wch: 18 },
        { wch: 24 }, { wch: 12 }, { wch: 10 }, { wch: 20 },
        { wch: 12 }, { wch: 10 }, { wch: 20 },
        { wch: 12 }, { wch: 28 }, { wch: 32 },
      ];
      const wb = XLSX.utils.book_new();
      XLSX.utils.book_append_sheet(wb, ws, 'Silah Kayıtları');
      const today = new Date().toISOString().slice(0, 10);
      XLSX.writeFile(wb, `silah-kayitlari-${today}.xlsx`);
    } finally {
      setExporting(false);
    }
  }

  return (
    <section className="overflow-hidden rounded-2xl border bg-card shadow-sm">
      <div className="flex flex-col gap-3 border-b bg-muted/20 px-4 py-3.5 sm:px-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="text-base font-semibold tracking-tight">Silah Kayıtları</h2>
            <span className="inline-flex items-center rounded-full bg-primary/10 px-2 py-0.5 text-xs font-medium tabular-nums text-primary">
              {filtered.length} kayıt
            </span>
            {!hasCustomDate && (
              <span className="inline-flex items-center rounded-full border bg-background px-2 py-0.5 text-[11px] font-medium text-muted-foreground">
                Son 7 gün
              </span>
            )}
          </div>
          <Button
            size="sm"
            variant="outline"
            disabled={!filtered.length || exporting}
            onClick={() => void exportExcel()}
            className="h-8 gap-1.5 rounded-lg border-emerald-500/40 bg-emerald-500/10 px-3 text-xs font-medium text-emerald-700 hover:bg-emerald-500/20 dark:text-emerald-400"
          >
            <Download className="size-3.5" />
            {exporting ? 'Hazırlanıyor…' : 'Excel İndir (.xlsx)'}
          </Button>
        </div>

        <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center sm:justify-between">
          <div className="inline-flex w-fit flex-wrap items-center gap-1 rounded-xl border bg-muted/50 p-1">
            {([
              ['all', 'Tümü', dateScopedRecords.length],
              ['open', 'Çıkışta', openCount],
              ['closed', 'Tamamlanan', closedCount],
              ['maint', 'Bakımlı', maintCount],
            ] as const).map(([key, label, count]) => (
              <Button
                key={key}
                size="sm"
                variant="ghost"
                onClick={() => setStateFilter(key)}
                className={`h-8 gap-1.5 rounded-lg px-2.5 text-xs font-medium transition-all ${stateFilter === key ? 'bg-background text-foreground shadow-sm' : 'text-muted-foreground hover:text-foreground'}`}
              >
                {label}
                <span className={`rounded-full px-1.5 py-0.5 text-[11px] leading-none tabular-nums ${stateFilter === key ? 'bg-primary/10 text-primary' : 'bg-muted text-muted-foreground'}`}>
                  {count}
                </span>
              </Button>
            ))}
          </div>

          <div className="relative w-full sm:w-72">
            <Search aria-hidden className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              type="search"
              aria-label="Silah kayıtlarında ara"
              placeholder="Silah, seri no, personel, amaç…"
              value={query}
              onChange={e => setQuery(e.target.value)}
              className="h-10 rounded-xl bg-background pl-9 pr-8 text-sm sm:h-9"
            />
            {query && (
              <button
                type="button"
                aria-label="Aramayı temizle"
                onClick={() => setQuery('')}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded-md p-0.5 text-muted-foreground hover:bg-muted hover:text-foreground"
              >
                <X className="size-3.5" />
              </button>
            )}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            aria-label="Amaca göre filtrele"
            value={reasonFilter}
            onChange={e => setReasonFilter(e.target.value)}
            className={`h-8 rounded-lg border px-2.5 text-xs font-medium shadow-sm transition focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring ${reasonFilter !== 'all' ? 'border-primary/40 bg-primary/10 text-primary' : 'bg-background text-foreground'}`}
          >
            <option value="all">Tüm amaçlar</option>
            {reasonOptions.map(r => <option key={r} value={r}>{r}</option>)}
          </select>
          <label className="inline-flex items-center gap-1.5 text-xs text-muted-foreground">
            <span>Başlangıç:</span>
            <input
              type="date"
              value={fromDate}
              onChange={e => setFromDate(e.target.value)}
              className="h-8 rounded-lg border bg-background px-2 text-xs text-foreground shadow-sm focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
            />
          </label>
          <label className="inline-flex items-center gap-1.5 text-xs text-muted-foreground">
            <span>Bitiş:</span>
            <input
              type="date"
              value={toDate}
              onChange={e => setToDate(e.target.value)}
              className="h-8 rounded-lg border bg-background px-2 text-xs text-foreground shadow-sm focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
            />
          </label>
          {hasFilters && (
            <Button size="sm" variant="ghost" className="h-8 gap-1 rounded-lg px-2 text-xs text-muted-foreground hover:text-foreground" onClick={resetFilters}>
              <X className="size-3.5" /> Filtreleri temizle
            </Button>
          )}
        </div>
      </div>

      {/* Mobil kart görünümü */}
      <ul className="space-y-2.5 bg-muted/20 p-3 md:hidden">
        {filtered.map(m => (
          <li key={m.id} className="rounded-xl border bg-card p-3 shadow-sm">
            <div className="flex items-start justify-between gap-2">
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="rounded-md bg-muted px-1.5 py-0.5 font-mono text-[11px] font-medium tabular-nums text-muted-foreground">#{m.number}</span>
                {m.maintenance === 'Yapıldı' && (
                  <span className="inline-flex items-center gap-1 rounded-full bg-sky-500/10 px-2 py-0.5 text-[11px] font-medium text-sky-700 dark:text-sky-400">
                    <Wrench className="size-3" /> Bakım yapıldı
                  </span>
                )}
              </div>
              <div className="flex shrink-0 items-center gap-1.5">
                <span className="text-xs font-medium text-foreground">{m.reason}</span>
                {canDelete && onDeleteRecord && (
                  <Button
                    type="button"
                    size="icon"
                    variant="ghost"
                    disabled={busy}
                    className="size-7 rounded-lg text-muted-foreground hover:bg-rose-500/10 hover:text-rose-600"
                    title="Kaydı sil"
                    aria-label={`#${m.number} silah kaydını sil`}
                    onClick={() => {
                      const msg = m.isOpen
                        ? `#${m.number} numaralı silahın açık çıkış kaydını silmek istiyor musunuz? Silah tekrar "Silahlıkta" durumuna dönecektir.`
                        : `#${m.number} numaralı silahın bu giriş/çıkış kaydını silmek istiyor musunuz?`;
                      if (window.confirm(msg)) {
                        void onDeleteRecord({ number: m.number, entryIds: m.entryIds, clearActiveCheckout: m.isOpen });
                      }
                    }}
                  >
                    <Trash2 className="size-3.5" />
                  </Button>
                )}
              </div>
            </div>

            <button
              type="button"
              onClick={() => onOpenDetail(m.number)}
              className="mt-1.5 block text-left text-sm font-semibold text-foreground hover:text-primary"
            >
              {[m.brand, m.model].filter(Boolean).join(' ') || `Silah #${m.number}`}
              {m.serial && <span className="ml-2 font-mono text-[11px] font-normal text-muted-foreground">SN: {m.serial}</span>}
            </button>

            <div className="mt-2 grid grid-cols-2 gap-2 rounded-lg bg-muted/30 p-2 text-[11px]">
              <div>
                <p className="font-medium text-amber-700 dark:text-amber-400">Çıkış</p>
                <p className="mt-0.5 inline-flex items-center gap-1 tabular-nums text-foreground">
                  <Calendar className="size-3 text-muted-foreground" /> {m.outDate ? `${m.outDate} ${m.outTime}` : '—'}
                </p>
                <p className="inline-flex items-center gap-1 text-muted-foreground"><User className="size-3" /> {m.takenBy}</p>
              </div>
              <div>
                <p className="font-medium text-emerald-700 dark:text-emerald-400">Giriş</p>
                {m.isOpen ? (
                  <p className="mt-0.5 inline-flex items-center gap-1 text-amber-600 dark:text-amber-400"><Clock className="size-3" /> Dışarıda</p>
                ) : (
                  <>
                    <p className="mt-0.5 inline-flex items-center gap-1 tabular-nums text-foreground">
                      <Calendar className="size-3 text-muted-foreground" /> {m.inDate} {m.inTime}
                    </p>
                    <p className="inline-flex items-center gap-1 text-muted-foreground"><User className="size-3" /> {m.returnedBy}</p>
                  </>
                )}
              </div>
            </div>
            {(m.maintenanceNote || m.notes) && (
              <p className="mt-1.5 whitespace-pre-wrap break-words text-xs leading-relaxed text-muted-foreground">{[m.maintenanceNote && `Bakım: ${m.maintenanceNote}`, m.notes].filter(Boolean).join(' · ')}</p>
            )}
          </li>
        ))}
        {!filtered.length && (
          <li className="flex flex-col items-center justify-center gap-2 rounded-xl border border-dashed bg-card/60 px-4 py-10 text-center">
            <FileSpreadsheet aria-hidden className="size-8 text-muted-foreground/45" />
            <p className="text-sm font-medium text-muted-foreground">
              {records.length === 0 ? 'Henüz silah giriş/çıkış kaydı oluşmamış.' : 'Filtrelerle eşleşen kayıt yok.'}
            </p>
            {hasFilters && <Button size="sm" variant="outline" className="mt-1 h-8 text-xs" onClick={resetFilters}>Filtreleri temizle</Button>}
          </li>
        )}
      </ul>

      {/* Masaüstü tablo görünümü (Çıkış + Giriş + Bakım tek satırda) */}
      <div role="region" tabIndex={0} aria-label="Silah kayıtları tablosu" className="hidden max-h-[72vh] overflow-auto md:block">
        <table className="w-max min-w-full border-collapse text-left text-sm">
          <thead className="sticky top-0 z-20 border-b bg-muted/80 backdrop-blur-sm">
            <tr>
              <th scope="col" className="whitespace-nowrap px-3.5 py-3 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">Silah</th>
              <th scope="col" className="whitespace-nowrap px-3.5 py-3 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">Seri No</th>
              <th scope="col" className="whitespace-nowrap px-3.5 py-3 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">Amaç</th>
              <th scope="col" className="whitespace-nowrap px-3.5 py-3 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">Çıkış</th>
              <th scope="col" className="whitespace-nowrap px-3.5 py-3 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">Giriş</th>
              <th scope="col" className="whitespace-nowrap px-3.5 py-3 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">Bakım</th>
              <th scope="col" className="whitespace-nowrap px-3.5 py-3 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">Notlar</th>
              {canDelete && onDeleteRecord && (
                <th scope="col" className="whitespace-nowrap px-3 py-3 text-right text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">İşlem</th>
              )}
            </tr>
          </thead>
          <tbody className="divide-y divide-border/70">
            {filtered.map(m => (
              <tr key={m.id} className="transition-colors even:bg-muted/20 hover:bg-muted/45">
                <td className="whitespace-nowrap px-3.5 py-2.5 align-middle">
                  <button
                    type="button"
                    onClick={() => onOpenDetail(m.number)}
                    className="inline-flex items-center gap-2 text-left hover:text-primary"
                  >
                    <span className="rounded bg-muted px-1.5 py-0.5 font-mono text-xs font-semibold tabular-nums text-muted-foreground">#{m.number}</span>
                    <span className="font-semibold text-foreground hover:underline">{[m.brand, m.model].filter(Boolean).join(' ') || `Silah #${m.number}`}</span>
                    {m.caliber && <span className="text-xs text-muted-foreground">({m.caliber})</span>}
                  </button>
                </td>
                <td className="whitespace-nowrap px-3.5 py-2.5 align-middle">
                  {m.serial ? <span className="inline-flex rounded-md border bg-muted/40 px-2 py-0.5 font-mono text-xs">{m.serial}</span> : <span className="text-xs text-muted-foreground/60">—</span>}
                </td>
                <td className="whitespace-nowrap px-3.5 py-2.5 align-middle font-medium text-foreground">{m.reason}</td>
                <td className="whitespace-nowrap px-3.5 py-2.5 align-middle">
                  <div className="space-y-0.5">
                    <p className="font-mono text-xs tabular-nums text-foreground">{m.outDate ? `${m.outDate} ${m.outTime}` : '—'}</p>
                    <p className="text-[11px] text-muted-foreground">{m.takenBy}</p>
                  </div>
                </td>
                <td className="whitespace-nowrap px-3.5 py-2.5 align-middle">
                  {m.isOpen ? (
                    <span className="inline-flex items-center gap-1 text-xs font-medium text-amber-600 dark:text-amber-400">
                      <Clock className="size-3.5" /> Dışarıda
                    </span>
                  ) : (
                    <div className="space-y-0.5">
                      <p className="font-mono text-xs tabular-nums text-foreground">{m.inDate} {m.inTime}</p>
                      <p className="text-[11px] text-muted-foreground">{m.returnedBy}</p>
                    </div>
                  )}
                </td>
                <td className="whitespace-nowrap px-3.5 py-2.5 align-middle">
                  {m.maintenance === 'Yapıldı' ? (
                    <div className="space-y-0.5">
                      <span className="inline-flex items-center gap-1 rounded-full bg-sky-500/10 px-2 py-0.5 text-xs font-medium text-sky-700 dark:text-sky-400">
                        <Wrench className="size-3" /> Yapıldı
                      </span>
                      {m.maintenanceNote && <p className="max-w-[180px] truncate text-[11px] text-muted-foreground" title={m.maintenanceNote}>{m.maintenanceNote}</p>}
                    </div>
                  ) : m.maintenance === 'Yapılmadı' ? (
                    <span className="text-xs text-muted-foreground">Yapılmadı</span>
                  ) : (
                    <span className="text-xs text-muted-foreground/60">—</span>
                  )}
                </td>
                <td className="min-w-[200px] max-w-[320px] whitespace-pre-wrap break-words px-3.5 py-2.5 align-middle text-xs leading-relaxed text-muted-foreground">
                  {m.notes || <span className="text-muted-foreground/60">—</span>}
                </td>
                {canDelete && onDeleteRecord && (
                  <td className="whitespace-nowrap px-3 py-2.5 text-right align-middle">
                    <Button
                      type="button"
                      size="icon"
                      variant="ghost"
                      disabled={busy}
                      className="size-8 rounded-lg text-muted-foreground hover:bg-rose-500/10 hover:text-rose-600"
                      title="Kaydı sil"
                      aria-label={`#${m.number} silah kaydını sil`}
                      onClick={() => {
                        const msg = m.isOpen
                          ? `#${m.number} numaralı silahın açık çıkış kaydını silmek istiyor musunuz? Silah tekrar "Silahlıkta" durumuna dönecektir.`
                          : `#${m.number} numaralı silahın bu giriş/çıkış kaydını silmek istiyor musunuz?`;
                        if (window.confirm(msg)) {
                          void onDeleteRecord({ number: m.number, entryIds: m.entryIds, clearActiveCheckout: m.isOpen });
                        }
                      }}
                    >
                      <Trash2 className="size-4" />
                    </Button>
                  </td>
                )}
              </tr>
            ))}
            {!filtered.length && (
              <tr>
                <td colSpan={canDelete && onDeleteRecord ? 8 : 7} className="px-6 py-12 text-center">
                  <div className="mx-auto flex max-w-xs flex-col items-center gap-2">
                    <FileSpreadsheet aria-hidden className="size-8 text-muted-foreground/45" />
                    <p className="text-sm font-medium text-muted-foreground">
                      {records.length === 0 ? 'Henüz silah giriş/çıkış kaydı oluşmamış.' : 'Filtrelerle eşleşen kayıt yok.'}
                    </p>
                    {hasFilters && <Button size="sm" variant="outline" className="mt-1 h-8 text-xs" onClick={resetFilters}>Filtreleri temizle</Button>}
                  </div>
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      <footer className="flex flex-wrap items-center justify-between gap-2 border-t bg-muted/15 px-4 py-2.5 text-xs text-muted-foreground sm:px-5">
        <span>Toplam <strong className="font-medium tabular-nums text-foreground">{filtered.length}</strong> silah kaydı listeleniyor</span>
        <span>Excel çıktısı mevcut filtreye göre oluşturulur</span>
      </footer>
    </section>
  );
}
