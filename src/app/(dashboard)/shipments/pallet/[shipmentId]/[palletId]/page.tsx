"use client";

import * as React from 'react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { doc, onSnapshot } from 'firebase/firestore';
import {
  ArrowLeft,
  Boxes,
  CheckCircle2,
  Factory,
  Loader2,
  LockKeyhole,
  PackageMinus,
  PackagePlus,
  Pencil,
  Printer,
  ScanLine,
  ShieldCheck,
  TestTube2,
  Warehouse,
  XCircle,
} from 'lucide-react';

import { PalletVisual } from '@/components/shipment-planning/pallet-visual';
import { PalletBoxesDialog } from '@/components/shipment-planning/pallet-boxes-dialog';
import { PalletCardPrintDialog, type PalletCardPrintTarget } from '@/components/shipment-planning/pallet-card-print-dialog';
import { WitnessCollectedCheckbox } from '@/components/shipment-planning/witness-collected-checkbox';
import { CountInput, parseCountInput } from '@/components/shipment-planning/count-input';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Textarea } from '@/components/ui/textarea';
import { useToast } from '@/hooks/use-toast';
import { db } from '@/lib/firebase/config';
import {
  getLotRemainingQuantity,
  getPalletBoxCount,
  getPalletQuantity,
  groupPalletAllocations,
  getPalletWitnessSampleCount,
  getShipmentWitnessLots,
} from '@/lib/shipment-planning';
import { type Shipment, type ShipmentPallet, type ShipmentPalletStatus, useStore } from '@/lib/store';
import { cn } from '@/lib/utils';

const errorMessage = (error: unknown) => error instanceof Error ? error.message : 'Beklenmeyen bir hata oluştu.';

