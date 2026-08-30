"use client"

import * as React from 'react';
import QRCode from 'qrcode';
import { renderToStaticMarkup } from 'react-dom/server';
import {
  Boxes,
  CheckCircle2,
  ChevronRight,
  CircleGauge,
  ClipboardList,
  FileText,
  History,
  Layers3,
  Loader2,
  MoreHorizontal,
  Package,
  PackageMinus,
  PackagePlus,
  Plus,
  Printer,
  QrCode,
  Settings2,
  TestTube2,
  Trash2,
  Truck,
  Warehouse,
} from 'lucide-react';

import {
  useStore,
  type Shipment,
  type ShipmentLot,
  type ShipmentPallet,
  type WorkOrder,
} from '@/lib/store';
import {
  getLotAllocatedBoxes,
  getLotAllocatedQuantity,
  getLotRemainingQuantity,
  getPalletBoxCount,
  getPalletQuantity,
  getShipmentPlanningTotals,
  groupPalletAllocations,
} from '@/lib/shipment-planning';
import { PalletVisual } from '@/components/shipment-planning/pallet-visual';
import { CountInput, parseCountInput } from '@/components/shipment-planning/count-input';
import { useToast } from '@/hooks/use-toast';
import { cn } from '@/lib/utils';
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from '@/components/ui/alert-dialog';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuSeparator, DropdownMenuTrigger } from '@/components/ui/dropdown-menu';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Progress } from '@/components/ui/progress';
import { ScrollArea } from '@/components/ui/scroll-area';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Textarea } from '@/components/ui/textarea';

const shipmentStatuses: Shipment['status'][] = ['Hazırlanıyor', 'Tamamlandı', 'Sevk Edildi', 'Onay Bekliyor', 'Onaylandı', 'Reddedildi'];

const messageOf = (error: unknown) => error instanceof Error ? error.message : 'İşlem sırasında beklenmeyen bir hata oluştu.';
const getShipmentMarking = (shipment: Shipment, workOrders: WorkOrder[]) => (
  shipment.workOrderMarking ||
  workOrders.find(order => order.id === shipment.workOrderId || order.id_custom === shipment.workOrderNumber)?.markalama ||
  ''
);

function statusClass(status: Shipment['status']) {
  return cn(
    'border-0',
    status === 'Hazırlanıyor' && 'bg-blue-100 text-blue-800 hover:bg-blue-100',
    status === 'Tamamlandı' && 'bg-emerald-100 text-emerald-800 hover:bg-emerald-100',
    status === 'Sevk Edildi' && 'bg-violet-100 text-violet-800 hover:bg-violet-100',
    status === 'Onaylandı' && 'bg-green-100 text-green-800 hover:bg-green-100',
    status === 'Reddedildi' && 'bg-red-100 text-red-800 hover:bg-red-100',
    !['Hazırlanıyor', 'Tamamlandı', 'Sevk Edildi', 'Onaylandı', 'Reddedildi'].includes(status) && 'bg-amber-100 text-amber-800 hover:bg-amber-100',
  );
}

