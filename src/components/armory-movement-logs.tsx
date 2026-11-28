"use client";
import { useMemo, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Calendar, CheckCircle2, Download, FileSpreadsheet, LogIn, LogOut, Search, User, X } from 'lucide-react';
import type { CatalogRow } from '@/lib/armory-catalog';

type MovementRow = {
  id: string;
  createdAt: string;
  date: string;
  time: string;
  type: 'checkout' | 'checkin';
  number: number;
  brand: string;
  model: string;
  caliber: string;
  serial: string;
  reason: string;
  performedBy: string;
  maintenance: string;
  description: string;
};

function formatDate(iso: string, fallbackDate: string) {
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

type Props = {
  rows: CatalogRow[];
  onOpenDetail: (number: number) => void;
};

export function ArmoryMovementLogs({ rows, onOpenDetail }: Props) {
  const [typeFilter, setTypeFilter] = useState<'all' | 'checkout' | 'checkin'>('all');
  const [reasonFilter, setReasonFilter] = useState<string>('all');
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');
  const [query, setQuery] = useState('');
  const [exporting, setExporting] = useState(false);

  const movements = useMemo<MovementRow[]>(() => {
    const list: MovementRow[] = [];
    for (const r of rows) {
      for (const h of r.history ?? []) {
        if (h.type !== 'checkout' && h.type !== 'checkin') continue;
        const { date, time } = formatDate(h.createdAt, h.date);
        const reason = extractReason(h.title);
        const desc = h.description ?? '';
        const maintenance = h.type === 'checkin'
          ? (desc.includes('Bakım yapıldı') ? 'Yapıldı' : 'Yapılmadı')
          : '—';
        list.push({
          id: `${r.number}-${h.id}`,
          createdAt: h.createdAt || `${h.date}T00:00:00.000Z`,
          date: h.date,
          time: time ? `${date} ${time}` : date,
          type: h.type,
          number: r.number,
          brand: r.brand || '',
          model: r.model || '',
          caliber: r.caliber || '',
          serial: r.serial || '',
          reason,
          performedBy: h.performedBy || '—',
          maintenance,
          description: desc,
        });
      }
    }
    return list.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  }, [rows]);

  const reasonOptions = useMemo(
    () => Array.from(new Set(movements.map(m => m.reason).filter(Boolean))).sort((a, b) => a.localeCompare(b, 'tr')),
    [movements],
  );

  const checkoutCount = useMemo(() => movements.filter(m => m.type === 'checkout').length, [movements]);
  const checkinCount = useMemo(() => movements.filter(m => m.type === 'checkin').length, [movements]);

  const filtered = useMemo(() => {
    const q = query.trim().toLocaleLowerCase('tr');
    return movements.filter(m => {
      if (typeFilter !== 'all' && m.type !== typeFilter) return false;
      if (reasonFilter !== 'all' && m.reason !== reasonFilter) return false;
      if (fromDate && m.date < fromDate) return false;
      if (toDate && m.date > toDate) return false;
      if (!q) return true;
      return [m.number, m.brand, m.model, m.caliber, m.serial, m.reason, m.performedBy, m.description]
        .join(' ')
        .toLocaleLowerCase('tr')
        .includes(q);
    });
  }, [movements, typeFilter, reasonFilter, fromDate, toDate, query]);

  const hasFilters = typeFilter !== 'all' || reasonFilter !== 'all' || Boolean(fromDate) || Boolean(toDate) || Boolean(query);
  const resetFilters = () => {
    setTypeFilter('all');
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
      const data = filtered.map(m => {
        const [tarih, saat = ''] = m.time.split(' ');
        return {
          'Tarih': tarih,
          'Saat': saat,
          'İşlem': m.type === 'checkout' ? 'Çıkış' : 'Giriş',
          'Silah No': `#${m.number}`,
          'Marka': m.brand,
          'Model': m.model,
          'Kalibre': m.caliber,
          'Seri No': m.serial,
          'Amaç': m.reason,
          'Personel': m.performedBy,
          'Bakım': m.maintenance,
          'Not / Açıklama': m.description,
        };
      });
      const ws = XLSX.utils.json_to_sheet(data);
      ws['!cols'] = [
        { wch: 12 }, { wch: 8 }, { wch: 10 }, { wch: 10 },
        { wch: 16 }, { wch: 18 }, { wch: 12 }, { wch: 18 },
        { wch: 24 }, { wch: 20 }, { wch: 12 }, { wch: 36 },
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
          <div className="flex items-center gap-2">
            <h2 className="text-base font-semibold tracking-tight">Silah Kayıtları</h2>
            <span className="inline-flex items-center rounded-full bg-primary/10 px-2 py-0.5 text-xs font-medium tabular-nums text-primary">
              {filtered.length} hareket
            </span>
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
          <div className="inline-flex w-fit items-center gap-1 rounded-xl border bg-muted/50 p-1">
            {([
              ['all', 'Tümü', movements.length],
              ['checkout', 'Çıkış', checkoutCount],
              ['checkin', 'Giriş', checkinCount],
            ] as const).map(([key, label, count]) => (
              <Button
                key={key}
                size="sm"
                variant="ghost"
                onClick={() => setTypeFilter(key)}
                className={`h-8 gap-1.5 rounded-lg px-3 text-xs font-medium transition-all ${typeFilter === key ? 'bg-background text-foreground shadow-sm' : 'text-muted-foreground hover:text-foreground'}`}
              >
                {label}
                <span className={`rounded-full px-1.5 py-0.5 text-[11px] leading-none tabular-nums ${typeFilter === key ? 'bg-primary/10 text-primary' : 'bg-muted text-muted-foreground'}`}>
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
                {m.type === 'checkout' ? (
                  <span className="inline-flex items-center gap-1 rounded-full bg-amber-500/15 px-2 py-0.5 text-[11px] font-semibold text-amber-700 dark:text-amber-400">
                    <LogOut className="size-3" /> Çıkış
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/15 px-2 py-0.5 text-[11px] font-semibold text-emerald-700 dark:text-emerald-400">
                    <LogIn className="size-3" /> Giriş
                  </span>
                )}
                <span className="rounded-md bg-muted px-1.5 py-0.5 font-mono text-[11px] font-medium tabular-nums text-muted-foreground">#{m.number}</span>
                {m.maintenance === 'Yapıldı' && (
                  <span className="inline-flex items-center gap-1 rounded-full bg-sky-500/10 px-2 py-0.5 text-[11px] font-medium text-sky-700 dark:text-sky-400">
                    <CheckCircle2 className="size-3" /> Bakım yapıldı
                  </span>
                )}
              </div>
              <span className="inline-flex shrink-0 items-center gap-1 text-[11px] tabular-nums text-muted-foreground">
                <Calendar className="size-3" /> {m.time}
              </span>
            </div>
            <button
              type="button"
              onClick={() => onOpenDetail(m.number)}
              className="mt-1.5 block text-left text-sm font-semibold text-foreground hover:text-primary"
            >
              {[m.brand, m.model].filter(Boolean).join(' ') || `Silah #${m.number}`}
            </button>
            <p className="mt-0.5 text-xs font-medium text-foreground/85">Amaç: {m.reason}</p>
            <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-0.5 text-[11px] text-muted-foreground">
              <span className="inline-flex items-center gap-1"><User className="size-3" /> {m.performedBy}</span>
              {m.serial && <span className="font-mono">SN: {m.serial}</span>}
            </div>
            {m.description && <p className="mt-1.5 text-xs text-muted-foreground">{m.description}</p>}
          </li>
        ))}
        {!filtered.length && (
          <li className="flex flex-col items-center justify-center gap-2 rounded-xl border border-dashed bg-card/60 px-4 py-10 text-center">
            <FileSpreadsheet aria-hidden className="size-8 text-muted-foreground/45" />
            <p className="text-sm font-medium text-muted-foreground">
              {movements.length === 0 ? 'Henüz silah giriş/çıkış kaydı oluşmamış.' : 'Filtrelerle eşleşen hareket kaydı yok.'}
            </p>
            {hasFilters && <Button size="sm" variant="outline" className="mt-1 h-8 text-xs" onClick={resetFilters}>Filtreleri temizle</Button>}
          </li>
        )}
      </ul>

      {/* Masaüstü tablo görünümü */}
      <div role="region" tabIndex={0} aria-label="Silah kayıtları tablosu" className="hidden max-h-[72vh] overflow-auto md:block">
        <table className="w-max min-w-full border-collapse text-left text-sm">
          <thead className="sticky top-0 z-20 border-b bg-muted/80 backdrop-blur-sm">
            <tr>
              <th scope="col" className="whitespace-nowrap px-3.5 py-3 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">Tarih / Saat</th>
              <th scope="col" className="whitespace-nowrap px-3.5 py-3 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">İşlem</th>
              <th scope="col" className="whitespace-nowrap px-3.5 py-3 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">Silah</th>
              <th scope="col" className="whitespace-nowrap px-3.5 py-3 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">Seri No</th>
              <th scope="col" className="whitespace-nowrap px-3.5 py-3 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">Amaç</th>
              <th scope="col" className="whitespace-nowrap px-3.5 py-3 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">Personel</th>
              <th scope="col" className="whitespace-nowrap px-3.5 py-3 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">Bakım</th>
              <th scope="col" className="whitespace-nowrap px-3.5 py-3 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">Not / Açıklama</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border/70">
            {filtered.map(m => (
              <tr key={m.id} className="transition-colors even:bg-muted/20 hover:bg-muted/45">
                <td className="whitespace-nowrap px-3.5 py-2.5 font-mono text-xs tabular-nums text-muted-foreground">{m.time}</td>
                <td className="whitespace-nowrap px-3.5 py-2.5">
                  {m.type === 'checkout' ? (
                    <span className="inline-flex items-center gap-1 rounded-full bg-amber-500/15 px-2.5 py-0.5 text-xs font-semibold text-amber-700 dark:text-amber-400">
                      <LogOut className="size-3" /> Çıkış
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/15 px-2.5 py-0.5 text-xs font-semibold text-emerald-700 dark:text-emerald-400">
                      <LogIn className="size-3" /> Giriş
                    </span>
                  )}
                </td>
                <td className="whitespace-nowrap px-3.5 py-2.5">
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
                <td className="whitespace-nowrap px-3.5 py-2.5">
                  {m.serial ? <span className="inline-flex rounded-md border bg-muted/40 px-2 py-0.5 font-mono text-xs">{m.serial}</span> : <span className="text-xs text-muted-foreground/60">—</span>}
                </td>
                <td className="whitespace-nowrap px-3.5 py-2.5 font-medium text-foreground">{m.reason}</td>
                <td className="whitespace-nowrap px-3.5 py-2.5 text-xs text-foreground">{m.performedBy}</td>
                <td className="whitespace-nowrap px-3.5 py-2.5">
                  {m.maintenance === 'Yapıldı' ? (
                    <span className="inline-flex items-center gap-1 rounded-full bg-sky-500/10 px-2 py-0.5 text-xs font-medium text-sky-700 dark:text-sky-400">
                      <CheckCircle2 className="size-3" /> Yapıldı
                    </span>
                  ) : m.maintenance === 'Yapılmadı' ? (
                    <span className="text-xs text-muted-foreground">Yapılmadı</span>
                  ) : (
                    <span className="text-xs text-muted-foreground/60">—</span>
                  )}
                </td>
                <td className="max-w-[280px] truncate px-3.5 py-2.5 text-xs text-muted-foreground" title={m.description}>
                  {m.description || <span className="text-muted-foreground/60">—</span>}
                </td>
              </tr>
            ))}
            {!filtered.length && (
              <tr>
                <td colSpan={8} className="px-6 py-12 text-center">
                  <div className="mx-auto flex max-w-xs flex-col items-center gap-2">
                    <FileSpreadsheet aria-hidden className="size-8 text-muted-foreground/45" />
                    <p className="text-sm font-medium text-muted-foreground">
                      {movements.length === 0 ? 'Henüz silah giriş/çıkış kaydı oluşmamış.' : 'Filtrelerle eşleşen hareket kaydı yok.'}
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
        <span>Toplam <strong className="font-medium tabular-nums text-foreground">{filtered.length}</strong> giriş/çıkış kaydı listeleniyor</span>
        <span>Excel çıktısı mevcut filtreye göre oluşturulur</span>
      </footer>
    </section>
  );
}