export default function ShipmentPalletQrPage() {
  const params = useParams<{ shipmentId: string; palletId: string }>();
  const shipmentId = Array.isArray(params.shipmentId) ? params.shipmentId[0] : params.shipmentId;
  const palletId = Array.isArray(params.palletId) ? params.palletId[0] : params.palletId;
  const {
    hasPermission,
    allocateShipmentBoxes,
    removeShipmentBoxes,
    updateShipmentPallet,
    updateShipmentPalletStatus,
  } = useStore();
  const { toast } = useToast();
  const [shipment, setShipment] = React.useState<Shipment | null>(null);
  const [token, setToken] = React.useState('');
  const [loading, setLoading] = React.useState(true);
  const [loadError, setLoadError] = React.useState<string | null>(null);
  const [lotId, setLotId] = React.useState('');
  const [boxCount, setBoxCount] = React.useState('1');
  const [quantityPerBox, setQuantityPerBox] = React.useState('');
  const [removeLotId, setRemoveLotId] = React.useState('');
  const [removeCount, setRemoveCount] = React.useState('1');
  const [notes, setNotes] = React.useState('');
  const [qualityNotes, setQualityNotes] = React.useState('');
  const [addBoxesOpen, setAddBoxesOpen] = React.useState(false);
  const [editContentsLotId, setEditContentsLotId] = React.useState<string | null>(null);
  const [palletPrintTarget, setPalletPrintTarget] = React.useState<PalletCardPrintTarget | null>(null);
  const [submitting, setSubmitting] = React.useState<'add' | 'remove' | 'settings' | 'workflow' | null>(null);

  React.useEffect(() => {
    setToken(new URLSearchParams(window.location.search).get('t') || '');
  }, []);

  React.useEffect(() => {
    if (!shipmentId) return;
    const unsubscribe = onSnapshot(doc(db, 'shipments', shipmentId), snapshot => {
      if (!snapshot.exists()) {
        setShipment(null);
        setLoadError('Sevkiyat kaydı bulunamadı.');
      } else {
        setShipment({ id: snapshot.id, ...snapshot.data() } as Shipment);
        setLoadError(null);
      }
      setLoading(false);
    }, error => {
      console.error('Palet QR kaydı okunamadı:', error);
      setLoadError('Palet bilgileri yüklenemedi.');
      setLoading(false);
    });
    return unsubscribe;
  }, [shipmentId]);

  const pallet = shipment?.pallets?.find(item => item.id === palletId) || null;
  const isTokenValid = Boolean(pallet && token && pallet.qrToken === token);
  const canManage = isTokenValid && (hasPermission('edit_shipments') || hasPermission('manage_shipments'));
  const canReview = isTokenValid && hasPermission('review_shipments');
  const canCompleteProduction = isTokenValid && (hasPermission('complete_shipment_production') || hasPermission('manage_shipments'));
  const canDispatchWarehouse = isTokenValid && (hasPermission('dispatch_shipments_to_warehouse') || hasPermission('manage_shipments'));
  const canCompleteExit = isTokenValid && (hasPermission('complete_shipments_exit') || hasPermission('manage_shipments'));
  const grouped = React.useMemo(() => pallet ? groupPalletAllocations(pallet.allocations) : [], [pallet]);
  const sampleCounts = React.useMemo(() => new Map(shipment && pallet ? getShipmentWitnessLots(shipment, pallet).map(row => [row.lotId, row.count]) : []), [shipment, pallet]);
  const selectedLot = shipment?.lots?.find(item => item.id === lotId);
  const remaining = shipment && selectedLot ? getLotRemainingQuantity(shipment, selectedLot) : 0;
  const boxTotal = parseCountInput(boxCount);
  const perBox = parseCountInput(quantityPerBox);
  const allocationTotal = boxTotal * perBox;
  const selectedRemove = grouped.find(item => item.lotId === removeLotId);
  const removeTotal = parseCountInput(removeCount);

  React.useEffect(() => {
    if (!pallet) return;
    setNotes(pallet.notes || '');
  }, [pallet?.id, pallet?.notes]);

  const execute = async (kind: 'add' | 'remove' | 'settings' | 'workflow', operation: () => Promise<void>, success: string) => {
    setSubmitting(kind);
    try {
      await operation();
      toast({ title: success });
    } catch (error) {
      toast({ title: 'İşlem tamamlanamadı', description: errorMessage(error), variant: 'destructive' });
    } finally {
      setSubmitting(null);
    }
  };

  const workflowStatus: ShipmentPalletStatus = pallet?.workflowStatus || 'Hazırlanıyor';

  if (loading) {
    return <div className="flex min-h-[55vh] items-center justify-center"><Loader2 className="h-8 w-8 animate-spin text-primary" /></div>;
  }

  if (loadError || !shipment || !pallet) {
    return <MessageCard title="Palet bulunamadı" text={loadError || 'Bu sevkiyatta ilgili palet bulunmuyor.'} />;
  }

  if (!isTokenValid) {
    return <MessageCard title="QR kod doğrulanamadı" text="Bağlantı eksik, geçersiz veya bu palete ait değil. Paletin güncel QR kodunu yeniden okutun." />;
  }

  return (
    <div className="mx-auto w-full max-w-5xl space-y-3 px-1 pb-8 sm:space-y-5 sm:px-0">
      <PalletCardPrintDialog target={palletPrintTarget} onClose={() => setPalletPrintTarget(null)} />
      <PalletBoxesDialog shipment={shipment} pallet={pallet} open={addBoxesOpen} onOpenChange={setAddBoxesOpen} />
      <PalletBoxesDialog shipment={shipment} pallet={pallet} editLotId={editContentsLotId || undefined} open={!!editContentsLotId} onOpenChange={open => !open && setEditContentsLotId(null)} />
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="flex items-center gap-1.5 text-xs font-semibold text-primary"><ScanLine className="h-4 w-4" />Palet QR İşlemleri</div>
          <div className="mt-1 flex flex-wrap items-center gap-2"><h1 className="truncate text-xl font-bold sm:text-3xl">{pallet.name}</h1><span className={cn('rounded-full px-2 py-1 text-[10px] font-semibold sm:text-xs', workflowStatusClass(workflowStatus))}>{workflowStatus}</span></div>
          <p className="truncate font-mono text-xs text-muted-foreground">{pallet.code} · İE {shipment.workOrderNumber}</p>
        </div>
        <Button asChild variant="outline" size="sm" className="shrink-0"><Link href="/shipments"><ArrowLeft className="mr-1 h-4 w-4" />Geri</Link></Button>
      </div>
      <Button variant="outline" className="w-full sm:w-auto" onClick={() => setPalletPrintTarget({ shipment, pallets: [pallet], marking: shipment.workOrderMarking || '' })}>
        <Printer className="mr-2 h-4 w-4" />Palet Tanıtım Kartı
      </Button>

      <div className="grid gap-3 lg:grid-cols-[minmax(0,1.1fr)_minmax(330px,.9fr)] lg:gap-5">
        <div className="space-y-3 sm:space-y-5">
          <Card className="overflow-hidden">
            <CardHeader className="border-b bg-muted/20 p-3 sm:p-4">
              <div className="flex items-center justify-between gap-3">
                <CardTitle className="truncate text-base">{shipment.productName || shipment.product}</CardTitle>
                <span className="shrink-0 rounded-full bg-primary/10 px-2.5 py-1 text-xs font-semibold text-primary">{grouped.length} lot</span>
              </div>
            </CardHeader>
            <CardContent className="space-y-3 p-3 sm:p-4">
              <PalletVisual pallet={pallet} />
              <div className="grid grid-cols-3 gap-2">
                <Metric label="Koli" value={getPalletBoxCount(pallet)} icon={<Boxes />} />
                <Metric label="Adet" value={getPalletQuantity(pallet)} icon={<PackagePlus />} />
                <Metric label="Şahit Numune" value={getPalletWitnessSampleCount(shipment, pallet)} icon={<TestTube2 />} />
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="p-3 pb-2 sm:p-4 sm:pb-2"><CardTitle className="text-base">Palet İçeriği</CardTitle></CardHeader>
            <CardContent className="space-y-2 p-3 pt-0 sm:p-4 sm:pt-0">
              {grouped.length ? grouped.map(item => (
                <div key={item.lotId} className="grid grid-cols-[minmax(0,1fr)_auto] gap-3 rounded-xl border bg-muted/20 p-3">
                  <div className="min-w-0"><div className="truncate font-mono text-sm font-bold">{item.lotNumber}</div><div className="truncate text-xs text-muted-foreground">{item.productName}</div><WitnessCollectedCheckbox shipmentId={shipment.id} palletId={pallet.id} lotId={item.lotId} lotNumber={item.lotNumber} checked={pallet.witnessSamplesCollectedByLot?.[item.lotId] === true} canEdit={canManage} /></div>
                  <div className="text-right"><div className="text-sm font-bold">{item.boxCount} koli</div><div className="text-xs text-muted-foreground">{item.quantity.toLocaleString('tr-TR')} adet</div><div className="text-xs font-semibold text-violet-700">{(sampleCounts.get(item.lotId) ?? 0).toLocaleString('tr-TR')} şahit numune</div></div>
                  {canManage && <Button variant="outline" size="sm" className="col-span-2 h-10" disabled={submitting !== null} onClick={() => setEditContentsLotId(item.lotId)}><Pencil className="mr-2 h-4 w-4" />Lot / Koli Düzenle</Button>}
                </div>
              )) : <div className="rounded-xl border border-dashed p-6 text-center text-sm text-muted-foreground">Bu palete henüz koli yerleştirilmedi.</div>}
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="p-3 pb-2 sm:p-4 sm:pb-2"><CardTitle className="text-base">Palet İşlem Durumu</CardTitle></CardHeader>
            <CardContent className="space-y-3 p-3 pt-0 sm:p-4 sm:pt-0">
              <MobileWorkflowTracker status={workflowStatus} />
              {pallet.qualityNotes && <div className={cn('rounded-lg border p-2 text-xs', workflowStatus === 'Kalite Reddedildi' ? 'border-red-200 bg-red-50 text-red-800' : 'bg-muted/30 text-muted-foreground')}><strong>Kalite notu:</strong> {pallet.qualityNotes}</div>}
              {workflowStatus === 'Hazırlanıyor' && canCompleteProduction && <Button className="w-full" disabled={!pallet.allocations.length || submitting !== null} onClick={() => execute('workflow', () => updateShipmentPalletStatus(shipment.id, pallet.id, 'Üretim Tamamlandı'), 'Palet kalite kontrolüne gönderildi')}><CheckCircle2 className="mr-2 h-4 w-4" />Üretimi Tamamla</Button>}
              {workflowStatus === 'Kalite Reddedildi' && canCompleteProduction && <Button className="w-full" disabled={submitting !== null} onClick={() => execute('workflow', () => updateShipmentPalletStatus(shipment.id, pallet.id, 'Üretim Tamamlandı'), 'Palet yeniden kalite kontrolüne gönderildi')}><CheckCircle2 className="mr-2 h-4 w-4" />Düzeltme Sonrası Kaliteye Gönder</Button>}
              {workflowStatus === 'Üretim Tamamlandı' && canReview && <div className="space-y-2"><Field label="Kalite kontrol notu"><Textarea rows={3} value={qualityNotes} onChange={event => setQualityNotes(event.target.value)} placeholder="Onay için isteğe bağlı, red için zorunlu" /></Field><div className="grid grid-cols-2 gap-2"><Button disabled={submitting !== null} onClick={() => execute('workflow', () => updateShipmentPalletStatus(shipment.id, pallet.id, 'Kalite Onaylandı', qualityNotes), 'Kalite kontrolü onaylandı')}><ShieldCheck className="mr-2 h-4 w-4" />Onayla</Button><Button variant="destructive" disabled={submitting !== null || !qualityNotes.trim()} onClick={() => execute('workflow', () => updateShipmentPalletStatus(shipment.id, pallet.id, 'Kalite Reddedildi', qualityNotes), 'Kalite reddi kaydedildi')}><XCircle className="mr-2 h-4 w-4" />Reddet</Button></div></div>}
              {workflowStatus === 'Kalite Onaylandı' && canDispatchWarehouse && <Button className="w-full" disabled={submitting !== null} onClick={() => execute('workflow', () => updateShipmentPalletStatus(shipment.id, pallet.id, 'Depoya Sevk Edildi'), 'Palet depoya sevk edildi')}><Warehouse className="mr-2 h-4 w-4" />Depoya Sevk Et</Button>}
              {workflowStatus === 'Depoya Sevk Edildi' && canCompleteExit && <Button className="w-full" disabled={submitting !== null} onClick={() => execute('workflow', () => updateShipmentPalletStatus(shipment.id, pallet.id, 'Fabrikadan Çıkış Yapıldı'), 'Fabrika çıkışı tamamlandı')}><Factory className="mr-2 h-4 w-4" />Fabrika Çıkışını Tamamla</Button>}
              {workflowStatus === 'Fabrikadan Çıkış Yapıldı' && <div className="flex items-center justify-center rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-sm font-semibold text-emerald-800"><CheckCircle2 className="mr-2 h-4 w-4" />Sevkiyat tamamlandı</div>}
            </CardContent>
          </Card>
        </div>

        <div className="space-y-3 sm:space-y-5">
          {!canManage && <div className="flex items-start gap-2 rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900"><LockKeyhole className="mt-0.5 h-4 w-4 shrink-0" />Paleti görüntüleyebilirsiniz; değişiklik için sevkiyat yönetme yetkisi gerekir.</div>}

          <Card className={cn(!canManage && 'opacity-70')}>
            <CardHeader className="p-3 pb-2 sm:p-4 sm:pb-2"><CardTitle className="flex items-center gap-2 text-base"><PackagePlus className="h-4 w-4" />Koli Ekle</CardTitle></CardHeader>
            <CardContent className="space-y-3 p-3 pt-0 sm:p-4 sm:pt-0">
              <Button className="h-12 w-full" disabled={!canManage || submitting !== null} onClick={() => setAddBoxesOpen(true)}><PackagePlus className="mr-2 h-4 w-4" />Doğrudan Ürün Ekle</Button>
              <Field label="Lot"><Select disabled={!canManage} value={lotId} onValueChange={setLotId}><SelectTrigger><SelectValue placeholder="Lot seçin" /></SelectTrigger><SelectContent>{(shipment.lots || []).map(lot => <SelectItem key={lot.id} value={lot.id} disabled={getLotRemainingQuantity(shipment, lot) <= 0}>{lot.lotNumber} · kalan {getLotRemainingQuantity(shipment, lot).toLocaleString('tr-TR')}</SelectItem>)}</SelectContent></Select></Field>
              <div className="grid grid-cols-2 gap-3"><Field label="Koli sayısı"><CountInput disabled={!canManage} value={boxCount} onValueChange={setBoxCount} placeholder="Örn. 10" /></Field><Field label="1 kolideki adet"><CountInput disabled={!canManage} value={quantityPerBox} onValueChange={setQuantityPerBox} placeholder="500 / 1.000" /></Field></div>
              <div className="grid grid-cols-2 gap-2"><Button type="button" size="sm" disabled={!canManage} variant={perBox === 500 ? 'default' : 'outline'} onClick={() => setQuantityPerBox('500')}>500 adet</Button><Button type="button" size="sm" disabled={!canManage} variant={perBox === 1000 ? 'default' : 'outline'} onClick={() => setQuantityPerBox('1000')}>1.000 adet</Button></div>
              <div className={cn('rounded-lg bg-muted px-3 py-2 text-xs', allocationTotal > remaining && 'bg-red-50 text-red-700')}><div className="flex justify-between"><span>{boxTotal.toLocaleString('tr-TR')} × {perBox.toLocaleString('tr-TR')}</span><strong>{allocationTotal.toLocaleString('tr-TR')} adet</strong></div><div className="mt-1 flex justify-between text-muted-foreground"><span>Lot kalan</span><span>{remaining.toLocaleString('tr-TR')} adet</span></div>{lotId && allocationTotal > remaining && <p className="mt-2 border-t border-red-200 pt-2 font-medium">Lotun kalan miktarı bu işlem için yetersiz.</p>}</div>
              <Button className="w-full" disabled={!canManage || submitting !== null || !lotId || allocationTotal <= 0 || allocationTotal > remaining} onClick={() => execute('add', () => allocateShipmentBoxes(shipment.id, pallet.id, lotId, boxTotal, perBox), 'Koliler palete eklendi')}>
                {submitting === 'add' ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <PackagePlus className="mr-2 h-4 w-4" />}Palete Yerleştir · {allocationTotal.toLocaleString('tr-TR')} adet
              </Button>
            </CardContent>
          </Card>

          <Card className={cn(!canManage && 'opacity-70')}>
            <CardHeader className="p-3 pb-2 sm:p-4 sm:pb-2"><CardTitle className="flex items-center gap-2 text-base"><PackageMinus className="h-4 w-4" />Koli Çıkar</CardTitle></CardHeader>
            <CardContent className="space-y-3 p-3 pt-0 sm:p-4 sm:pt-0">
              <Field label="Lot"><Select disabled={!canManage} value={removeLotId} onValueChange={setRemoveLotId}><SelectTrigger><SelectValue placeholder="Paletteki lotu seçin" /></SelectTrigger><SelectContent>{grouped.map(item => <SelectItem key={item.lotId} value={item.lotId}>{item.lotNumber} · {item.boxCount} koli</SelectItem>)}</SelectContent></Select></Field>
              <Field label="Çıkarılacak koli"><CountInput disabled={!canManage} value={removeCount} onValueChange={setRemoveCount} /></Field>
              <Button className="w-full" variant="outline" disabled={!canManage || submitting !== null || !removeLotId || removeTotal <= 0 || removeTotal > (selectedRemove?.boxCount || 0)} onClick={() => execute('remove', () => removeShipmentBoxes(shipment.id, pallet.id, removeLotId, removeTotal), 'Koliler paletten çıkarıldı')}>
                {submitting === 'remove' ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <PackageMinus className="mr-2 h-4 w-4" />}Kolileri Çıkar
              </Button>
            </CardContent>
          </Card>

          <Card className={cn(!canManage && 'opacity-70')}>
            <CardHeader className="p-3 pb-2 sm:p-4 sm:pb-2"><CardTitle className="text-base">Palet Notu</CardTitle></CardHeader>
            <CardContent className="space-y-3 p-3 pt-0 sm:p-4 sm:pt-0">
              <Textarea disabled={!canManage} rows={3} value={notes} onChange={event => setNotes(event.target.value)} placeholder="Palet için not ekleyin" />
              <Button className="w-full" disabled={!canManage || submitting !== null} onClick={() => execute('settings', () => updateShipmentPallet(shipment.id, pallet.id, { witnessSampleCount: pallet.witnessSampleCount, notes }), 'Palet notu kaydedildi')}>
                Palet Notunu Kaydet
              </Button>
              <p className="text-[11px] text-muted-foreground">Şahit numune adetlerini Sevkiyatlar → Palet bilgileri bölümünden düzenleyin.</p>
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return <div className="space-y-1.5"><Label className="text-xs">{label}</Label>{children}</div>;
}

function Metric({ label, value, icon }: { label: string; value: number; icon: React.ReactNode }) {
  return <div className="rounded-xl bg-muted/60 p-2 text-center"><div className="mx-auto flex h-6 w-6 items-center justify-center text-primary [&>svg]:h-4 [&>svg]:w-4">{icon}</div><div className="mt-1 text-sm font-bold sm:text-base">{value.toLocaleString('tr-TR')}</div><div className="text-[10px] text-muted-foreground">{label}</div></div>;
}

function workflowStatusClass(status: ShipmentPalletStatus) {
  if (status === 'Kalite Reddedildi') return 'bg-red-100 text-red-800';
  if (status === 'Fabrikadan Çıkış Yapıldı') return 'bg-violet-100 text-violet-800';
  if (status === 'Depoya Sevk Edildi') return 'bg-amber-100 text-amber-800';
  if (status === 'Kalite Onaylandı') return 'bg-emerald-100 text-emerald-800';
  if (status === 'Üretim Tamamlandı') return 'bg-blue-100 text-blue-800';
  return 'bg-slate-100 text-slate-700';
}

function MobileWorkflowTracker({ status }: { status: ShipmentPalletStatus }) {
  const stages: Array<{ status: ShipmentPalletStatus; label: string }> = [
    { status: 'Üretim Tamamlandı', label: 'Üretim' },
    { status: 'Kalite Onaylandı', label: 'Kalite' },
    { status: 'Depoya Sevk Edildi', label: 'Depo' },
    { status: 'Fabrikadan Çıkış Yapıldı', label: 'Çıkış' },
  ];
  const currentIndex = status === 'Kalite Reddedildi' ? 0 : stages.findIndex(step => step.status === status);
  return <div className="grid grid-cols-4 gap-1">{stages.map((step, index) => <div key={step.status}><div className={cn('h-1.5 rounded-full bg-muted', currentIndex >= index && 'bg-primary', status === 'Kalite Reddedildi' && index === 1 && 'bg-red-500')} /><div className={cn('mt-1 text-center text-[10px] text-muted-foreground', currentIndex >= index && 'font-semibold text-foreground')}>{step.label}</div></div>)}</div>;
}

function MessageCard({ title, text }: { title: string; text: string }) {
  return <div className="mx-auto max-w-lg py-8"><Card><CardContent className="p-6 text-center"><LockKeyhole className="mx-auto h-10 w-10 text-amber-600" /><h1 className="mt-3 text-xl font-bold">{title}</h1><p className="mt-2 text-sm text-muted-foreground">{text}</p><Button asChild variant="outline" className="mt-5"><Link href="/shipments"><ArrowLeft className="mr-2 h-4 w-4" />Sevkiyatlara dön</Link></Button></CardContent></Card></div>;
}
