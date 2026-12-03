"use client";
import { useEffect, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import {
  Box, CheckCircle2, ClipboardList, Clock, LogIn, LogOut, ScanLine, User, Wrench, X,
} from 'lucide-react';
import { ARMORY_CHECKOUT_REASONS, ARMORY_STATUSES, type CatalogRow } from '@/lib/armory-catalog';
import { statusBadgeStyle } from '@/components/armory-detail-dialog';

function formatDateTime(iso: string) {
  try {
    return new Intl.DateTimeFormat('tr-TR', {
      day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit',
    }).format(new Date(iso));
  } catch {
    return iso.slice(0, 16).replace('T', ' ');
  }
}

type Props = {
  row: CatalogRow;
  defaultActor: string;
  busy: boolean;
  error: string;
  onCheckout: (payload: {
    row: CatalogRow;
    reasonType: string;
    customReason?: string;
    takenBy: string;
    notes: string;
  }) => Promise<boolean>;
  onCheckin: (payload: {
    row: CatalogRow;
    returnedBy: string;
    maintenanceDone: boolean;
    maintenanceNotes: string;
    nextStatus: string;
    notes: string;
  }) => Promise<boolean>;
  onOpenDetail: (number: number) => void;
  onPreviewImage: (src: string, title: string) => void;
  onRescan: () => void;
  onClose: () => void;
};

export function ArmoryQrActionCard({
  row, defaultActor, busy, error,
  onCheckout, onCheckin, onOpenDetail, onPreviewImage, onRescan, onClose,
}: Props) {
  const isOut = Boolean(row.activeCheckout);
  const [reasonType, setReasonType] = useState<string>(ARMORY_CHECKOUT_REASONS[0]);
  const [customReason, setCustomReason] = useState('');
  const [takenBy, setTakenBy] = useState(defaultActor);
  const [notes, setNotes] = useState('');

  const [returnedBy, setReturnedBy] = useState(defaultActor);
  const [ammoCount, setAmmoCount] = useState('');
  const [maintenanceDone, setMaintenanceDone] = useState(false);
  const [maintenanceNotes, setMaintenanceNotes] = useState('');
  const [nextStatus, setNextStatus] = useState(row.status || 'Faal');
  const [checkinNotes, setCheckinNotes] = useState('');

  useEffect(() => {
    setReasonType(ARMORY_CHECKOUT_REASONS[0]);
    setCustomReason('');
    setTakenBy(defaultActor);
    setNotes('');
    setReturnedBy(defaultActor);
    setAmmoCount('');
    setMaintenanceDone(false);
    setMaintenanceNotes('');
    setNextStatus(row.status || 'Faal');
    setCheckinNotes('');
  }, [row.number, isOut, defaultActor, row.status]);

  const badge = statusBadgeStyle(row.status);
  const displayName = [row.brand, row.model].filter(Boolean).join(' ') || `Envanter #${row.number}`;

  async function submitCheckout(e: React.FormEvent) {
    e.preventDefault();
    if (busy) return;
    if (reasonType === 'Diğer' && !customReason.trim()) return;
    await onCheckout({
      row,
      reasonType,
      customReason: reasonType === 'Diğer' ? customReason.trim() : undefined,
      takenBy: takenBy.trim() || defaultActor,
      notes: notes.trim(),
    });
  }

  async function submitCheckin(e: React.FormEvent) {
    e.preventDefault();
    if (busy) return;
    const ammoText = ammoCount.trim() ? `Mühimmat: ${ammoCount.trim()} adet` : '';
    const combinedNotes = [ammoText, checkinNotes.trim()].filter(Boolean).join(' · ');
    await onCheckin({
      row,
      returnedBy: returnedBy.trim() || defaultActor,
      maintenanceDone,
      maintenanceNotes: maintenanceDone ? maintenanceNotes.trim() : '',
      nextStatus,
      notes: combinedNotes,
    });
  }

  return (
    <section
      aria-live="polite"
      className="flex max-h-[88dvh] flex-col overflow-hidden bg-background"
    >
      {/* Kompakt Üst Bilgi */}
      <div className={`shrink-0 border-b px-4 py-3 ${isOut ? 'bg-amber-500/[0.06]' : 'bg-sky-500/[0.06]'}`}>
        <div className="flex items-start gap-3">
          {row.image ? (
            <button
              type="button"
              onClick={() => onPreviewImage(row.image!, displayName)}
              className="shrink-0 overflow-hidden rounded-xl border bg-white p-1 shadow-sm transition hover:opacity-90"
            >
              <img src={row.image} alt={displayName} className="h-14 w-20 object-contain sm:h-16 sm:w-24" />
            </button>
          ) : (
            <div className="flex h-14 w-20 shrink-0 items-center justify-center rounded-xl border border-dashed bg-muted/40 text-muted-foreground/50 sm:h-16 sm:w-24">
              <Box aria-hidden className="size-6" />
            </div>
          )}

          <div className="min-w-0 flex-1 space-y-1">
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="rounded-md bg-muted px-1.5 py-0.5 font-mono text-[11px] font-semibold tabular-nums text-muted-foreground">#{row.number}</span>
              <span className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[11px] font-medium ${badge.cls}`}>
                <span className={`size-1.5 rounded-full ${badge.dot}`} />
                {badge.label}
              </span>
              {isOut ? (
                <span className="inline-flex items-center gap-1 rounded-full bg-amber-500/15 px-2 py-0.5 text-[11px] font-semibold text-amber-700 dark:text-amber-400">
                  <LogOut className="size-2.5" /> Dışarıda
                </span>
              ) : (
                <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/15 px-2 py-0.5 text-[11px] font-semibold text-emerald-700 dark:text-emerald-400">
                  <CheckCircle2 className="size-2.5" /> Silahlıkta
                </span>
              )}
            </div>
            <h2 className="truncate text-base font-semibold leading-snug text-foreground">{displayName}</h2>
            <div className="flex flex-wrap items-center gap-1.5 text-[11px] text-muted-foreground">
              {row.caliber && <span className="rounded bg-background/80 px-1.5 py-0.5 font-medium">{row.caliber}</span>}
              {row.serial && <span className="font-mono text-foreground/80">SN: {row.serial}</span>}
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-1">
            <Button size="icon" variant="ghost" className="size-8 rounded-lg text-muted-foreground" onClick={() => onOpenDetail(row.number)} aria-label="Künye ve Geçmiş" title="Künye & Geçmiş">
              <ClipboardList className="size-4" />
            </Button>
            <Button size="icon" variant="ghost" className="size-8 rounded-lg text-muted-foreground" onClick={onRescan} aria-label="Tekrar QR tara" title="Tekrar QR tara">
              <ScanLine className="size-4" />
            </Button>
            <Button size="icon" variant="ghost" className="size-8 rounded-lg" onClick={onClose} aria-label="Kapat" title="Kapat">
              <X className="size-4" />
            </Button>
          </div>
        </div>
      </div>

      {row.archived ? (
        <div className="p-5 text-sm text-muted-foreground">
          Bu silah arşivde olduğu için çıkış/giriş işlemi yapılamaz. Önce arşivden geri alın.
        </div>
      ) : !isOut ? (
        <form onSubmit={submitCheckout} className="flex min-h-0 flex-1 flex-col">
          <div className="min-h-0 flex-1 space-y-3.5 overflow-y-auto px-4 py-3.5">
            <div className="space-y-2">
              <div className="flex items-center gap-2 text-sm font-semibold text-foreground">
                <LogOut className="size-4 text-sky-600 dark:text-sky-400" />
                Çıkış Sebebi
              </div>
              <div className="grid grid-cols-2 gap-2">
                {ARMORY_CHECKOUT_REASONS.map(option => (
                  <button
                    key={option}
                    type="button"
                    onClick={() => setReasonType(option)}
                    className={`min-h-[44px] rounded-xl border px-3 py-2 text-center text-xs font-semibold transition active:scale-[0.98] ${
                      reasonType === option
                        ? 'border-primary bg-primary text-primary-foreground shadow-sm'
                        : 'bg-card text-foreground hover:bg-muted'
                    }`}
                  >
                    {option}
                  </button>
                ))}
              </div>
            </div>

            {reasonType === 'Diğer' && (
              <label className="grid gap-1 text-xs font-medium text-muted-foreground">
                Diğer sebep açıklaması *
                <Input
                  value={customReason}
                  onChange={e => setCustomReason(e.target.value)}
                  required
                  maxLength={140}
                  placeholder="Alınma amacını yazın…"
                  className="h-11 bg-card text-base sm:h-10 sm:text-sm"
                />
              </label>
            )}

            <label className="grid gap-1 text-xs font-medium text-muted-foreground">
              Teslim Alan Personel
              <Input
                value={takenBy}
                onChange={e => setTakenBy(e.target.value)}
                maxLength={100}
                placeholder="Personel adı"
                className="h-11 bg-card text-base sm:h-10 sm:text-sm"
              />
            </label>

            <label className="grid gap-1 text-xs font-medium text-muted-foreground">
              Çıkış Notu (opsiyonel)
              <Input
                value={notes}
                onChange={e => setNotes(e.target.value)}
                maxLength={500}
                placeholder="Poligon, misafir adı vb."
                className="h-11 bg-card text-base sm:h-10 sm:text-sm"
              />
            </label>

            {error && <p role="alert" className="rounded-xl border border-destructive/30 bg-destructive/10 px-3 py-2 text-xs text-destructive">{error}</p>}
          </div>

          <div className="flex shrink-0 items-center gap-2 border-t bg-card/95 px-4 py-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
            <Button type="button" variant="outline" disabled={busy} onClick={onClose} className="h-12 rounded-xl px-4 text-sm font-medium sm:h-11">
              Vazgeç
            </Button>
            <Button type="submit" disabled={busy || (reasonType === 'Diğer' && !customReason.trim())} className="h-12 flex-1 gap-2 rounded-xl text-base font-semibold sm:h-11 sm:text-sm">
              <LogOut className="size-4" /> {busy ? 'Kaydediliyor…' : 'Çıkışı Onayla'}
            </Button>
          </div>
        </form>
      ) : (
        <form onSubmit={submitCheckin} className="flex min-h-0 flex-1 flex-col">
          <div className="min-h-0 flex-1 space-y-3 overflow-y-auto px-4 py-3.5">
            <div className="rounded-xl border border-amber-500/30 bg-amber-500/10 px-3 py-2.5 text-xs">
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-amber-900 dark:text-amber-200">
                <span className="font-semibold">{row.activeCheckout!.reason}</span>
                <span className="inline-flex items-center gap-1"><User className="size-3" /> {row.activeCheckout!.takenBy}</span>
                <span className="inline-flex items-center gap-1 tabular-nums opacity-85"><Clock className="size-3" /> {formatDateTime(row.activeCheckout!.checkedOutAt)}</span>
              </div>
              {row.activeCheckout!.notes && <p className="mt-1 text-amber-900/75 dark:text-amber-200/75">Çıkış Notu: {row.activeCheckout!.notes}</p>}
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <label className="grid gap-1 text-xs font-medium text-muted-foreground">
                Mühimmat Adedi (opsiyonel)
                <Input
                  type="number"
                  inputMode="numeric"
                  min={0}
                  max={100000}
                  value={ammoCount}
                  onChange={e => setAmmoCount(e.target.value)}
                  placeholder="Örn: 50"
                  className="h-11 bg-card text-base sm:h-10 sm:text-sm"
                />
              </label>
              <label className="grid gap-1 text-xs font-medium text-muted-foreground">
                Faal Durumu
                <select
                  value={nextStatus}
                  onChange={e => setNextStatus(e.target.value)}
                  className="h-11 rounded-md border border-input bg-card px-2.5 text-base shadow-sm focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring sm:h-10 sm:text-sm"
                >
                  {ARMORY_STATUSES.map(s => <option key={s} value={s}>{s}</option>)}
                </select>
              </label>
            </div>

            <label className={`flex min-h-[52px] cursor-pointer items-center gap-3 rounded-xl border px-3.5 py-2.5 transition active:scale-[0.99] ${maintenanceDone ? 'border-emerald-500/40 bg-emerald-500/10' : 'bg-card hover:bg-muted/40'}`}>
              <input
                type="checkbox"
                checked={maintenanceDone}
                onChange={e => setMaintenanceDone(e.target.checked)}
                className="size-5 shrink-0 rounded border-input accent-emerald-600"
              />
              <div className="min-w-0">
                <span className="flex items-center gap-1.5 text-sm font-medium text-foreground">
                  <Wrench className="size-4 text-emerald-600 dark:text-emerald-400" /> Bakım / temizlik yapıldı
                </span>
                <p className="text-[11px] text-muted-foreground">Bakım geçmişine otomatik kaydedilir.</p>
              </div>
            </label>

            {maintenanceDone && (
              <label className="grid gap-1 text-xs font-medium text-muted-foreground">
                Bakım Notu (opsiyonel)
                <Input
                  value={maintenanceNotes}
                  onChange={e => setMaintenanceNotes(e.target.value)}
                  maxLength={500}
                  placeholder="Namlu temizliği, yağlama, parça kontrolü…"
                  className="h-11 bg-card text-base sm:h-10 sm:text-sm"
                />
              </label>
            )}

            <label className="grid gap-1 text-xs font-medium text-muted-foreground">
              Teslim Alan / Giriş Yapan
              <Input
                value={returnedBy}
                onChange={e => setReturnedBy(e.target.value)}
                maxLength={100}
                placeholder="Personel adı"
                className="h-11 bg-card text-base sm:h-10 sm:text-sm"
              />
            </label>

            <label className="grid gap-1 text-xs font-medium text-muted-foreground">
              Giriş Notu (opsiyonel)
              <Input
                value={checkinNotes}
                onChange={e => setCheckinNotes(e.target.value)}
                maxLength={500}
                placeholder="Dönüş kontrol notu…"
                className="h-11 bg-card text-base sm:h-10 sm:text-sm"
              />
            </label>

            {error && <p role="alert" className="rounded-xl border border-destructive/30 bg-destructive/10 px-3 py-2 text-xs text-destructive">{error}</p>}
          </div>

          <div className="flex shrink-0 items-center gap-2 border-t bg-card/95 px-4 py-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
            <Button type="button" variant="outline" disabled={busy} onClick={onClose} className="h-12 rounded-xl px-4 text-sm font-medium sm:h-11">
              Vazgeç
            </Button>
            <Button type="submit" disabled={busy} className="h-12 flex-1 gap-2 rounded-xl bg-emerald-600 text-base font-semibold text-white hover:bg-emerald-700 sm:h-11 sm:text-sm">
              <LogIn className="size-4" /> {busy ? 'Kaydediliyor…' : 'Girişi Onayla'}
            </Button>
          </div>
        </form>
      )}
    </section>
  );
}
