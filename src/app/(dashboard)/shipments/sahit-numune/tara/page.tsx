"use client";

import * as React from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { format } from 'date-fns';
import { tr } from 'date-fns/locale';
import {
  ArrowLeft,
  ArrowRightLeft,
  Camera,
  CameraOff,
  CheckCircle2,
  Loader2,
  LogOut,
  PackagePlus,
  QrCode,
  ScanLine,
  ShieldAlert,
  TestTube,
} from 'lucide-react';

import { useStore } from '@/lib/store';
import { useToast } from '@/hooks/use-toast';
import { logAuditEvent } from '@/lib/audit-log';
import {
  addMonthsIso,
  createDefaultWitnessStorageState,
  getEffectivePalletSettings,
  getSlotQuantity,
  saveWitnessPalletStorage,
  subscribeWitnessPalletStorage,
  validWitnessSlot,
  type WitnessCirculationLog,
  type WitnessPalletStorageState,
  type WitnessSlotItem,
} from '@/lib/witness-pallet-storage';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { Label } from '@/components/ui/label';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';

const CHECKOUT_REASONS = [
  'Test için alındı',
  'Saklama süresi doldu',
  'Müşteri talebi',
];

function parseWitnessQr(raw: string): { palletCode: string; slotCode: string } | null {
  const cleaned = raw.trim();
  if (!cleaned) return null;
  // Desteklenen formatlar: "5SHP-01|A1", "5SHP-01/A1", "5SHP-01 A1", "SHN:5SHP-01|A1"
  const withoutPrefix = cleaned.replace(/^SHN:/i, '').trim();
  const parts = withoutPrefix.split(/[|/\s]+/).filter(Boolean);
  if (parts.length < 2) return null;
  return {
    palletCode: parts[0].trim().toUpperCase(),
    slotCode: parts[1].trim().toUpperCase(),
  };
}