export default function ShipmentsPage() {
  const {
    shipments,
    workOrders,
    dataLoaded,
    fetchAndSetShipments,
    fetchWorkOrders,
    addShipment,
    updateShipment,
    reviewShipment,
    deleteShipment,
    initializeShipmentPalletPlan,
    addShipmentLot,
    deleteShipmentLot,
    addShipmentPallet,
    deleteShipmentPallet,
    updateShipmentPallet,
    allocateShipmentBoxes,
    removeShipmentBoxes,
    hasPermission,
  } = useStore();
  const { toast } = useToast();
  const [selectedId, setSelectedId] = React.useState<string | null>(null);
  const [createOpen, setCreateOpen] = React.useState(false);
  const [lotOpen, setLotOpen] = React.useState(false);
  const [allocationPallet, setAllocationPallet] = React.useState<ShipmentPallet | null>(null);
  const [removePallet, setRemovePallet] = React.useState<ShipmentPallet | null>(null);
  const [settingsPallet, setSettingsPallet] = React.useState<ShipmentPallet | null>(null);
  const [qrPallet, setQrPallet] = React.useState<ShipmentPallet | null>(null);
  const [qrDataUrl, setQrDataUrl] = React.useState('');
  const [deleteTarget, setDeleteTarget] = React.useState<{ type: 'shipment' | 'pallet' | 'lot'; id: string; label: string } | null>(null);

  React.useEffect(() => {
    let unsubscribe: undefined | (() => void);
    fetchAndSetShipments().then(value => { if (typeof value === 'function') unsubscribe = value; });
    fetchWorkOrders(undefined, 300);
    return () => unsubscribe?.();
  }, [fetchAndSetShipments, fetchWorkOrders]);

  const orderedShipments = React.useMemo(() => [...shipments].sort((a, b) => b.submissionTimestamp.localeCompare(a.submissionTimestamp)), [shipments]);
  React.useEffect(() => {
    if (!selectedId && orderedShipments.length) setSelectedId(orderedShipments[0].id);
    if (selectedId && !orderedShipments.some(item => item.id === selectedId)) setSelectedId(orderedShipments[0]?.id || null);
  }, [orderedShipments, selectedId]);

  const selected = orderedShipments.find(item => item.id === selectedId) || null;
  const canManage = hasPermission('manage_shipments');
  const canReview = hasPermission('review_shipments');
  const overall = React.useMemo(() => orderedShipments.reduce((result, shipment) => {
    const totals = getShipmentPlanningTotals(shipment);
    result.pallets += shipment.pallets?.length || shipment.palletCount || 0;
    result.boxes += totals.boxCount;
    result.samples += totals.witnessSampleCount;
    return result;
  }, { pallets: 0, boxes: 0, samples: 0 }), [orderedShipments]);

  const run = async (operation: () => Promise<void>, success: string) => {
    try {
      await operation();
      toast({ title: success });
    } catch (error) {
      toast({ title: 'İşlem tamamlanamadı', description: messageOf(error), variant: 'destructive' });
      throw error;
    }
  };

  const openQr = async (pallet: ShipmentPallet) => {
    if (!selected) return;
    const url = `${window.location.origin}/shipments/pallet/${encodeURIComponent(selected.id)}/${encodeURIComponent(pallet.id)}?t=${encodeURIComponent(pallet.qrToken)}`;
    try {
      const qr = await QRCode.toDataURL(url, { errorCorrectionLevel: 'M', margin: 2, width: 1000 });
      setQrDataUrl(qr);
      setQrPallet(pallet);
    } catch (error) {
      toast({ title: 'QR kod oluşturulamadı', description: messageOf(error), variant: 'destructive' });
    }
  };

  const printPallet = async (pallet: ShipmentPallet) => {
    if (!selected) return;
    const marking = getShipmentMarking(selected, workOrders);
    const printWindow = window.open('', '_blank', 'width=980,height=900');
    if (!printWindow) {
      toast({ title: 'Yazdırma penceresi açılamadı', variant: 'destructive' });
      return;
    }
    try {
      const url = `${window.location.origin}/shipments/pallet/${encodeURIComponent(selected.id)}/${encodeURIComponent(pallet.id)}?t=${encodeURIComponent(pallet.qrToken)}`;
      const qr = await QRCode.toDataURL(url, { errorCorrectionLevel: 'M', margin: 2, width: 1000 });
      const markup = renderToStaticMarkup(<PalletIntroductionCard shipment={selected} pallet={pallet} qrDataUrl={qr} marking={marking} />);
      const stylesheets = Array.from(document.querySelectorAll('link[rel="stylesheet"], style')).map(node => node.outerHTML).join('');
      printWindow.document.write(`<!doctype html><html><head><title>${pallet.code}</title>${stylesheets}<style>@page{size:A4;margin:10mm}body{margin:0;background:#fff;-webkit-print-color-adjust:exact;print-color-adjust:exact}</style></head><body>${markup}<script>window.onload=()=>{window.print();window.onafterprint=()=>window.close()}<\/script></body></html>`);
      printWindow.document.close();
    } catch (error) {
      printWindow.close();
      toast({ title: 'Tanıtım kartı oluşturulamadı', description: messageOf(error), variant: 'destructive' });
    }
  };

  const printPalletQr = async (pallet: ShipmentPallet) => {
    if (!selected) return;
    const marking = getShipmentMarking(selected, workOrders);
    const printWindow = window.open('', '_blank', 'width=760,height=840');
    if (!printWindow) {
      toast({ title: 'Yazdırma penceresi açılamadı', variant: 'destructive' });
      return;
    }
    try {
      const url = `${window.location.origin}/shipments/pallet/${encodeURIComponent(selected.id)}/${encodeURIComponent(pallet.id)}?t=${encodeURIComponent(pallet.qrToken)}`;
      const qr = await QRCode.toDataURL(url, { errorCorrectionLevel: 'M', margin: 1, width: 1200 });
      const markup = renderToStaticMarkup(<PalletQrPrint shipment={selected} pallet={pallet} qrDataUrl={qr} marking={marking} />);
      const stylesheets = Array.from(document.querySelectorAll('link[rel="stylesheet"], style')).map(node => node.outerHTML).join('');
      printWindow.document.write(`<!doctype html><html><head><title>${pallet.code} QR</title>${stylesheets}<style>@page{size:auto;margin:7mm}html,body{margin:0;background:#fff;-webkit-print-color-adjust:exact;print-color-adjust:exact}.qr-print-page{min-height:calc(100vh - 14mm);display:flex;align-items:center;justify-content:center;page-break-inside:avoid}</style></head><body>${markup}<script>window.onload=()=>{window.print();window.onafterprint=()=>window.close()}<\/script></body></html>`);
      printWindow.document.close();
    } catch (error) {
      printWindow.close();
      toast({ title: 'QR çıktısı oluşturulamadı', description: messageOf(error), variant: 'destructive' });
    }
  };

  if (!dataLoaded.shipments) {
    return <div className="flex min-h-[55vh] items-center justify-center"><Loader2 className="h-8 w-8 animate-spin text-primary" /></div>;
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 xl:flex-row xl:items-end xl:justify-between">
        <div>
          <h1 className="text-3xl font-bold tracking-tight">Sevkiyat ve Palet Planlama</h1>
          <p className="mt-1 text-muted-foreground">İş emrindeki lotları paletlere ve kolilere dağıtın, QR ile sahada güncelleyin.</p>
        </div>
        {canManage && <Button size="lg" onClick={() => setCreateOpen(true)}><Plus className="mr-2 h-5 w-5" />Yeni Sevkiyat Planı</Button>}
      </div>

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <SummaryCard icon={<Truck />} label="Sevkiyat planı" value={orderedShipments.length.toLocaleString('tr-TR')} tone="blue" />
        <SummaryCard icon={<Layers3 />} label="Toplam palet" value={overall.pallets.toLocaleString('tr-TR')} tone="violet" />
        <SummaryCard icon={<Boxes />} label="Yerleştirilen koli" value={overall.boxes.toLocaleString('tr-TR')} tone="amber" />
        <SummaryCard icon={<TestTube2 />} label="Şahit numune" value={overall.samples.toLocaleString('tr-TR')} tone="emerald" />
      </div>

      <div className="grid min-h-[680px] gap-5 xl:grid-cols-[330px_minmax(0,1fr)]">
        <Card className="overflow-hidden">
          <CardHeader className="border-b bg-muted/20 p-4"><CardTitle className="text-base">İş Emirleri ve Sevkiyatlar</CardTitle></CardHeader>
          <ScrollArea className="h-[680px]">
            <div className="space-y-2 p-3">
              {orderedShipments.length === 0 && <EmptyState icon={<Truck />} title="Sevkiyat planı bulunmuyor" text="Yeni bir iş emri seçerek ilk planı oluşturun." />}
              {orderedShipments.map(shipment => {
                const totals = getShipmentPlanningTotals(shipment);
                return (
                  <button key={shipment.id} type="button" onClick={() => setSelectedId(shipment.id)} className={cn('w-full rounded-xl border p-3 text-left transition hover:border-primary/50 hover:bg-muted/30', selectedId === shipment.id && 'border-primary bg-primary/5 shadow-sm')}>
                    <div className="flex items-start justify-between gap-2"><div><div className="font-mono text-xs font-semibold text-primary">İE {shipment.workOrderNumber}</div><div className="mt-1 line-clamp-1 font-semibold">{shipment.productName || shipment.product || 'Ürün belirtilmedi'}</div></div><ChevronRight className="mt-1 h-4 w-4 shrink-0 text-muted-foreground" /></div>
                    <div className="mt-2 line-clamp-1 text-xs text-muted-foreground">{shipment.customerName}</div>
                    <div className="mt-3 flex items-center justify-between text-[11px] text-muted-foreground"><span>{shipment.pallets?.length || shipment.palletCount || 0} palet · {totals.boxCount} koli</span><Badge className={cn('h-5 px-1.5 text-[10px]', statusClass(shipment.status))}>{shipment.status}</Badge></div>
                    <Progress value={totals.completionRate} className="mt-2 h-1.5" />
                  </button>
                );
              })}
            </div>
          </ScrollArea>
        </Card>

        {!selected ? (
          <Card className="flex items-center justify-center"><EmptyState icon={<Warehouse />} title="Bir sevkiyat seçin" text="Palet çalışma alanı burada açılacaktır." /></Card>
        ) : selected.schemaVersion !== 2 || !selected.pallets ? (
          <LegacyShipmentCard shipment={selected} canManage={canManage} onInitialize={() => run(() => initializeShipmentPalletPlan(selected.id), 'Palet planı başlatıldı')} />
        ) : (
          <ShipmentWorkspace
            shipment={selected}
            canManage={canManage}
            canReview={canReview}
            onStatus={status => run(() => reviewShipment(selected.id, status, `Durum ${status} olarak güncellendi.`), 'Sevkiyat durumu güncellendi')}
            onEdit={updates => run(() => updateShipment(selected.id, updates), 'Sevkiyat bilgileri güncellendi')}
            onDelete={() => setDeleteTarget({ type: 'shipment', id: selected.id, label: `İE ${selected.workOrderNumber} sevkiyat planı` })}
            onAddLot={() => setLotOpen(true)}
            onDeleteLot={lot => setDeleteTarget({ type: 'lot', id: lot.id, label: `${lot.lotNumber} lotu` })}
            onAddPallet={() => run(() => addShipmentPallet(selected.id), 'Yeni palet eklendi')}
            onDeletePallet={pallet => setDeleteTarget({ type: 'pallet', id: pallet.id, label: pallet.name })}
            onAllocate={setAllocationPallet}
            onRemoveBoxes={setRemovePallet}
            onSettings={setSettingsPallet}
            onQr={openQr}
            onPrintQr={printPalletQr}
            onPrintCard={printPallet}
          />
        )}
      </div>

      <CreateShipmentDialog open={createOpen} onOpenChange={setCreateOpen} workOrders={workOrders} onSave={async data => {
        let createdId = '';
        await run(async () => { createdId = await addShipment(data as Parameters<typeof addShipment>[0]); }, 'Sevkiyat planı oluşturuldu');
        setSelectedId(createdId);
        setCreateOpen(false);
      }} />
      <LotDialog open={lotOpen} onOpenChange={setLotOpen} productName={selected?.productName || selected?.product || ''} onSave={async data => {
        if (!selected) return;
        await run(() => addShipmentLot(selected.id, data), 'Lot sevkiyat planına eklendi');
        setLotOpen(false);
      }} />
      <AllocationDialog shipment={selected} pallet={allocationPallet} open={!!allocationPallet} onOpenChange={open => !open && setAllocationPallet(null)} onSave={async (lotId, boxCount, quantityPerBox) => {
        if (!selected || !allocationPallet) return;
        await run(() => allocateShipmentBoxes(selected.id, allocationPallet.id, lotId, boxCount, quantityPerBox), 'Koliler palete yerleştirildi');
        setAllocationPallet(null);
      }} />
      <RemoveBoxesDialog pallet={removePallet} open={!!removePallet} onOpenChange={open => !open && setRemovePallet(null)} onSave={async (lotId, boxCount) => {
        if (!selected || !removePallet) return;
        await run(() => removeShipmentBoxes(selected.id, removePallet.id, lotId, boxCount), 'Koliler paletten çıkarıldı');
        setRemovePallet(null);
      }} />
      <PalletSettingsDialog pallet={settingsPallet} open={!!settingsPallet} onOpenChange={open => !open && setSettingsPallet(null)} onSave={async values => {
        if (!selected || !settingsPallet) return;
        await run(() => updateShipmentPallet(selected.id, settingsPallet.id, values), 'Palet bilgileri güncellendi');
        setSettingsPallet(null);
      }} />
      <QrDialog shipment={selected} pallet={qrPallet} dataUrl={qrDataUrl} marking={selected ? getShipmentMarking(selected, workOrders) : ''} open={!!qrPallet} onOpenChange={open => !open && setQrPallet(null)} onPrintQr={() => qrPallet && printPalletQr(qrPallet)} onPrintCard={() => qrPallet && printPallet(qrPallet)} />

      <AlertDialog open={!!deleteTarget} onOpenChange={open => !open && setDeleteTarget(null)}>
        <AlertDialogContent>
          <AlertDialogHeader><AlertDialogTitle>{deleteTarget?.label} kaldırılsın mı?</AlertDialogTitle><AlertDialogDescription>Bu işlem ilgili plan içeriğini güncelleyecektir. Palet kaldırılırsa üzerindeki koliler tekrar dağıtılabilir lot miktarına döner.</AlertDialogDescription></AlertDialogHeader>
          <AlertDialogFooter><AlertDialogCancel>Vazgeç</AlertDialogCancel><AlertDialogAction className="bg-destructive text-destructive-foreground hover:bg-destructive/90" onClick={async event => {
            event.preventDefault();
            if (!selected || !deleteTarget) return;
            const operation = deleteTarget.type === 'shipment'
              ? () => deleteShipment(deleteTarget.id)
              : deleteTarget.type === 'pallet'
                ? () => deleteShipmentPallet(selected.id, deleteTarget.id)
                : () => deleteShipmentLot(selected.id, deleteTarget.id);
            await run(operation, 'Kayıt kaldırıldı');
            setDeleteTarget(null);
          }}>Kaldır</AlertDialogAction></AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}

function ShipmentWorkspace({ shipment, canManage, canReview, onStatus, onEdit, onDelete, onAddLot, onDeleteLot, onAddPallet, onDeletePallet, onAllocate, onRemoveBoxes, onSettings, onQr, onPrintQr, onPrintCard }: {
  shipment: Shipment;
  canManage: boolean;
  canReview: boolean;
  onStatus: (status: Shipment['status']) => void;
  onEdit: (updates: Partial<Shipment>) => Promise<void>;
  onDelete: () => void;
  onAddLot: () => void;
  onDeleteLot: (lot: ShipmentLot) => void;
  onAddPallet: () => void;
  onDeletePallet: (pallet: ShipmentPallet) => void;
  onAllocate: (pallet: ShipmentPallet) => void;
  onRemoveBoxes: (pallet: ShipmentPallet) => void;
  onSettings: (pallet: ShipmentPallet) => void;
  onQr: (pallet: ShipmentPallet) => void;
  onPrintQr: (pallet: ShipmentPallet) => void;
  onPrintCard: (pallet: ShipmentPallet) => void;
}) {
  const totals = getShipmentPlanningTotals(shipment);
  return (
    <div className="min-w-0 space-y-5">
      <Card className="overflow-hidden">
        <div className="h-1 bg-gradient-to-r from-primary via-blue-500 to-cyan-400" />
        <CardContent className="p-5">
          <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
            <div className="min-w-0"><div className="flex flex-wrap items-center gap-2"><span className="font-mono text-sm font-semibold text-primary">İş Emri {shipment.workOrderNumber}</span><Badge className={statusClass(shipment.status)}>{shipment.status}</Badge></div><h2 className="mt-2 text-2xl font-bold">{shipment.productName || shipment.product || 'Ürün belirtilmedi'}</h2><p className="mt-1 text-sm text-muted-foreground">{shipment.customerName} · {shipment.operatorName} tarafından oluşturuldu</p></div>
            <div className="flex flex-wrap gap-2">
              {canReview && <DropdownMenu><DropdownMenuTrigger asChild><Button variant="outline"><CheckCircle2 className="mr-2 h-4 w-4" />Durum</Button></DropdownMenuTrigger><DropdownMenuContent align="end">{shipmentStatuses.map(status => <DropdownMenuItem key={status} onSelect={() => onStatus(status)}>{status}</DropdownMenuItem>)}</DropdownMenuContent></DropdownMenu>}
              {canManage && <ShipmentEditDialog shipment={shipment} onSave={onEdit} />}
              {canManage && <DropdownMenu><DropdownMenuTrigger asChild><Button variant="outline" size="icon"><MoreHorizontal className="h-4 w-4" /></Button></DropdownMenuTrigger><DropdownMenuContent align="end"><DropdownMenuLabel>Plan İşlemleri</DropdownMenuLabel><DropdownMenuSeparator /><DropdownMenuItem className="text-destructive" onSelect={onDelete}><Trash2 className="mr-2 h-4 w-4" />Sevkiyat planını sil</DropdownMenuItem></DropdownMenuContent></DropdownMenu>}
            </div>
          </div>
          <div className="mt-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <Metric label="Palet" value={`${shipment.pallets?.length || 0}`} icon={<Layers3 />} />
            <Metric label="Koli" value={`${totals.boxCount}`} icon={<Boxes />} />
            <Metric label="Dağıtılan" value={`${totals.allocatedQuantity.toLocaleString('tr-TR')} adet`} icon={<Package />} />
            <Metric label="Kalan" value={`${totals.unallocatedQuantity.toLocaleString('tr-TR')} adet`} icon={<CircleGauge />} />
          </div>
          <div className="mt-4"><div className="mb-1.5 flex items-center justify-between text-xs"><span>Lot dağıtım ilerlemesi</span><span className="font-semibold">%{totals.completionRate.toLocaleString('tr-TR', { maximumFractionDigits: 1 })}</span></div><Progress value={totals.completionRate} className="h-2" /></div>
        </CardContent>
      </Card>

      <div className="grid gap-5 lg:grid-cols-[310px_minmax(0,1fr)]">
        <Card className="h-fit overflow-hidden">
          <CardHeader className="border-b bg-muted/20 p-4"><div className="flex items-center justify-between"><CardTitle className="text-base">Lot Havuzu</CardTitle>{canManage && <Button size="sm" onClick={onAddLot}><Plus className="mr-1 h-4 w-4" />Lot Ekle</Button>}</div></CardHeader>
          <CardContent className="space-y-3 p-3">
            {(shipment.lots || []).length === 0 && <EmptyState icon={<ClipboardList />} title="Lot eklenmedi" text="Paletlere dağıtılacak ürün lotlarını ekleyin." compact />}
            {(shipment.lots || []).map(lot => {
              const allocated = getLotAllocatedQuantity(shipment, lot.id);
              const remaining = getLotRemainingQuantity(shipment, lot);
              const rate = lot.quantity ? (allocated / lot.quantity) * 100 : 0;
              return <div key={lot.id} className="rounded-xl border p-3"><div className="flex items-start justify-between gap-2"><div className="min-w-0"><div className="truncate font-mono text-sm font-semibold text-primary">{lot.lotNumber}</div><div className="truncate text-xs text-muted-foreground">{lot.productName}</div></div>{canManage && <Button variant="ghost" size="icon" className="h-7 w-7 shrink-0 text-muted-foreground hover:text-destructive" onClick={() => onDeleteLot(lot)}><Trash2 className="h-3.5 w-3.5" /></Button>}</div><div className="mt-3 grid grid-cols-2 gap-2 text-xs"><div><span className="text-muted-foreground">Toplam</span><div className="font-semibold">{lot.quantity.toLocaleString('tr-TR')}</div></div><div><span className="text-muted-foreground">Kalan</span><div className={cn('font-semibold', remaining === 0 && 'text-emerald-600')}>{remaining.toLocaleString('tr-TR')}</div></div></div><Progress value={rate} className="mt-2 h-1.5" /><div className="mt-2 text-[11px] text-muted-foreground">{getLotAllocatedBoxes(shipment, lot.id)} koliye dağıtıldı</div></div>;
            })}
          </CardContent>
        </Card>

        <div className="min-w-0 space-y-3">
          <div className="flex items-center justify-between"><div><h3 className="font-semibold">Palet Çalışma Alanı</h3><p className="text-xs text-muted-foreground">Koliler eklendikçe palet görselinde anlık görünür.</p></div>{canManage && <Button variant="outline" onClick={onAddPallet}><Plus className="mr-2 h-4 w-4" />Palet Ekle</Button>}</div>
          {(shipment.pallets || []).length === 0 ? <Card><EmptyState icon={<Layers3 />} title="Palet bulunmuyor" text="Bu sevkiyata yeni bir palet ekleyin." /></Card> : <div className="grid gap-4 2xl:grid-cols-2">{(shipment.pallets || []).map(pallet => <PalletCard key={pallet.id} pallet={pallet} canManage={canManage} onAllocate={() => onAllocate(pallet)} onRemove={() => onRemoveBoxes(pallet)} onSettings={() => onSettings(pallet)} onQr={() => onQr(pallet)} onPrintQr={() => onPrintQr(pallet)} onPrintCard={() => onPrintCard(pallet)} onDelete={() => onDeletePallet(pallet)} />)}</div>}
        </div>
      </div>

      {!!shipment.activityHistory?.length && <Card><CardHeader className="border-b bg-muted/20 p-4"><CardTitle className="flex items-center gap-2 text-base"><History className="h-4 w-4" />Son İşlemler</CardTitle></CardHeader><CardContent className="divide-y p-0">{[...shipment.activityHistory].reverse().slice(0, 8).map(item => <div key={item.id} className="flex flex-col gap-1 px-4 py-3 sm:flex-row sm:items-center sm:justify-between"><div><div className="text-sm font-medium">{item.detail}</div><div className="text-xs text-muted-foreground">{item.userName}</div></div><div className="text-xs text-muted-foreground">{new Date(item.timestamp).toLocaleString('tr-TR')}</div></div>)}</CardContent></Card>}
    </div>
  );
}

function PalletCard({ pallet, canManage, onAllocate, onRemove, onSettings, onQr, onPrintQr, onPrintCard, onDelete }: { pallet: ShipmentPallet; canManage: boolean; onAllocate: () => void; onRemove: () => void; onSettings: () => void; onQr: () => void; onPrintQr: () => void; onPrintCard: () => void; onDelete: () => void }) {
  const grouped = groupPalletAllocations(pallet.allocations);
  return <Card className="overflow-hidden"><CardHeader className="border-b bg-muted/20 p-4"><div className="flex items-start justify-between gap-3"><div><CardTitle className="text-base">{pallet.name}</CardTitle><div className="mt-1 font-mono text-xs text-muted-foreground">{pallet.code}</div></div><div className="flex gap-1"><Button variant="ghost" size="icon" className="h-8 w-8" onClick={onQr} title="QR kodu aç"><QrCode className="h-4 w-4" /></Button>{canManage && <DropdownMenu><DropdownMenuTrigger asChild><Button variant="ghost" size="icon" className="h-8 w-8"><MoreHorizontal className="h-4 w-4" /></Button></DropdownMenuTrigger><DropdownMenuContent align="end"><DropdownMenuItem onSelect={onSettings}><Settings2 className="mr-2 h-4 w-4" />Palet bilgileri</DropdownMenuItem><DropdownMenuSeparator /><DropdownMenuItem className="text-destructive" onSelect={onDelete}><Trash2 className="mr-2 h-4 w-4" />Paleti kaldır</DropdownMenuItem></DropdownMenuContent></DropdownMenu>}</div></div></CardHeader><CardContent className="space-y-4 p-4"><PalletVisual pallet={pallet} /><div className="grid grid-cols-3 gap-2 text-center"><MiniMetric label="Koli" value={getPalletBoxCount(pallet).toLocaleString('tr-TR')} /><MiniMetric label="Adet" value={getPalletQuantity(pallet).toLocaleString('tr-TR')} /><MiniMetric label="Şahit" value={pallet.witnessSampleCount.toLocaleString('tr-TR')} /></div><div className="space-y-2">{grouped.length === 0 ? <p className="text-center text-xs text-muted-foreground">Palet içeriği boş</p> : grouped.map(item => <div key={item.lotId} className="flex items-center justify-between rounded-lg bg-muted/50 px-3 py-2 text-xs"><div className="min-w-0"><div className="truncate font-mono font-semibold">{item.lotNumber}</div><div className="truncate text-muted-foreground">{item.productName}</div></div><div className="shrink-0 text-right"><div className="font-semibold">{item.boxCount} koli</div><div className="text-muted-foreground">{item.quantity.toLocaleString('tr-TR')} adet</div></div></div>)}</div>{pallet.notes && <div className="rounded-lg border border-dashed p-2 text-xs text-muted-foreground">{pallet.notes}</div>}<div className="grid grid-cols-2 gap-2"><Button variant="outline" onClick={onPrintQr}><QrCode className="mr-2 h-4 w-4" />QR Yazdır</Button><Button variant="outline" onClick={onPrintCard}><Printer className="mr-2 h-4 w-4" />Palet Kartı</Button></div>{canManage && <div className="grid grid-cols-2 gap-2"><Button onClick={onAllocate}><PackagePlus className="mr-2 h-4 w-4" />Koli Ekle</Button><Button variant="outline" onClick={onRemove} disabled={!grouped.length}><PackageMinus className="mr-2 h-4 w-4" />Koli Çıkar</Button></div>}</CardContent></Card>;
}

function CreateShipmentDialog({ open, onOpenChange, workOrders, onSave }: { open: boolean; onOpenChange: (open: boolean) => void; workOrders: WorkOrder[]; onSave: (data: Partial<Shipment>) => Promise<void> }) {
  const [workOrderId, setWorkOrderId] = React.useState('');
  const [customer, setCustomer] = React.useState('');
  const [product, setProduct] = React.useState('');
  const [palletCount, setPalletCount] = React.useState('1');
  const [notes, setNotes] = React.useState('');
  const [saving, setSaving] = React.useState(false);
  React.useEffect(() => { if (!open) return; setWorkOrderId(''); setCustomer(''); setProduct(''); setPalletCount('1'); setNotes(''); }, [open]);
  const selectWorkOrder = (id: string) => { const order = workOrders.find(item => item.id === id); setWorkOrderId(id); if (order) { setCustomer(order.firmaAdi || ''); setProduct(order.urun || order.description || ''); } };
  const submit = async () => { const order = workOrders.find(item => item.id === workOrderId); const palletTotal = parseCountInput(palletCount); if (!order || !customer.trim() || !product.trim() || palletTotal < 1) return; setSaving(true); try { await onSave({ workOrderId: order.id, workOrderNumber: order.id_custom, workOrderMarking: order.markalama || '', customerName: customer.trim(), product: product.trim(), productName: product.trim(), palletCount: palletTotal, notes: notes.trim(), description: notes.trim(), referenceSample: 'Alınmadı', qualityCertificates: 'Hazırlanıyor' }); } finally { setSaving(false); } };
  return <Dialog open={open} onOpenChange={onOpenChange}><DialogContent className="max-w-xl"><DialogHeader><DialogTitle>Yeni Sevkiyat Planı</DialogTitle><DialogDescription>İş emrini seçin ve başlangıç palet sayısını belirleyin. Palet sayısı daha sonra değiştirilebilir.</DialogDescription></DialogHeader><div className="grid gap-4 py-2"><div className="space-y-2"><Label>İş Emri *</Label><Select value={workOrderId} onValueChange={selectWorkOrder}><SelectTrigger><SelectValue placeholder="İş emri seçin" /></SelectTrigger><SelectContent>{workOrders.map(order => <SelectItem key={order.id} value={order.id}>İE {order.id_custom} · {order.urun || order.description}</SelectItem>)}</SelectContent></Select></div><div className="grid gap-4 sm:grid-cols-2"><Field label="Müşteri / Firma *"><Input value={customer} onChange={e => setCustomer(e.target.value)} /></Field><Field label="Başlangıç Palet Sayısı *"><CountInput value={palletCount} onValueChange={setPalletCount} /></Field></div><Field label="Ürün Adı *"><Input value={product} onChange={e => setProduct(e.target.value)} /></Field><Field label="Sevkiyat Notu"><Textarea rows={3} value={notes} onChange={e => setNotes(e.target.value)} /></Field></div><DialogFooter><Button variant="outline" onClick={() => onOpenChange(false)}>İptal</Button><Button onClick={submit} disabled={saving || !workOrderId || !customer.trim() || !product.trim() || parseCountInput(palletCount) < 1}>{saving && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}Planı Oluştur</Button></DialogFooter></DialogContent></Dialog>;
}

function LotDialog({ open, onOpenChange, productName, onSave }: { open: boolean; onOpenChange: (open: boolean) => void; productName: string; onSave: (data: Pick<ShipmentLot, 'lotNumber' | 'productName' | 'quantity' | 'notes'>) => Promise<void> }) {
  const [lotNumber, setLotNumber] = React.useState(''); const [product, setProduct] = React.useState(productName); const [quantity, setQuantity] = React.useState(''); const [notes, setNotes] = React.useState(''); const [saving, setSaving] = React.useState(false);
  React.useEffect(() => { if (open) { setLotNumber(''); setProduct(productName); setQuantity(''); setNotes(''); } }, [open, productName]);
  const submit = async () => { setSaving(true); try { await onSave({ lotNumber, productName: product, quantity: parseCountInput(quantity), notes }); } finally { setSaving(false); } };
  return <Dialog open={open} onOpenChange={onOpenChange}><DialogContent><DialogHeader><DialogTitle>Sevkiyata Lot Ekle</DialogTitle><DialogDescription>Lotun toplam adedi paletlere dağıtılabilecek ürün havuzunu oluşturur.</DialogDescription></DialogHeader><div className="grid gap-4 py-2 sm:grid-cols-2"><Field label="Lot Numarası *"><Input className="font-mono" value={lotNumber} onChange={e => setLotNumber(e.target.value)} /></Field><Field label="Toplam Adet *"><CountInput value={quantity} onValueChange={setQuantity} placeholder="Örn. 10.000" /></Field><div className="sm:col-span-2"><Field label="Ürün Adı *"><Input value={product} onChange={e => setProduct(e.target.value)} /></Field></div><div className="sm:col-span-2"><Field label="Lot Notu"><Textarea rows={3} value={notes} onChange={e => setNotes(e.target.value)} /></Field></div></div><DialogFooter><Button variant="outline" onClick={() => onOpenChange(false)}>İptal</Button><Button onClick={submit} disabled={saving || !lotNumber.trim() || !product.trim() || parseCountInput(quantity) <= 0}>{saving && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}Lotu Ekle</Button></DialogFooter></DialogContent></Dialog>;
}

function AllocationDialog({ shipment, pallet, open, onOpenChange, onSave }: { shipment: Shipment | null; pallet: ShipmentPallet | null; open: boolean; onOpenChange: (open: boolean) => void; onSave: (lotId: string, boxCount: number, quantityPerBox: number) => Promise<void> }) {
  const [lotId, setLotId] = React.useState(''); const [boxCount, setBoxCount] = React.useState(''); const [quantityPerBox, setQuantityPerBox] = React.useState(''); const [saving, setSaving] = React.useState(false);
  React.useEffect(() => { if (open) { setLotId(''); setBoxCount(''); setQuantityPerBox(''); } }, [open]);
  const lot = shipment?.lots?.find(item => item.id === lotId); const remaining = shipment && lot ? getLotRemainingQuantity(shipment, lot) : 0; const boxTotal = parseCountInput(boxCount); const perBox = parseCountInput(quantityPerBox); const total = boxTotal * perBox;
  const submit = async () => { setSaving(true); try { await onSave(lotId, boxTotal, perBox); } finally { setSaving(false); } };
  return <Dialog open={open} onOpenChange={onOpenChange}><DialogContent><DialogHeader><DialogTitle>{pallet?.name} Üzerine Koli Yerleştir</DialogTitle><DialogDescription>Koli sayısını ve bir kolideki fişek adedini girin. Toplam adet otomatik hesaplanır.</DialogDescription></DialogHeader><div className="space-y-4 py-2"><Field label="Lot *"><Select value={lotId} onValueChange={setLotId}><SelectTrigger><SelectValue placeholder="Dağıtılacak lotu seçin" /></SelectTrigger><SelectContent>{(shipment?.lots || []).map(item => <SelectItem key={item.id} value={item.id} disabled={getLotRemainingQuantity(shipment!, item) <= 0}>{item.lotNumber} · Kalan {getLotRemainingQuantity(shipment!, item).toLocaleString('tr-TR')}</SelectItem>)}</SelectContent></Select></Field><div className="grid grid-cols-2 gap-4"><Field label="Koli Sayısı *"><CountInput value={boxCount} onValueChange={setBoxCount} placeholder="Örn. 10" /></Field><Field label="1 Kolideki Adet *"><CountInput value={quantityPerBox} onValueChange={setQuantityPerBox} placeholder="500 veya 1.000" /></Field></div><div className="flex gap-2"><span className="self-center text-xs text-muted-foreground">Hızlı seçim:</span><Button type="button" size="sm" variant={perBox === 500 ? 'default' : 'outline'} onClick={() => setQuantityPerBox('500')}>500 adet</Button><Button type="button" size="sm" variant={perBox === 1000 ? 'default' : 'outline'} onClick={() => setQuantityPerBox('1000')}>1.000 adet</Button></div><div className={cn('rounded-xl border p-3 text-sm', total > remaining && 'border-red-300 bg-red-50 text-red-800')}><div className="flex justify-between gap-3"><span>{boxTotal.toLocaleString('tr-TR')} koli × {perBox.toLocaleString('tr-TR')} adet</span><strong>{total.toLocaleString('tr-TR')} adet</strong></div><div className="mt-1 flex justify-between text-xs"><span>Lot kalan miktarı</span><span>{remaining.toLocaleString('tr-TR')} adet</span></div>{lotId && total > remaining && <p className="mt-2 border-t border-red-200 pt-2 text-xs font-medium">Bu işlem için lotta {(total - remaining).toLocaleString('tr-TR')} adet eksik bulunuyor. Lotun kalan miktarından daha fazla ürün yerleştirilemez.</p>}</div></div><DialogFooter><Button variant="outline" onClick={() => onOpenChange(false)}>İptal</Button><Button onClick={submit} disabled={saving || !lotId || boxTotal <= 0 || perBox <= 0 || total > remaining}>{saving && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}Kolileri Yerleştir · {total.toLocaleString('tr-TR')} adet</Button></DialogFooter></DialogContent></Dialog>;
}

function RemoveBoxesDialog({ pallet, open, onOpenChange, onSave }: { pallet: ShipmentPallet | null; open: boolean; onOpenChange: (open: boolean) => void; onSave: (lotId: string, boxCount: number) => Promise<void> }) {
  const grouped = pallet ? groupPalletAllocations(pallet.allocations) : []; const [lotId, setLotId] = React.useState(''); const [count, setCount] = React.useState('1'); const [saving, setSaving] = React.useState(false); const selected = grouped.find(item => item.lotId === lotId);
  React.useEffect(() => { if (open) { setLotId(''); setCount('1'); } }, [open]);
  const removeTotal = parseCountInput(count); const submit = async () => { setSaving(true); try { await onSave(lotId, removeTotal); } finally { setSaving(false); } };
  return <Dialog open={open} onOpenChange={onOpenChange}><DialogContent><DialogHeader><DialogTitle>{pallet?.name} Üzerinden Koli Çıkar</DialogTitle><DialogDescription>Çıkarılan kolilerin ürün adedi yeniden lotun dağıtılabilir miktarına döner.</DialogDescription></DialogHeader><div className="space-y-4 py-2"><Field label="Lot *"><Select value={lotId} onValueChange={setLotId}><SelectTrigger><SelectValue placeholder="Lot seçin" /></SelectTrigger><SelectContent>{grouped.map(item => <SelectItem key={item.lotId} value={item.lotId}>{item.lotNumber} · {item.boxCount} koli</SelectItem>)}</SelectContent></Select></Field><Field label="Çıkarılacak Koli Sayısı *"><CountInput value={count} onValueChange={setCount} /></Field></div><DialogFooter><Button variant="outline" onClick={() => onOpenChange(false)}>İptal</Button><Button variant="destructive" onClick={submit} disabled={saving || !lotId || removeTotal <= 0 || removeTotal > (selected?.boxCount || 0)}>{saving && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}Kolileri Çıkar</Button></DialogFooter></DialogContent></Dialog>;
}

function PalletSettingsDialog({ pallet, open, onOpenChange, onSave }: { pallet: ShipmentPallet | null; open: boolean; onOpenChange: (open: boolean) => void; onSave: (values: Pick<ShipmentPallet, 'witnessSampleCount' | 'notes'>) => Promise<void> }) {
  const [samples, setSamples] = React.useState('0'); const [notes, setNotes] = React.useState(''); const [saving, setSaving] = React.useState(false);
  React.useEffect(() => { if (open && pallet) { setSamples(String(pallet.witnessSampleCount)); setNotes(pallet.notes || ''); } }, [open, pallet]);
  const submit = async () => { setSaving(true); try { await onSave({ witnessSampleCount: parseCountInput(samples), notes }); } finally { setSaving(false); } };
  return <Dialog open={open} onOpenChange={onOpenChange}><DialogContent><DialogHeader><DialogTitle>{pallet?.name} Bilgileri</DialogTitle><DialogDescription>Palete ait şahit numune sayısını ve özel notları kaydedin.</DialogDescription></DialogHeader><div className="space-y-4 py-2"><Field label="Şahit Numune Sayısı"><CountInput value={samples} onValueChange={setSamples} /></Field><Field label="Palet Notu"><Textarea rows={4} value={notes} onChange={e => setNotes(e.target.value)} /></Field></div><DialogFooter><Button variant="outline" onClick={() => onOpenChange(false)}>İptal</Button><Button onClick={submit} disabled={saving}>{saving && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}Kaydet</Button></DialogFooter></DialogContent></Dialog>;
}

function ShipmentEditDialog({ shipment, onSave }: { shipment: Shipment; onSave: (updates: Partial<Shipment>) => Promise<void> }) {
  const [open, setOpen] = React.useState(false); const [customer, setCustomer] = React.useState(shipment.customerName); const [product, setProduct] = React.useState(shipment.productName || shipment.product || ''); const [notes, setNotes] = React.useState(shipment.notes || shipment.description || ''); const [saving, setSaving] = React.useState(false);
  React.useEffect(() => { if (open) { setCustomer(shipment.customerName); setProduct(shipment.productName || shipment.product || ''); setNotes(shipment.notes || shipment.description || ''); } }, [open, shipment]);
  const submit = async () => { setSaving(true); try { await onSave({ customerName: customer.trim(), product: product.trim(), productName: product.trim(), notes: notes.trim(), description: notes.trim() }); setOpen(false); } finally { setSaving(false); } };
  return <Dialog open={open} onOpenChange={setOpen}><Button variant="outline" onClick={() => setOpen(true)}><Settings2 className="mr-2 h-4 w-4" />Bilgiler</Button><DialogContent><DialogHeader><DialogTitle>Sevkiyat Bilgilerini Düzenle</DialogTitle></DialogHeader><div className="space-y-4 py-2"><Field label="Müşteri / Firma"><Input value={customer} onChange={e => setCustomer(e.target.value)} /></Field><Field label="Ürün Adı"><Input value={product} onChange={e => setProduct(e.target.value)} /></Field><Field label="Sevkiyat Notu"><Textarea rows={4} value={notes} onChange={e => setNotes(e.target.value)} /></Field></div><DialogFooter><Button variant="outline" onClick={() => setOpen(false)}>İptal</Button><Button onClick={submit} disabled={saving || !customer.trim() || !product.trim()}>{saving && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}Kaydet</Button></DialogFooter></DialogContent></Dialog>;
}

function QrDialog({ shipment, pallet, dataUrl, marking, open, onOpenChange, onPrintQr, onPrintCard }: { shipment: Shipment | null; pallet: ShipmentPallet | null; dataUrl: string; marking: string; open: boolean; onOpenChange: (open: boolean) => void; onPrintQr: () => void; onPrintCard: () => void }) {
  if (!shipment || !pallet) return null;
  const url = typeof window !== 'undefined' ? `${window.location.origin}/shipments/pallet/${shipment.id}/${pallet.id}?t=${pallet.qrToken}` : '';
  return <Dialog open={open} onOpenChange={onOpenChange}><DialogContent className="max-w-md"><DialogHeader><DialogTitle>{pallet.name} QR Kodu</DialogTitle><DialogDescription>Telefon kamerasıyla okutulduğunda doğrudan bu paletin içerik düzenleme ekranı açılır.</DialogDescription></DialogHeader><div className="rounded-2xl border bg-white p-5 text-center text-slate-950">{dataUrl ? <img src={dataUrl} alt={`${pallet.name} QR kodu`} className="mx-auto aspect-square w-full max-w-[300px]" /> : <Loader2 className="mx-auto h-8 w-8 animate-spin" />}<div className="mt-3 font-mono text-sm font-bold">{pallet.code}</div><div className="mt-1 text-xs text-slate-500">İE {shipment.workOrderNumber}{marking ? ` · ${marking}` : ''}</div></div><DialogFooter className="grid gap-2 sm:grid-cols-3"><Button variant="outline" asChild><a href={url} target="_blank" rel="noreferrer"><QrCode className="mr-2 h-4 w-4" />Aç</a></Button><Button onClick={onPrintQr}><Printer className="mr-2 h-4 w-4" />QR Yazdır</Button><Button variant="outline" onClick={onPrintCard}><ClipboardList className="mr-2 h-4 w-4" />Palet Kartı</Button></DialogFooter></DialogContent></Dialog>;
}

function PalletQrPrint({ shipment, pallet, qrDataUrl, marking }: { shipment: Shipment; pallet: ShipmentPallet; qrDataUrl: string; marking: string }) {
  return <div className="qr-print-page bg-white p-2 text-slate-950"><div className="mx-auto flex w-full max-w-[185mm] flex-col items-center rounded-[6mm] border-[3px] border-slate-950 p-[5mm] text-center"><img src={qrDataUrl} alt="Palet QR" className="aspect-square w-full max-w-[148mm] object-contain" /><div className="mt-[3mm] grid w-full grid-cols-[34mm_1fr] gap-x-[4mm] gap-y-[1.5mm] border-t-[2px] border-slate-950 pt-[3mm] text-left text-[13pt] leading-tight"><div className="font-bold text-slate-600">Palet</div><div className="font-mono font-black">{pallet.code}</div><div className="font-bold text-slate-600">İş Emri</div><div className="font-black">{shipment.workOrderNumber}</div><div className="font-bold text-slate-600">Markalama</div><div className="font-black">{marking || '—'}</div></div></div></div>;
}

function PalletIntroductionCard({ shipment, pallet, qrDataUrl, marking }: { shipment: Shipment; pallet: ShipmentPallet; qrDataUrl: string; marking: string }) {
  const grouped = groupPalletAllocations(pallet.allocations);
  return <div className="mx-auto min-h-[270mm] w-[190mm] bg-white p-8 text-slate-950"><div className="rounded-2xl border-2 border-slate-900 p-6"><div className="flex items-start justify-between gap-6 border-b-2 border-slate-900 pb-5"><div><div className="text-sm font-bold tracking-[0.25em]">MEDEF DEFENCE</div><h1 className="mt-2 text-3xl font-black">PALET TANITIM KARTI</h1><div className="mt-3 font-mono text-xl font-bold text-blue-700">{pallet.code}</div></div><img src={qrDataUrl} alt="Palet QR" className="h-40 w-40" /></div><div className="mt-6 grid grid-cols-2 gap-x-8 gap-y-4 text-sm"><PrintField label="İş Emri" value={shipment.workOrderNumber} /><PrintField label="Markalama" value={marking || '—'} /><PrintField label="Palet" value={pallet.name} /><PrintField label="Ürün" value={shipment.productName || shipment.product || '—'} /><PrintField label="Müşteri" value={shipment.customerName} /><PrintField label="Toplam Koli" value={getPalletBoxCount(pallet).toLocaleString('tr-TR')} /><PrintField label="Toplam Adet" value={getPalletQuantity(pallet).toLocaleString('tr-TR')} /><PrintField label="Şahit Numune" value={pallet.witnessSampleCount.toLocaleString('tr-TR')} /><PrintField label="Hazırlayan" value={shipment.operatorName} /></div><div className="mt-7 overflow-hidden rounded-xl border-2 border-slate-900"><div className="grid grid-cols-[1fr_1.3fr_100px_140px] bg-slate-900 px-4 py-3 text-xs font-bold uppercase text-white"><div>Lot</div><div>Ürün</div><div className="text-right">Koli</div><div className="text-right">Adet</div></div>{grouped.length ? grouped.map(item => <div key={item.lotId} className="grid grid-cols-[1fr_1.3fr_100px_140px] border-t px-4 py-4 text-sm"><div className="font-mono font-bold">{item.lotNumber}</div><div>{item.productName}</div><div className="text-right font-semibold">{item.boxCount}</div><div className="text-right font-semibold">{item.quantity.toLocaleString('tr-TR')}</div></div>) : <div className="p-8 text-center text-sm text-slate-500">Palet içeriği boş</div>}</div>{pallet.notes && <div className="mt-6 rounded-xl border border-dashed border-slate-500 p-4"><div className="text-xs font-bold uppercase text-slate-500">Palet Notu</div><div className="mt-2 whitespace-pre-wrap text-sm">{pallet.notes}</div></div>}<div className="mt-12 grid grid-cols-3 gap-8 text-center text-sm"><div className="border-t border-slate-900 pt-2">Hazırlayan</div><div className="border-t border-slate-900 pt-2">Kalite Kontrol</div><div className="border-t border-slate-900 pt-2">Sevkiyat Onayı</div></div></div></div>;
}

function PrintField({ label, value }: { label: string; value: string }) { return <div className="border-b border-slate-300 pb-2"><div className="text-[10px] font-bold uppercase text-slate-500">{label}</div><div className="mt-1 font-semibold">{value}</div></div>; }
function Field({ label, children }: { label: string; children: React.ReactNode }) { return <div className="space-y-2"><Label>{label}</Label>{children}</div>; }
function MiniMetric({ label, value }: { label: string; value: string }) { return <div className="rounded-lg bg-muted/60 p-2"><div className="text-[10px] uppercase text-muted-foreground">{label}</div><div className="mt-1 font-semibold">{value}</div></div>; }
function Metric({ label, value, icon }: { label: string; value: string; icon: React.ReactNode }) { return <div className="flex items-center gap-3 rounded-xl border bg-muted/20 p-3"><div className="flex h-9 w-9 items-center justify-center rounded-lg bg-primary/10 text-primary [&>svg]:h-4 [&>svg]:w-4">{icon}</div><div><div className="text-xs text-muted-foreground">{label}</div><div className="font-bold">{value}</div></div></div>; }
function SummaryCard({ icon, label, value, tone }: { icon: React.ReactNode; label: string; value: string; tone: 'blue' | 'violet' | 'amber' | 'emerald' }) { const colors = { blue: 'bg-blue-50 text-blue-700', violet: 'bg-violet-50 text-violet-700', amber: 'bg-amber-50 text-amber-700', emerald: 'bg-emerald-50 text-emerald-700' }; return <Card><CardContent className="flex items-center gap-4 p-5"><div className={cn('flex h-11 w-11 items-center justify-center rounded-xl [&>svg]:h-5 [&>svg]:w-5', colors[tone])}>{icon}</div><div><p className="text-sm text-muted-foreground">{label}</p><p className="text-xl font-bold">{value}</p></div></CardContent></Card>; }
function EmptyState({ icon, title, text, compact = false }: { icon: React.ReactNode; title: string; text: string; compact?: boolean }) { return <div className={cn('flex flex-col items-center justify-center px-5 text-center text-muted-foreground', compact ? 'min-h-40' : 'min-h-64')}><div className="mb-3 text-primary [&>svg]:h-9 [&>svg]:w-9">{icon}</div><div className="font-semibold text-foreground">{title}</div><p className="mt-1 max-w-sm text-xs">{text}</p></div>; }
function LegacyShipmentCard({ shipment, canManage, onInitialize }: { shipment: Shipment; canManage: boolean; onInitialize: () => Promise<void> }) { const [loading, setLoading] = React.useState(false); return <Card className="flex items-center justify-center"><div className="max-w-lg p-8 text-center"><Warehouse className="mx-auto h-12 w-12 text-primary" /><h2 className="mt-4 text-xl font-bold">Eski sevkiyat kaydı</h2><p className="mt-2 text-sm text-muted-foreground">İE {shipment.workOrderNumber} kaydı korunuyor. Palet ve lot çalışma alanını kullanmak için mevcut {shipment.palletCount || 1} paletle planı başlatabilirsiniz.</p>{canManage && <Button className="mt-5" disabled={loading} onClick={async () => { setLoading(true); try { await onInitialize(); } finally { setLoading(false); } }}>{loading && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}Palet Planını Başlat</Button>}</div></Card>; }
