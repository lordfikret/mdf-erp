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
    await onCheckin({
      row,
      returnedBy: returnedBy.trim() || defaultActor,
      maintenanceDone,
      maintenanceNotes: maintenanceDone ? maintenanceNotes.trim() : '',
      nextStatus,
      notes: checkinNotes.trim(),
    });
  }

  return (
    <section
      aria-live="polite"
      className={`overflow-hidden rounded-2xl border shadow-sm ${isOut ? 'border-amber-500/40 bg-amber-500/[0.04]' : 'border-sky-500/35 bg-sky-500/[0.04]'}`}
    >
      <div className="flex flex-col gap-3 border-b bg-card/80 p-4 sm:flex-row sm:items-start sm:justify-between">
        <div className="flex min-w-0 items-start gap-3.5">
          {row.image ? (
            <button
              type="button"
              onClick={() => onPreviewImage(row.image!, displayName)}
              className="shrink-0 overflow-hidden rounded-xl border bg-white p-1 shadow-sm transition hover:opacity-90"
            >
              <img src={row.image} alt={displayName} className="h-24 w-32 object-contain" />
            </button>
          ) : (
            <div className="flex h-24 w-32 shrink-0 items-center justify-center rounded-xl border border-dashed bg-muted/40 text-muted-foreground/50">
              <Box aria-hidden className="size-8" />
            </div>
          )}
          <div className="min-w-0 space-y-1.5">
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="rounded-md bg-muted px-2 py-0.5 font-mono text-xs font-semibold tabular-nums text-muted-foreground">#{row.number}</span>
              <span className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-medium ${badge.cls}`}>
                <span className={`size-1.5 rounded-full ${badge.dot}`} />
                {badge.label}
              </span>
              {isOut ? (
                <span className="inline-flex items-center gap-1 rounded-full bg-amber-500/15 px-2.5 py-0.5 text-xs font-semibold text-amber-700 dark:text-amber-400">
                  <LogOut className="size-3" /> Çıkışta (Dışarıda)
                </span>
              ) : (
                <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/15 px-2.5 py-0.5 text-xs font-semibold text-emerald-700 dark:text-emerald-400">
                  <CheckCircle2 className="size-3" /> Silahlıkta (İçeride)
                </span>
              )}
              {row.archived && <span className="rounded-full border bg-muted px-2 py-0.5 text-xs text-muted-foreground">Arşivde</span>}
            </div>
            <h2 className="break-words text-lg font-semibold leading-snug text-foreground">{displayName}</h2>
            <div className="flex flex-wrap items-center gap-1.5 text-xs text-muted-foreground">
              {row.type && <span className="rounded-md bg-secondary px-2 py-0.5 font-medium text-secondary-foreground">{row.type}</span>}
              {row.caliber && <span className="rounded-md border bg-background px-2 py-0.5">{row.caliber}</span>}
              {row.serial && <span className="rounded-md border bg-muted/40 px-2 py-0.5 font-mono text-foreground">SN: {row.serial}</span>}
            </div>
            {row.notes && <p className="line-clamp-2 text-xs text-muted-foreground">{row.notes}</p>}
          </div>
        </div>

        <div className="flex shrink-0 flex-wrap items-center gap-1.5">
          <Button size="sm" variant="outline" className="h-8 gap-1.5 rounded-lg text-xs" onClick={() => onOpenDetail(row.number)}>
            <ClipboardList className="size-3.5" /> Künye & Geçmiş
          </Button>
          <Button size="sm" variant="outline" className="h-8 gap-1.5 rounded-lg text-xs" onClick={onRescan}>
            <ScanLine className="size-3.5" /> Tekrar tara
          </Button>
          <Button size="icon" variant="ghost" className="size-8 rounded-lg" onClick={onClose} aria-label="Kapat" title="Kapat">
            <X className="size-4" />
          </Button>
        </div>
      </div>

      {row.archived ? (
        <div className="p-4 text-sm text-muted-foreground">
          Bu silah arşivde olduğu için çıkış/giriş işlemi yapılamaz. Önce arşivden geri alın.
        </div>
      ) : !isOut ? (
        <form onSubmit={submitCheckout} className="space-y-3.5 p-4">
          <div className="flex items-center gap-2 text-sm font-semibold text-foreground">
            <LogOut className="size-4 text-sky-600 dark:text-sky-400" />
            Silah Çıkış İşlemi — Ne için alınıyor?
          </div>
          <div className="flex flex-wrap gap-2">
            {ARMORY_CHECKOUT_REASONS.map(option => (
              <button
                key={option}
                type="button"
                onClick={() => setReasonType(option)}
                className={`rounded-xl border px-3.5 py-2 text-xs font-medium transition ${
                  reasonType === option
                    ? 'border-primary bg-primary text-primary-foreground shadow-sm'
                    : 'bg-background text-foreground hover:bg-muted'
                }`}
              >
                {option}
              </button>
            ))}
          </div>

          {reasonType === 'Diğer' && (
            <label className="grid gap-1 text-xs font-medium">
              Diğer sebep açıklaması *
              <Input
                value={customReason}
                onChange={e => setCustomReason(e.target.value)}
                required
                maxLength={140}
                placeholder="Alınma amacını yazın…"
                className="h-10 bg-background"
              />
            </label>
          )}

          <div className="grid gap-3 sm:grid-cols-2">
            <label className="grid gap-1 text-xs font-medium">
              Teslim Alan Personel
              <Input
                value={takenBy}
                onChange={e => setTakenBy(e.target.value)}
                maxLength={100}
                placeholder="Personel adı"
                className="h-10 bg-background"
              />
            </label>
            <label className="grid gap-1 text-xs font-medium">
              Çıkış Notu (opsiyonel)
              <Input
                value={notes}
                onChange={e => setNotes(e.target.value)}
                maxLength={500}
                placeholder="Poligon, mühimmat adedi, misafir adı vb."
                className="h-10 bg-background"
              />
            </label>
          </div>

          {error && <p role="alert" className="rounded-lg border border-destructive/30 bg-destructive/10 px-3 py-2 text-xs text-destructive">{error}</p>}

          <div className="flex justify-end">
            <Button type="submit" disabled={busy || (reasonType === 'Diğer' && !customReason.trim())} className="h-10 w-full gap-2 rounded-xl sm:w-auto sm:px-6">
              <LogOut className="size-4" /> {busy ? 'Kaydediliyor…' : 'Çıkış Yap'}
            </Button>
          </div>
        </form>
      ) : (
        <form onSubmit={submitCheckin} className="space-y-3.5 p-4">
          <div className="rounded-xl border border-amber-500/30 bg-amber-500/10 p-3 text-xs">
            <p className="font-semibold text-amber-800 dark:text-amber-300">Aktif Çıkış Bilgisi</p>
            <div className="mt-1 flex flex-wrap items-center gap-x-4 gap-y-1 text-amber-900/80 dark:text-amber-200/80">
              <span className="font-medium">Amaç: {row.activeCheckout!.reason}</span>
              <span className="inline-flex items-center gap-1"><User className="size-3.5" /> {row.activeCheckout!.takenBy}</span>
              <span className="inline-flex items-center gap-1 tabular-nums"><Clock className="size-3.5" /> {formatDateTime(row.activeCheckout!.checkedOutAt)}</span>
            </div>
            {row.activeCheckout!.notes && <p className="mt-1 text-amber-900/75 dark:text-amber-200/75">Not: {row.activeCheckout!.notes}</p>}
          </div>

          <div className="flex items-center gap-2 text-sm font-semibold text-foreground">
            <LogIn className="size-4 text-emerald-600 dark:text-emerald-400" />
            Silah Giriş (Teslim Alma) İşlemi
          </div>

          <label className={`flex cursor-pointer items-start gap-3 rounded-xl border p-3.5 transition ${maintenanceDone ? 'border-emerald-500/40 bg-emerald-500/10' : 'bg-background hover:bg-muted/40'}`}>
            <input
              type="checkbox"
              checked={maintenanceDone}
              onChange={e => setMaintenanceDone(e.target.checked)}
              className="mt-0.5 size-4 rounded border-input accent-emerald-600"
            />
            <div className="space-y-0.5">
              <span className="flex items-center gap-1.5 text-sm font-medium text-foreground">
                <Wrench className="size-4 text-emerald-600 dark:text-emerald-400" /> Bakım / temizlik yapıldı
              </span>
              <p className="text-xs text-muted-foreground">İşaretlendiğinde silahın bakım geçmişine otomatik olarak bakım kaydı eklenir.</p>
            </div>
          </label>

          {maintenanceDone && (
            <label className="grid gap-1 text-xs font-medium">
              Bakım Notu (opsiyonel)
              <Input
                value={maintenanceNotes}
                onChange={e => setMaintenanceNotes(e.target.value)}
                maxLength={500}
                placeholder="Namlu temizliği, yağlama, parça kontrolü…"
                className="h-10 bg-background"
              />
            </label>
          )}

          <div className="grid gap-3 sm:grid-cols-3">
            <label className="grid gap-1 text-xs font-medium">
              Teslim Alan / Giriş Yapan
              <Input
                value={returnedBy}
                onChange={e => setReturnedBy(e.target.value)}
                maxLength={100}
                placeholder="Personel adı"
                className="h-10 bg-background"
              />
            </label>
            <label className="grid gap-1 text-xs font-medium">
              Giriş Sonrası Faal Durumu
              <select
                value={nextStatus}
                onChange={e => setNextStatus(e.target.value)}
                className="h-10 rounded-md border border-input bg-background px-2.5 text-sm shadow-sm focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
              >
                {ARMORY_STATUSES.map(s => <option key={s} value={s}>{s}</option>)}
              </select>
            </label>
            <label className="grid gap-1 text-xs font-medium">
              Giriş Notu (opsiyonel)
              <Input
                value={checkinNotes}
                onChange={e => setCheckinNotes(e.target.value)}
                maxLength={500}
                placeholder="Dönüş kontrol notu…"
                className="h-10 bg-background"
              />
            </label>
          </div>

          {error && <p role="alert" className="rounded-lg border border-destructive/30 bg-destructive/10 px-3 py-2 text-xs text-destructive">{error}</p>}

          <div className="flex justify-end">
            <Button type="submit" disabled={busy} className="h-10 w-full gap-2 rounded-xl bg-emerald-600 text-white hover:bg-emerald-700 sm:w-auto sm:px-6">
              <LogIn className="size-4" /> {busy ? 'Kaydediliyor…' : 'Giriş Yap'}
            </Button>
          </div>
        </form>
      )}
    </section>
  );
}