function WitnessQrTerminalContent() {
  const { currentUser, hasPermission } = useStore();
  const { toast } = useToast();
  const searchParams = useSearchParams();

  const canView =
    currentUser?.role === 'Admin' ||
    hasPermission('view_witness_pallet_storage') ||
    hasPermission('manage_witness_pallet_storage');
  const canManage =
    currentUser?.role === 'Admin' || hasPermission('manage_witness_pallet_storage');

  const [storageState, setStorageState] = React.useState<WitnessPalletStorageState>(() =>
    createDefaultWitnessStorageState()
  );
  const [loadingStorage, setLoadingStorage] = React.useState(true);

  const [qrInput, setQrInput] = React.useState(searchParams.get('qr') || '');
  const [activeTarget, setActiveTarget] = React.useState<{ palletId: string; slotCode: string } | null>(null);
  const [saving, setSaving] = React.useState(false);

  // Kamera QR tarayıcı state
  const scannerRef = React.useRef<import('html5-qrcode').Html5Qrcode | null>(null);
  const scanInputRef = React.useRef<HTMLInputElement | null>(null);
  const [isCameraActive, setIsCameraActive] = React.useState(false);
  const [isCameraBusy, setIsCameraBusy] = React.useState(false);

  // Hızlı yerleştirme state
  const [addOpen, setAddOpen] = React.useState(false);
  const [lotNumber, setLotNumber] = React.useState('');
  const [productName, setProductName] = React.useState('');
  const [quantity, setQuantity] = React.useState('50');
  const [customerName, setCustomerName] = React.useState('');
  const [notes, setNotes] = React.useState('');

  // Hızlı çıkış & taşıma state
  const [checkoutReason, setCheckoutReason] = React.useState(CHECKOUT_REASONS[0]);
  const [moveOpen, setMoveOpen] = React.useState(false);
  const [moveTargetQr, setMoveTargetQr] = React.useState('');

  React.useEffect(() => {
    if (!canView) return;
    const unsub = subscribeWitnessPalletStorage(
      next => {
        setStorageState(next);
        setLoadingStorage(false);
      },
      () => setLoadingStorage(false)
    );
    return () => unsub();
  }, [canView]);

  const openQrCode = React.useCallback(
    (raw: string, silent = false) => {
      const parsed = parseWitnessQr(raw);
      if (!parsed) {
        if (!silent) {
          toast({
            title: 'Geçersiz QR formatı',
            description: 'Beklenen format: PaletKodu|Konum (örn. 5SHP-01|A1)',
            variant: 'destructive',
          });
        }
        return false;
      }

      const pallet = storageState.pallets.find(
        p => p.code.trim().toUpperCase() === parsed.palletCode
      );
      if (!pallet) {
        if (!silent) {
          toast({
            title: 'Palet bulunamadı',
            description: `"${parsed.palletCode}" kodlu şahit numune paleti sistemde yok.`,
            variant: 'destructive',
          });
        }
        return false;
      }

      if (!validWitnessSlot(pallet, parsed.slotCode)) {
        if (!silent) {
          toast({
            title: 'Geçersiz koli konumu',
            description: `${pallet.code} paletinde "${parsed.slotCode}" konumu bulunamadı.`,
            variant: 'destructive',
          });
        }
        return false;
      }

      setActiveTarget({ palletId: pallet.id, slotCode: parsed.slotCode });
      setQrInput(`${pallet.code}|${parsed.slotCode}`);
      return true;
    },
    [storageState.pallets, toast]
  );

  // URL ?qr= parametresiyle ilk açılış
  const initialHandledRef = React.useRef(false);
  React.useEffect(() => {
    if (loadingStorage || initialHandledRef.current) return;
    const initialQr = searchParams.get('qr');
    if (initialQr) {
      initialHandledRef.current = true;
      openQrCode(initialQr, true);
    }
  }, [loadingStorage, searchParams, openQrCode]);

  // Kamera temizliği
  React.useEffect(() => {
    return () => {
      if (scannerRef.current?.isScanning) {
        void scannerRef.current.stop().catch(() => undefined);
      }
    };
  }, []);

  const stopCamera = React.useCallback(async () => {
    if (!scannerRef.current?.isScanning) {
      setIsCameraActive(false);
      return;
    }
    setIsCameraBusy(true);
    try {
      await scannerRef.current.stop();
    } catch {
      // zaten durmuş olabilir
    } finally {
      setIsCameraActive(false);
      setIsCameraBusy(false);
    }
  }, []);

  const startCamera = React.useCallback(async () => {
    setIsCameraBusy(true);
    try {
      if (!scannerRef.current) {
        const { Html5Qrcode } = await import('html5-qrcode');
        scannerRef.current = new Html5Qrcode('witness-qr-reader');
      }
      if (scannerRef.current.isScanning) return;
      await scannerRef.current.start(
        { facingMode: 'environment' },
        { fps: 10, qrbox: { width: 240, height: 240 }, aspectRatio: 1 },
        decodedText => {
          const ok = openQrCode(decodedText);
          if (ok) {
            void stopCamera();
            toast({ title: 'Koli açıldı', description: decodedText });
          }
        },
        () => undefined
      );
      setIsCameraActive(true);
    } catch (err) {
      console.error('Kamera başlatılamadı:', err);
      toast({
        title: 'Kamera başlatılamadı',
        description: 'Tarayıcı kamera iznini kontrol edin veya el terminali girişini kullanın.',
        variant: 'destructive',
      });
    } finally {
      setIsCameraBusy(false);
    }
  }, [openQrCode, stopCamera, toast]);

  const activePallet = React.useMemo(
    () => storageState.pallets.find(p => p.id === activeTarget?.palletId) || null,
    [storageState.pallets, activeTarget]
  );

  const activeItems: WitnessSlotItem[] = React.useMemo(() => {
    if (!activePallet || !activeTarget) return [];
    return activePallet.slots[activeTarget.slotCode] || [];
  }, [activePallet, activeTarget]);

  const effectiveSettings = React.useMemo(
    () => getEffectivePalletSettings(activePallet, storageState.settings),
    [activePallet, storageState.settings]
  );

  const currentQty = getSlotQuantity(activeItems);
  const fillPct = Math.min(100, Math.round((currentQty / Math.max(1, effectiveSettings.boxCapacity)) * 100));

  const handleQuickAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canManage || !activePallet || !activeTarget) return;
    const qty = Math.max(1, Math.floor(Number(quantity) || 0));
    if (!lotNumber.trim() || !productName.trim()) {
      toast({ title: 'Eksik bilgi', description: 'Lot numarası ve ürün adı zorunludur.', variant: 'destructive' });
      return;
    }

    setSaving(true);
    try {
      const now = new Date().toISOString();
      const newItem: WitnessSlotItem = {
        id: `wit-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        lotNumber: lotNumber.trim(),
        productName: productName.trim(),
        workOrderNumber: '',
        customerName: customerName.trim(),
        quantity: qty,
        placedAt: now,
        placedBy: currentUser?.name || 'Kullanıcı',
        expiresAt: addMonthsIso(now, effectiveSettings.retentionMonths),
        ...(notes.trim() ? { notes: notes.trim() } : {}),
      };

      const logEntry: WitnessCirculationLog = {
        id: `log-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        timestamp: now,
        type: 'in',
        palletName: activePallet.code,
        slotCode: activeTarget.slotCode,
        lotNumber: newItem.lotNumber,
        productName: newItem.productName,
        quantity: qty,
        userName: currentUser?.name || 'Kullanıcı',
        reason: 'QR El Terminali Hızlı Giriş',
      };

      const nextState: WitnessPalletStorageState = {
        ...storageState,
        pallets: storageState.pallets.map(p =>
          p.id !== activePallet.id
            ? p
            : {
                ...p,
                slots: {
                  ...p.slots,
                  [activeTarget.slotCode]: [...(p.slots[activeTarget.slotCode] || []), newItem],
                },
              }
        ),
        logs: [logEntry, ...storageState.logs].slice(0, 500),
      };

      await saveWitnessPalletStorage(nextState);
      void logAuditEvent({
        action: 'create',
        module: 'witness_storage',
        entityId: `${activePallet.code}|${activeTarget.slotCode}`,
        entityLabel: `${activePallet.code} / ${activeTarget.slotCode} · ${newItem.lotNumber}`,
        summary: `QR Terminalinden şahit numune yerleştirildi (${newItem.lotNumber} · ${qty} adet → ${activePallet.code}/${activeTarget.slotCode})`,
        actor: currentUser,
      });

      setLotNumber('');
      setProductName('');
      setQuantity('50');
      setCustomerName('');
      setNotes('');
      setAddOpen(false);
      toast({ title: 'Yerleştirildi', description: `${newItem.lotNumber} → ${activePallet.code} / ${activeTarget.slotCode}` });
    } catch (err) {
      console.error(err);
      toast({ title: 'Hata', description: 'Numune kaydedilemedi.', variant: 'destructive' });
    } finally {
      setSaving(false);
    }
  };

  const handleCheckout = async (itemsToRemove: WitnessSlotItem[]) => {
    if (!canManage || !activePallet || !activeTarget || itemsToRemove.length === 0) return;
    setSaving(true);
    try {
      const removeIds = new Set(itemsToRemove.map(i => i.id));
      const now = new Date().toISOString();
      const newLogs: WitnessCirculationLog[] = itemsToRemove.map((item, idx) => ({
        id: `log-${Date.now()}-${idx}-${Math.random().toString(36).slice(2, 5)}`,
        timestamp: now,
        type: 'out',
        palletName: activePallet.code,
        slotCode: activeTarget.slotCode,
        lotNumber: item.lotNumber,
        productName: item.productName,
        quantity: item.quantity,
        userName: currentUser?.name || 'Kullanıcı',
        reason: checkoutReason,
      }));

      const remaining = activeItems.filter(i => !removeIds.has(i.id));
      const nextSlots = { ...activePallet.slots };
      if (remaining.length > 0) nextSlots[activeTarget.slotCode] = remaining;
      else delete nextSlots[activeTarget.slotCode];

      const nextState: WitnessPalletStorageState = {
        ...storageState,
        pallets: storageState.pallets.map(p =>
          p.id !== activePallet.id ? p : { ...p, slots: nextSlots }
        ),
        logs: [...newLogs, ...storageState.logs].slice(0, 500),
      };

      await saveWitnessPalletStorage(nextState);
      void logAuditEvent({
        action: 'checkout',
        module: 'witness_storage',
        entityId: `${activePallet.code}|${activeTarget.slotCode}`,
        entityLabel: `${activePallet.code} / ${activeTarget.slotCode}`,
        summary: `QR Terminalinden ${itemsToRemove.length} şahit numune çıkışı yapıldı (${checkoutReason})`,
        actor: currentUser,
        metadata: { lots: itemsToRemove.map(i => i.lotNumber), reason: checkoutReason },
      });

      toast({
        title: 'Çıkış tamamlandı',
        description: `${itemsToRemove.length} kayıt (${checkoutReason}) koliden çıkarıldı.`,
      });
    } catch (err) {
      console.error(err);
      toast({ title: 'Hata', description: 'Çıkış işlemi tamamlanamadı.', variant: 'destructive' });
    } finally {
      setSaving(false);
    }
  };

  const handleMoveBox = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canManage || !activePallet || !activeTarget || activeItems.length === 0) return;
    const parsed = parseWitnessQr(moveTargetQr);
    if (!parsed) {
      toast({ title: 'Geçersiz hedef', description: 'Hedef konum formatı: PaletKodu|Konum (örn. 5SHP-02|A1)', variant: 'destructive' });
      return;
    }
    const destPallet = storageState.pallets.find(
      p => p.code.trim().toUpperCase() === parsed.palletCode
    );
    if (!destPallet || !validWitnessSlot(destPallet, parsed.slotCode)) {
      toast({ title: 'Hedef bulunamadı', description: `${parsed.palletCode} / ${parsed.slotCode} geçerli bir konum değil.`, variant: 'destructive' });
      return;
    }
    if (destPallet.id === activePallet.id && parsed.slotCode === activeTarget.slotCode) {
      toast({ title: 'Aynı konum', description: 'Kaynak ve hedef koli aynı olamaz.', variant: 'destructive' });
      return;
    }

    setSaving(true);
    try {
      const now = new Date().toISOString();
      const moveLogs: WitnessCirculationLog[] = activeItems.map((item, idx) => ({
        id: `log-mv-${Date.now()}-${idx}`,
        timestamp: now,
        type: 'move',
        palletName: activePallet.code,
        slotCode: activeTarget.slotCode,
        toPalletName: destPallet.code,
        toSlotCode: parsed.slotCode,
        lotNumber: item.lotNumber,
        productName: item.productName,
        quantity: item.quantity,
        userName: currentUser?.name || 'Kullanıcı',
        reason: `Taşındı: ${activePallet.code}/${activeTarget.slotCode} → ${destPallet.code}/${parsed.slotCode}`,
      }));

      const nextState: WitnessPalletStorageState = {
        ...storageState,
        pallets: storageState.pallets.map(p => {
          let slots = { ...p.slots };
          if (p.id === activePallet.id) {
            delete slots[activeTarget.slotCode];
          }
          if (p.id === destPallet.id) {
            slots = {
              ...slots,
              [parsed.slotCode]: [...(slots[parsed.slotCode] || []), ...activeItems],
            };
          }
          return { ...p, slots };
        }),
        logs: [...moveLogs, ...storageState.logs].slice(0, 500),
      };

      await saveWitnessPalletStorage(nextState);
      void logAuditEvent({
        action: 'move',
        module: 'witness_storage',
        entityId: `${activePallet.code}|${activeTarget.slotCode}`,
        entityLabel: `${activePallet.code}/${activeTarget.slotCode} → ${destPallet.code}/${parsed.slotCode}`,
        summary: `QR Terminalinden koli taşındı (${activeItems.length} lot: ${activePallet.code}/${activeTarget.slotCode} → ${destPallet.code}/${parsed.slotCode})`,
        actor: currentUser,
      });

      setActiveTarget({ palletId: destPallet.id, slotCode: parsed.slotCode });
      setQrInput(`${destPallet.code}|${parsed.slotCode}`);
      setMoveTargetQr('');
      setMoveOpen(false);
      toast({
        title: 'Koli taşındı',
        description: `Tüm numuneler ${destPallet.code} / ${parsed.slotCode} konumuna aktarıldı.`,
      });
    } catch (err) {
      console.error(err);
      toast({ title: 'Hata', description: 'Taşıma işlemi başarısız.', variant: 'destructive' });
    } finally {
      setSaving(false);
    }
  };

  if (!canView) {
    return (
      <div className="mx-auto my-12 max-w-md rounded-xl border bg-card p-8 text-center space-y-3">
        <ShieldAlert className="mx-auto h-10 w-10 text-rose-500" />
        <h1 className="text-lg font-semibold">Yetkisiz Erişim</h1>
        <p className="text-sm text-muted-foreground">
          Şahit Numune QR Tarama ekranına erişim yetkiniz bulunmuyor.
        </p>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-3xl space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold tracking-tight flex items-center gap-2">
            <ScanLine className="h-6 w-6 text-primary" />
            Şahit Numune — El Terminali / QR Tara
          </h1>
          <p className="text-xs sm:text-sm text-muted-foreground">
            Koli QR etiketini (`PaletKodu|Konum`) el terminali veya kamerayla okutarak anında işlem yapın.
          </p>
        </div>
        <Button asChild variant="outline" size="sm">
          <Link href="/shipments/sahit-numune">
            <ArrowLeft className="h-4 w-4 mr-1.5" />
            3D Depo Görünümü
          </Link>
        </Button>
      </div>

      {/* El Terminali + Kamera QR Okuma Kartı */}
      <Card>
        <CardContent className="pt-5 space-y-4">
          <form
            onSubmit={e => {
              e.preventDefault();
              openQrCode(qrInput);
            }}
            className="flex gap-2"
          >
            <div className="relative flex-1">
              <QrCode className="absolute left-3 top-3 h-4 w-4 text-muted-foreground" />
              <Input
                ref={scanInputRef}
                value={qrInput}
                onChange={e => setQrInput(e.target.value)}
                placeholder="QR okutun veya yazın (örn. 5SHP-01|A1)"
                className="pl-9 h-11 text-base font-mono"
                autoFocus
              />
            </div>
            <Button type="submit" className="h-11 px-5">
              Aç
            </Button>
            <Button
              type="button"
              variant={isCameraActive ? 'destructive' : 'secondary'}
              className="h-11 px-4"
              onClick={() => (isCameraActive ? void stopCamera() : void startCamera())}
              disabled={isCameraBusy}
            >
              {isCameraBusy ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : isCameraActive ? (
                <>
                  <CameraOff className="h-4 w-4 mr-1.5" />
                  Durdur
                </>
              ) : (
                <>
                  <Camera className="h-4 w-4 mr-1.5" />
                  Kamera
                </>
              )}
            </Button>
          </form>

          <div
            id="witness-qr-reader"
            className={isCameraActive ? 'overflow-hidden rounded-lg border bg-black/5 max-w-sm mx-auto' : 'hidden'}
          />

          {/* Hızlı Palet Referans Çipleri */}
          {!loadingStorage && storageState.pallets.length > 0 && (
            <div className="flex flex-wrap items-center gap-1.5 text-xs text-muted-foreground">
              <span>Aktif Paletler:</span>
              {storageState.pallets.map(p => (
                <Badge
                  key={p.id}
                  variant="outline"
                  className="cursor-pointer font-mono hover:bg-accent"
                  onClick={() => {
                    const code = `${p.code}|${p.layers[0] || 'A'}1`;
                    setQrInput(code);
                    openQrCode(code);
                  }}
                >
                  {p.code}
                </Badge>
              ))}
            </div>
          )}
        </CardContent>
      </Card>

      {/* Açılan Koli Kartı */}
      {activePallet && activeTarget && (
        <Card className="border-primary/40 shadow-sm">
          <CardHeader className="pb-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <CardTitle className="text-lg flex items-center gap-2">
                  <TestTube className="h-5 w-5 text-primary" />
                  <span className="font-mono">{activePallet.code} / {activeTarget.slotCode}</span>
                  <Badge variant="secondary">{activePallet.name}</Badge>
                </CardTitle>
                <CardDescription>
                  Doluluk: <strong>{currentQty.toLocaleString('tr-TR')}</strong> /{' '}
                  {effectiveSettings.boxCapacity.toLocaleString('tr-TR')} adet (%{fillPct}) ·{' '}
                  {activeItems.length} lot kaydı
                </CardDescription>
              </div>
              {canManage && (
                <div className="flex flex-wrap gap-2">
                  <Button
                    size="sm"
                    onClick={() => {
                      setAddOpen(v => !v);
                      setMoveOpen(false);
                    }}
                  >
                    <PackagePlus className="h-4 w-4 mr-1.5" />
                    Hızlı Yerleştir
                  </Button>
                  {activeItems.length > 0 && (
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => {
                        setMoveOpen(v => !v);
                        setAddOpen(false);
                      }}
                    >
                      <ArrowRightLeft className="h-4 w-4 mr-1.5" />
                      Koliyi Taşı
                    </Button>
                  )}
                </div>
              )}
            </div>

            {/* Doluluk çubuğu */}
            <div className="h-2 w-full rounded-full bg-muted overflow-hidden mt-2">
              <div
                className={`h-full transition-all ${
                  fillPct >= 100 ? 'bg-rose-500' : fillPct >= 80 ? 'bg-amber-500' : 'bg-emerald-500'
                }`}
                style={{ width: `${fillPct}%` }}
              />
            </div>
          </CardHeader>

          <CardContent className="space-y-4">
            {/* Hızlı Yerleştirme Formu */}
            {addOpen && canManage && (
              <form onSubmit={handleQuickAdd} className="rounded-lg border bg-muted/30 p-4 space-y-3">
                <div className="text-sm font-semibold flex items-center gap-1.5">
                  <PackagePlus className="h-4 w-4 text-primary" />
                  {activePallet.code} / {activeTarget.slotCode} Konumuna Hızlı Giriş
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="space-y-1">
                    <Label className="text-xs">Lot Numarası *</Label>
                    <Input
                      value={lotNumber}
                      onChange={e => setLotNumber(e.target.value)}
                      placeholder="Örn. 1x161201"
                      className="font-mono"
                      required
                    />
                  </div>
                  <div className="space-y-1">
                    <Label className="text-xs">Adet *</Label>
                    <Input
                      type="number"
                      min={1}
                      value={quantity}
                      onChange={e => setQuantity(e.target.value)}
                      required
                    />
                  </div>
                  <div className="space-y-1 sm:col-span-2">
                    <Label className="text-xs">Ürün Adı *</Label>
                    <Input
                      value={productName}
                      onChange={e => setProductName(e.target.value)}
                      placeholder="Örn. .223 Rem 55 Grain FMJ"
                      required
                    />
                  </div>
                  <div className="space-y-1">
                    <Label className="text-xs">Müşteri (Opsiyonel)</Label>
                    <Input value={customerName} onChange={e => setCustomerName(e.target.value)} />
                  </div>
                  <div className="space-y-1">
                    <Label className="text-xs">Not (Opsiyonel)</Label>
                    <Input value={notes} onChange={e => setNotes(e.target.value)} />
                  </div>
                </div>
                <div className="flex justify-end gap-2">
                  <Button type="button" variant="ghost" size="sm" onClick={() => setAddOpen(false)}>
                    İptal
                  </Button>
                  <Button type="submit" size="sm" disabled={saving}>
                    {saving && <Loader2 className="h-4 w-4 mr-1.5 animate-spin" />}
                    <CheckCircle2 className="h-4 w-4 mr-1.5" />
                    Koliye Ekle
                  </Button>
                </div>
              </form>
            )}

            {/* Koli Taşıma Formu */}
            {moveOpen && canManage && (
              <form onSubmit={handleMoveBox} className="rounded-lg border bg-amber-50/50 dark:bg-amber-950/20 p-4 space-y-3">
                <div className="text-sm font-semibold flex items-center gap-1.5">
                  <ArrowRightLeft className="h-4 w-4 text-amber-600" />
                  Kolideki Tüm Numuneleri ({activeItems.length} lot) Taşı
                </div>
                <div className="flex gap-2">
                  <Input
                    value={moveTargetQr}
                    onChange={e => setMoveTargetQr(e.target.value)}
                    placeholder="Hedef QR okutun veya yazın (örn. 5SHP-02|A4)"
                    className="font-mono"
                    required
                  />
                  <Button type="submit" size="sm" disabled={saving}>
                    {saving && <Loader2 className="h-4 w-4 mr-1.5 animate-spin" />}
                    Taşı
                  </Button>
                </div>
              </form>
            )}

            {/* Koli İçeriği ve Çıkış Kontrolleri */}
            {activeItems.length === 0 ? (
              <div className="rounded-lg border border-dashed py-10 text-center text-sm text-muted-foreground">
                Bu koli şu an boş. Yukarıdan <strong>Hızlı Yerleştir</strong> ile numune ekleyebilirsiniz.
              </div>
            ) : (
              <div className="space-y-3">
                {canManage && (
                  <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-muted/40 p-3">
                    <div className="flex items-center gap-2">
                      <span className="text-xs font-medium text-muted-foreground">Çıkış Sebebi:</span>
                      <Select value={checkoutReason} onValueChange={setCheckoutReason}>
                        <SelectTrigger className="h-8 w-[190px] text-xs">
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          {CHECKOUT_REASONS.map(r => (
                            <SelectItem key={r} value={r}>
                              {r}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </div>
                    <Button
                      size="sm"
                      variant="destructive"
                      disabled={saving}
                      onClick={() => void handleCheckout(activeItems)}
                    >
                      <LogOut className="h-3.5 w-3.5 mr-1.5" />
                      Tümünü Çıkış Yap ({activeItems.length})
                    </Button>
                  </div>
                )}

                <div className="divide-y rounded-lg border">
                  {activeItems.map(item => (
                    <div key={item.id} className="p-3 flex flex-wrap items-center justify-between gap-2">
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <Link
                            href={`/lot-360?lot=${encodeURIComponent(item.lotNumber)}`}
                            className="font-mono font-bold text-sm text-primary hover:underline"
                          >
                            {item.lotNumber}
                          </Link>
                          <Badge variant="secondary" className="text-xs">
                            {item.quantity.toLocaleString('tr-TR')} adet
                          </Badge>
                        </div>
                        <div className="text-xs text-muted-foreground mt-0.5">{item.productName}</div>
                        <div className="text-[11px] text-muted-foreground">
                          Giriş:{' '}
                          {item.placedAt
                            ? format(new Date(item.placedAt), 'dd.MM.yyyy', { locale: tr })
                            : '—'}
                          {item.expiresAt ? ` · SKT: ${item.expiresAt.slice(0, 10)}` : ''}
                          {item.customerName ? ` · ${item.customerName}` : ''}
                        </div>
                      </div>

                      {canManage && (
                        <Button
                          size="sm"
                          variant="outline"
                          className="text-rose-600 hover:text-rose-700"
                          disabled={saving}
                          onClick={() => void handleCheckout([item])}
                        >
                          <LogOut className="h-3.5 w-3.5 mr-1" />
                          Çıkış
                        </Button>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            )}
          </CardContent>
        </Card>
      )}
    </div>
  );
}

export default function WitnessQrTerminalPage() {
  return (
    <React.Suspense
      fallback={
        <div className="flex items-center justify-center py-20 text-muted-foreground gap-2">
          <Loader2 className="h-5 w-5 animate-spin" />
          QR Terminal hazırlanıyor...
        </div>
      }
    >
      <WitnessQrTerminalContent />
    </React.Suspense>
  );
}
