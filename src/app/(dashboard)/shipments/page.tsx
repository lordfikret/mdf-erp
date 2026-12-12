"use client"

import * as React from 'react';
import Link from 'next/link';
import QRCode from 'qrcode';
import { renderToStaticMarkup } from 'react-dom/server';
import * as XLSX from 'xlsx';
import { collection, getDocs, limit, orderBy, query } from 'firebase/firestore';
import { db } from '@/lib/firebase/config';
import {
  AlertTriangle,
  ArrowLeftRight,
  ArrowRight,
  Award,
  Bell,
  Boxes,
  CheckCircle2,
  ChevronRight,
  CircleGauge,
  ClipboardList,
  Download,
  Eye,
  EyeOff,
  Factory,
  FileCheck2,
  History,
  Layers3,
  LayoutGrid,
  List,
  Loader2,
  MoreHorizontal,
  Package,
  PackageMinus,
  PackagePlus,
  Pencil,
  Plus,
  Printer,
  QrCode,
  Search,
  Settings2,
  ShieldCheck,
  Trash2,
  Truck,
  Undo2,
  Upload,
  Warehouse,
  X,
  XCircle,
} from 'lucide-react';

import {
  useStore,
  type Shipment,
  type ShipmentLot,
  type ShipmentPallet,
  type ShipmentPalletApprovalForm,
  type ShipmentPalletStatus,
  type WorkOrder,
} from '@/lib/store';
import {
  getLotAllocatedBoxes,
  getLotAllocatedQuantity,
  getLotRemainingQuantity,
  getPalletBoxCount,
  getPalletQuantity,
  getPalletWitnessSampleCount,
  getShipmentPlanningTotals,
  getShipmentWitnessLots,
  groupPalletAllocations,
} from '@/lib/shipment-planning';
import { PalletVisual } from '@/components/shipment-planning/pallet-visual';
import { palletCardLotFitCss, palletCardLotFitScript } from '@/lib/pallet-card-print';
import { PalletIntroductionCard } from '@/components/shipment-planning/pallet-introduction-card';
import { PalletCardPrintDialog, type PalletCardPrintTarget } from '@/components/shipment-planning/pallet-card-print-dialog';
import type { ShipmentApprovalExcelFields } from '@/lib/shipment-approval-excel';
import type { ShipmentExitTarget } from '@/lib/data';
import { PalletBoxesDialog } from '@/components/shipment-planning/pallet-boxes-dialog';
import { QualityCertificatesDialog } from '@/components/shipment-planning/quality-certificates-dialog';
import { ImportShipmentDialog } from '@/components/shipment-planning/import-shipment-dialog';
import { WitnessSampleDialog } from '@/components/shipment-planning/witness-samples';
import { WitnessCollectedCheckbox } from '@/components/shipment-planning/witness-collected-checkbox';
import { CountInput, parseCountInput } from '@/components/shipment-planning/count-input';
import { PalletApprovalFormDialog, ShipmentApprovalFormPrint } from '@/components/shipment-planning/shipment-approval-form';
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
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Textarea } from '@/components/ui/textarea';

const palletWorkflow: Array<{ status: ShipmentPalletStatus; shortLabel: string }> = [
  { status: 'Üretim Tamamlandı', shortLabel: 'Üretim' },
  { status: 'Kalite Onaylandı', shortLabel: 'Kalite' },
  { status: 'Depoya Sevk Edildi', shortLabel: 'Depo' },
  { status: 'Fabrikadan Çıkış Yapıldı', shortLabel: 'Çıkış' },
];

const messageOf = (error: unknown) => error instanceof Error ? error.message : 'İşlem sırasında beklenmeyen bir hata oluştu.';
const dateInputValue = (date: Date) => `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
const completedShipmentStatuses: Shipment['status'][] = ['Sevk Edildi', 'Tamamlandı'];
const approvalExcelFields = [
  ['heading', 'Firma adı ve logo'],
  ['sender', 'Sender'],
  ['receiver', 'Receiver'],
  ['sku', 'SKU'],
  ['ballisticCheck', 'Ballistic Check'],
] as const;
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

const getPalletStatus = (pallet: ShipmentPallet): ShipmentPalletStatus => pallet.workflowStatus || 'Hazırlanıyor';
const getPreviousPalletStatus = (status: ShipmentPalletStatus): ShipmentPalletStatus | null => {
  if (status === 'Üretim Tamamlandı') return 'Hazırlanıyor';
  if (status === 'Kalite Onaylandı' || status === 'Kalite Reddedildi') return 'Üretim Tamamlandı';
  if (status === 'Depoya Sevk Edildi') return 'Kalite Onaylandı';
  if (status === 'Fabrikadan Çıkış Yapıldı') return 'Depoya Sevk Edildi';
  return null;
};

function palletStatusClass(status: ShipmentPalletStatus) {
  return cn(
    'border-0',
    status === 'Hazırlanıyor' && 'bg-slate-100 text-slate-700',
    status === 'Üretim Tamamlandı' && 'bg-blue-100 text-blue-800',
    status === 'Kalite Onaylandı' && 'bg-emerald-100 text-emerald-800',
    status === 'Kalite Reddedildi' && 'bg-red-100 text-red-800',
    status === 'Depoya Sevk Edildi' && 'bg-amber-100 text-amber-800',
    status === 'Fabrikadan Çıkış Yapıldı' && 'bg-violet-100 text-violet-800',
  );
}

export default function ShipmentsPage() {
  const {
    shipments,
    workOrders,
    currentUser,
    roles,
    dataLoaded,
    isFetchingShipments,
    fetchAndSetShipments,
    fetchWorkOrders,
    addShipment,
    updateShipment,
    deleteShipment,
    initializeShipmentPalletPlan,
    addShipmentLot,
    updateShipmentLot,
    deleteShipmentLot,
    addShipmentPallet,
    deleteShipmentPallet,
    updateShipmentPallet,
    updateShipmentPalletStatus,
    revertShipmentPalletStatus,
    removeShipmentBoxes,
    transferShipmentBoxes,
    hasPermission,
  } = useStore();
  const { toast } = useToast();
  const [selectedId, setSelectedId] = React.useState<string | null>(null);
  const [createOpen, setCreateOpen] = React.useState(false);
  const [importOpen, setImportOpen] = React.useState(false);
  const [lotOpen, setLotOpen] = React.useState(false);
  const [editLot, setEditLot] = React.useState<ShipmentLot | null>(null);
  const [allocationPallet, setAllocationPallet] = React.useState<ShipmentPallet | null>(null);
  const [removePallet, setRemovePallet] = React.useState<ShipmentPallet | null>(null);
  const [transferPallet, setTransferPallet] = React.useState<ShipmentPallet | null>(null);
  const [settingsPallet, setSettingsPallet] = React.useState<ShipmentPallet | null>(null);
  const [approvalPallet, setApprovalPallet] = React.useState<ShipmentPallet | null>(null);
  const [approvalExportFields, setApprovalExportFields] = React.useState<ShipmentApprovalExcelFields | null>(null);
  const [exportingApprovalForms, setExportingApprovalForms] = React.useState(false);
  const [qrPallet, setQrPallet] = React.useState<ShipmentPallet | null>(null);
  const [palletPrintTarget, setPalletPrintTarget] = React.useState<PalletCardPrintTarget | null>(null);
  const [qrDataUrl, setQrDataUrl] = React.useState('');
  const [workflowTarget, setWorkflowTarget] = React.useState<{ pallet: ShipmentPallet; status: ShipmentPalletStatus } | null>(null);
  const [revertTarget, setRevertTarget] = React.useState<ShipmentPallet | null>(null);
  const [deleteTarget, setDeleteTarget] = React.useState<{ type: 'shipment' | 'pallet' | 'lot'; id: string; label: string } | null>(null);
  const today = React.useMemo(() => new Date(), []);
  const initialHistoryFrom = React.useMemo(() => { const date = new Date(today); date.setDate(date.getDate() - 29); return dateInputValue(date); }, [today]);
  const initialHistoryTo = React.useMemo(() => dateInputValue(today), [today]);
  const [shipmentListMode, setShipmentListMode] = React.useState<'active' | 'completed'>('active');
  const [historyFrom, setHistoryFrom] = React.useState(initialHistoryFrom);
  const [historyTo, setHistoryTo] = React.useState(initialHistoryTo);
  const [appliedHistoryRange, setAppliedHistoryRange] = React.useState({ from: initialHistoryFrom, to: initialHistoryTo });
  const [planSearch, setPlanSearch] = React.useState('');
  const [globalSearchShipments, setGlobalSearchShipments] = React.useState<Shipment[]>([]);
  const [globalSearchLoaded, setGlobalSearchLoaded] = React.useState(false);
  const [globalSearchLoading, setGlobalSearchLoading] = React.useState(false);
  const globalSearchStartedRef = React.useRef(false);

  // Kullanıcı arama yazdığında (aktif + tamamlanan tüm sevkiyatlarda aramak için) tek seferlik önbellek yükle
  React.useEffect(() => {
    const trimmed = planSearch.trim();
    if (trimmed.length < 2 || globalSearchLoaded || globalSearchStartedRef.current) return;
    const timer = window.setTimeout(async () => {
      if (globalSearchStartedRef.current) return;
      globalSearchStartedRef.current = true;
      setGlobalSearchLoading(true);
      try {
        const snap = await getDocs(
          query(collection(db, 'shipments'), orderBy('submissionTimestamp', 'desc'), limit(250))
        );
        setGlobalSearchShipments(snap.docs.map(d => ({ id: d.id, ...d.data() } as Shipment)));
        setGlobalSearchLoaded(true);
      } catch {
        globalSearchStartedRef.current = false;
      } finally {
        setGlobalSearchLoading(false);
      }
    }, 250);
    return () => {
      window.clearTimeout(timer);
    };
  }, [planSearch, globalSearchLoaded]);

  React.useEffect(() => {
    fetchWorkOrders(undefined, 300);
  }, [fetchWorkOrders]);

  React.useEffect(() => {
    let unsubscribe: undefined | (() => void);
    const dateRange = shipmentListMode === 'completed'
      ? { from: new Date(`${appliedHistoryRange.from}T00:00:00`), to: new Date(`${appliedHistoryRange.to}T23:59:59`) }
      : undefined;
    fetchAndSetShipments(dateRange, 300, shipmentListMode).then(value => { if (typeof value === 'function') unsubscribe = value; });
    return () => unsubscribe?.();
  }, [appliedHistoryRange, fetchAndSetShipments, shipmentListMode]);

  const orderedShipments = React.useMemo(() => shipments
    .filter(item => shipmentListMode === 'completed' ? completedShipmentStatuses.includes(item.status) : !completedShipmentStatuses.includes(item.status))
    .sort((a, b) => b.submissionTimestamp.localeCompare(a.submissionTimestamp)), [shipmentListMode, shipments]);

  const allSearchPool = React.useMemo(() => {
    const map = new Map<string, Shipment>();
    for (const s of globalSearchShipments) map.set(s.id, s);
    for (const s of shipments) map.set(s.id, s);
    return Array.from(map.values()).sort((a, b) => b.submissionTimestamp.localeCompare(a.submissionTimestamp));
  }, [globalSearchShipments, shipments]);

  const normalizedPlanSearch = planSearch.trim().toLocaleLowerCase('tr-TR');

  const getMatchedLotsForShipment = React.useCallback((item: Shipment, q: string) => {
    if (!q) return [] as string[];
    const matches = new Set<string>();
    for (const lot of item.lots || []) {
      if ((lot.lotNumber || '').toLocaleLowerCase('tr-TR').includes(q)) matches.add(lot.lotNumber);
    }
    for (const pal of item.pallets || []) {
      for (const alloc of pal.allocations || []) {
        if ((alloc.lotNumber || '').toLocaleLowerCase('tr-TR').includes(q)) matches.add(alloc.lotNumber);
      }
    }
    return Array.from(matches);
  }, []);

  const visibleShipments = React.useMemo(() => {
    if (!normalizedPlanSearch) return orderedShipments;
    return allSearchPool.filter(item => {
      const fields: Array<string | undefined> = [
        item.workOrderNumber,
        item.shipmentName,
        item.workOrderMarking,
        item.productName,
        item.product,
        item.customerName,
        item.sku,
        item.notes,
        item.description,
      ];
      if (fields.some(v => (v || '').toLocaleLowerCase('tr-TR').includes(normalizedPlanSearch))) return true;
      if ((item.lots || []).some(lot =>
        (lot.lotNumber || '').toLocaleLowerCase('tr-TR').includes(normalizedPlanSearch) ||
        (lot.productName || '').toLocaleLowerCase('tr-TR').includes(normalizedPlanSearch)
      )) return true;
      if ((item.pallets || []).some(pal =>
        (pal.code || '').toLocaleLowerCase('tr-TR').includes(normalizedPlanSearch) ||
        (pal.name || '').toLocaleLowerCase('tr-TR').includes(normalizedPlanSearch) ||
        (pal.allocations || []).some(a =>
          (a.lotNumber || '').toLocaleLowerCase('tr-TR').includes(normalizedPlanSearch) ||
          (a.productName || '').toLocaleLowerCase('tr-TR').includes(normalizedPlanSearch)
        )
      )) return true;
      return false;
    });
  }, [normalizedPlanSearch, orderedShipments, allSearchPool]);

  React.useEffect(() => {
    const sourceList = normalizedPlanSearch ? visibleShipments : orderedShipments;
    if (!selectedId && sourceList.length) setSelectedId(sourceList[0].id);
    if (selectedId && !sourceList.some(item => item.id === selectedId)) setSelectedId(sourceList[0]?.id || null);
  }, [normalizedPlanSearch, visibleShipments, orderedShipments, selectedId]);

  const selected = (normalizedPlanSearch ? allSearchPool : orderedShipments).find(item => item.id === selectedId) || null;
  const canManage = hasPermission('edit_shipments') || hasPermission('manage_shipments');
  const canCreate = hasPermission('create_shipments') || hasPermission('manage_shipments');
  const canDelete = hasPermission('delete_shipments') || hasPermission('manage_shipments');
  const canReview = hasPermission('review_shipments');
  const canCompleteProduction = hasPermission('complete_shipment_production') || hasPermission('manage_shipments');
  const canDispatchWarehouse = hasPermission('dispatch_shipments_to_warehouse') || hasPermission('manage_shipments');
  const rolePermissions = roles.find(role => role.id === currentUser?.role)?.permissions;
  const canCompleteExit = hasPermission('complete_shipments_exit') || (
    currentUser?.customPermissions?.complete_shipments_exit === undefined &&
    rolePermissions?.complete_shipments_exit === undefined && hasPermission('manage_shipments')
  );
  const canRevertWorkflow = hasPermission('revert_shipment_workflow');
  const canViewShipments = hasPermission('view_general_shipments') || hasPermission('manage_shipments');
  const overall = React.useMemo(() => orderedShipments.reduce((result, shipment) => {
    const totals = getShipmentPlanningTotals(shipment);
    result.pallets += shipment.pallets?.length || shipment.palletCount || 0;
    result.boxes += totals.boxCount;
    result.samples += totals.witnessSampleCount;
    result.qualityApproved += (shipment.pallets || []).filter(pallet => ['Kalite Onaylandı', 'Depoya Sevk Edildi', 'Fabrikadan Çıkış Yapıldı'].includes(getPalletStatus(pallet))).length;
    result.exited += (shipment.pallets || []).filter(pallet => getPalletStatus(pallet) === 'Fabrikadan Çıkış Yapıldı').length;
    return result;
  }, { pallets: 0, boxes: 0, samples: 0, qualityApproved: 0, exited: 0 }), [orderedShipments]);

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

  const printPalletCards = async (pallets: ShipmentPallet[], preview = false) => {
    if (!selected || !pallets.length) return;
    const marking = getShipmentMarking(selected, workOrders);
    const printWindow = window.open('', '_blank', 'width=980,height=900');
    if (!printWindow) {
      toast({ title: 'Yazdırma penceresi açılamadı', variant: 'destructive' });
      return;
    }
    try {
      if (preview) printWindow.document.body.textContent = 'Palet kartları hazırlanıyor…';
      const cards: React.ReactNode[] = [];
      for (const pallet of pallets) {
        const url = `${window.location.origin}/shipments/pallet/${encodeURIComponent(selected.id)}/${encodeURIComponent(pallet.id)}?t=${encodeURIComponent(pallet.qrToken)}`;
        const qr = await QRCode.toDataURL(url, { errorCorrectionLevel: 'M', margin: 2, width: 1000 });
        if (printWindow.closed) return;
        cards.push(<section key={pallet.id} className="pallet-card-page"><PalletIntroductionCard shipment={selected} pallet={pallet} qrDataUrl={qr} marking={marking} /></section>);
      }
      const title = renderToStaticMarkup(<title>{preview ? 'Palet Tanıtım Kartları' : pallets[0].code}</title>);
      const markup = renderToStaticMarkup(<>{preview && <header className="pallet-card-toolbar">
        <strong>İE {selected.workOrderNumber} · {pallets.length} palet kartı</strong>
        <button type="button" id="print-pallet-cards">Tümünü Yazdır</button>
      </header>}<main>{cards}</main></>);
      const stylesheets = Array.from(document.querySelectorAll('link[rel="stylesheet"], style')).map(node => node.outerHTML).join('');
      printWindow.document.open();
      printWindow.document.write(`<!doctype html><html lang="tr"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">${title}${stylesheets}<style>
        @page{size:A4;margin:10mm}
        body{margin:0;background:#fff;-webkit-print-color-adjust:exact;print-color-adjust:exact}
        ${palletCardLotFitCss}
        .pallet-card-toolbar{position:sticky;top:0;z-index:1;display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:12px;background:#f8fafc;color:#0f172a;padding:12px 20px;border-bottom:1px solid #cbd5e1;font:14px system-ui}
        .pallet-card-toolbar button{background:#1d4ed8;color:white;border:0;border-radius:6px;padding:9px 14px;cursor:pointer}
        @media screen{.pallet-card-page+.pallet-card-page{border-top:1px solid #cbd5e1}}
        @media print{.pallet-card-toolbar{display:none!important}.pallet-card-page+.pallet-card-page{page-break-before:always;break-before:page}}
      </style></head><body>${markup}<script>${palletCardLotFitScript}${preview
        ? "document.getElementById('print-pallet-cards').addEventListener('click',()=>window.print())"
        : "window.onload=async()=>{if(document.fonts)await document.fonts.ready;fitPalletCardLots();window.onafterprint=()=>window.close();window.print()}"
      }<\/script></body></html>`);
      printWindow.document.close();
    } catch (error) {
      printWindow.close();
      toast({ title: 'Tanıtım kartı oluşturulamadı', description: messageOf(error), variant: 'destructive' });
    }
  };
  const requestPalletCardPrint = (pallets: ShipmentPallet[], preview = false) => {
    if (!selected || !pallets.length) return;
    if (window.matchMedia('(pointer: coarse), (max-width: 767px)').matches) {
      setQrPallet(null);
      setPalletPrintTarget({ shipment: selected, pallets, marking: getShipmentMarking(selected, workOrders) });
    } else {
      void printPalletCards(pallets, preview);
    }
  };
  const printPallet = (pallet: ShipmentPallet) => requestPalletCardPrint([pallet]);
  const previewAllPalletCards = () => requestPalletCardPrint(selected?.pallets || [], true);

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

  const printPalletApprovalForm = (pallet: ShipmentPallet, approvalForm?: ShipmentPalletApprovalForm) => {
    if (!selected) return;
    const printWindow = window.open('', '_blank', 'width=900,height=940');
    if (!printWindow) {
      toast({ title: 'Yazdırma penceresi açılamadı', variant: 'destructive' });
      return;
    }
    const printablePallet = approvalForm ? { ...pallet, approvalForm: { ...pallet.approvalForm, ...approvalForm } } : pallet;
    const markup = renderToStaticMarkup(<ShipmentApprovalFormPrint shipment={selected} pallet={printablePallet} marking={getShipmentMarking(selected, workOrders)} />);
    const stylesheets = Array.from(document.querySelectorAll('link[rel="stylesheet"], style')).map(node => node.outerHTML).join('');
    printWindow.document.write(`<!doctype html><html><head><title>Sevkiyat Onay Formu ${pallet.code}</title>${stylesheets}<style>@page{size:A4 portrait;margin:6mm}html,body{margin:0;background:#fff;-webkit-print-color-adjust:exact;print-color-adjust:exact}</style></head><body>${markup}<script>window.onload=()=>{window.print();window.onafterprint=()=>window.close()}<\/script></body></html>`);
    printWindow.document.close();
  };

  const printShipmentReport = () => {
    if (!selected) return;
    const totals = getShipmentPlanningTotals(selected);
    const pallets = selected.pallets || [];
    const ready = pallets.length > 0 && totals.unallocatedQuantity === 0 && pallets.every(pallet => getPalletStatus(pallet) === 'Fabrikadan Çıkış Yapıldı');
    if (!ready) {
      toast({ title: 'Rapor henüz hazır değil', description: 'Tüm lotlar paletlere dağıtılmalı ve bütün paletler fabrikadan çıkış aşamasını tamamlamalıdır.', variant: 'destructive' });
      return;
    }
    const printWindow = window.open('', '_blank', 'width=1100,height=900');
    if (!printWindow) {
      toast({ title: 'Yazdırma penceresi açılamadı', variant: 'destructive' });
      return;
    }
    const markup = renderToStaticMarkup(<ShipmentFinalReport shipment={selected} marking={getShipmentMarking(selected, workOrders)} />);
    const stylesheets = Array.from(document.querySelectorAll('link[rel="stylesheet"], style')).map(node => node.outerHTML).join('');
    printWindow.document.write(`<!doctype html><html><head><title>Sevkiyat Raporu ${selected.workOrderNumber}</title>${stylesheets}<style>@page{size:A4 landscape;margin:9mm}body{margin:0;background:#fff;-webkit-print-color-adjust:exact;print-color-adjust:exact}</style></head><body>${markup}<script>window.onload=()=>{window.print();window.onafterprint=()=>window.close()}<\/script></body></html>`);
    printWindow.document.close();
  };

  const exportPalletInformation = () => {
    if (!selected) return;
    const pallets = selected.pallets || [];
    if (!pallets.length) {
      toast({ title: 'Aktarılacak palet bulunmuyor', description: 'Bu sevkiyat planında henüz palet oluşturulmamış.', variant: 'destructive' });
      return;
    }

    const marking = getShipmentMarking(selected, workOrders);
    const details = pallets.flatMap(pallet => {
      const grouped = groupPalletAllocations(pallet.allocations);
      const rows = grouped.length ? grouped : [null];
      return rows.map(item => {
        const allocMarking = item ? pallet.allocations.find(a => a.lotId === item.lotId && a.marking?.trim())?.marking : undefined;
        const lotMarking = item ? selected.lots?.find(l => l.id === item.lotId)?.marking : undefined;
        return {
          'PALET': pallet.name,
          'PRODUCT': item?.productName || selected.productName || selected.product || '—',
          'CASE HEADSTAMP / FMJ TYPE': allocMarking || lotMarking || marking || '—',
          'SKU': selected.sku || '—',
          'LOT': item?.lotNumber || '—',
          'BOX': item?.boxCount || 0,
          'PCS': item?.quantity || 0,
          'TOTAL BOX': getPalletBoxCount(pallet),
          'TOTAL PCS': getPalletQuantity(pallet),
        };
      });
    });

    const workbook = XLSX.utils.book_new();
    const detailsSheet = XLSX.utils.json_to_sheet(details);
    detailsSheet['!cols'] = [
      { wch: 12 }, { wch: 24 }, { wch: 28 }, { wch: 14 }, { wch: 18 },
      { wch: 12 }, { wch: 12 }, { wch: 14 }, { wch: 14 },
    ];
    detailsSheet['!freeze'] = { xSplit: 0, ySplit: 1 };
    detailsSheet['!autofilter'] = { ref: `A1:I${details.length + 1}` };
    XLSX.utils.book_append_sheet(workbook, detailsSheet, 'Palet Bilgileri');
    const safeWorkOrder = selected.workOrderNumber.replace(/[^a-zA-Z0-9_-]/g, '-');
    XLSX.writeFile(workbook, `PaletBilgileri_${safeWorkOrder}_${new Date().toISOString().slice(0, 10)}.xlsx`);
    toast({ title: 'Palet bilgileri Excel olarak indirildi', description: `${pallets.length} palet ve ${details.length} detay satırı aktarıldı.` });
  };

  const exportApprovalForms = async (fields: ShipmentApprovalExcelFields = {}) => {
    if (!selected || exportingApprovalForms) return;
    if (!selected.pallets?.length) return toast({ title: 'Aktarılacak palet bulunmuyor' });
    setExportingApprovalForms(true);
    try {
      const { buildShipmentApprovalWorkbook } = await import('@/lib/shipment-approval-excel');
      let logo: ArrayBuffer | undefined;
      if (fields.heading !== false) {
        const logoResponse = await fetch('/MEDEF_LOGO.png');
        if (!logoResponse.ok) throw new Error('Form logosu yüklenemedi.');
        logo = await logoResponse.arrayBuffer();
      }
      const workbook = await buildShipmentApprovalWorkbook(selected, getShipmentMarking(selected, workOrders), logo, fields);
      const buffer = await workbook.xlsx.writeBuffer();
      const blob = new Blob([buffer], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
      const url = URL.createObjectURL(blob);
      const anchor = document.createElement('a');
      anchor.href = url;
      const suffix = Object.values(fields).includes(false) ? '_Ozel' : '';
      anchor.download = `SevkiyatOnayFormlari_${selected.workOrderNumber.replace(/[^a-zA-Z0-9_-]/g, '-')}${suffix}.xlsx`;
      document.body.appendChild(anchor);
      anchor.click();
      anchor.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
      toast({ title: 'Sevkiyat formları indirildi', description: `${selected.pallets.length} palet ayrı Excel sayfalarına aktarıldı.` });
      setApprovalExportFields(null);
    } catch (error) {
      toast({ title: 'Excel oluşturulamadı', description: messageOf(error), variant: 'destructive' });
    } finally {
      setExportingApprovalForms(false);
    }
  };

  const applyHistoryFilter = () => {
    if (!historyFrom || !historyTo) {
      toast({ title: 'Tarih aralığı eksik', description: 'Başlangıç ve bitiş tarihini seçin.', variant: 'destructive' });
      return;
    }
    if (historyFrom > historyTo) {
      toast({ title: 'Tarih aralığı geçersiz', description: 'Başlangıç tarihi bitiş tarihinden sonra olamaz.', variant: 'destructive' });
      return;
    }
    setAppliedHistoryRange({ from: historyFrom, to: historyTo });
  };

  if (!canViewShipments) {
    return <Card className="mx-auto mt-10 max-w-xl"><CardContent className="p-8 text-center"><h1 className="text-xl font-bold">Sevkiyatlar sayfasına erişim yok</h1><p className="mt-2 text-sm text-muted-foreground">Bu sayfayı görüntülemek için sevkiyat görüntüleme yetkisi gerekir.</p></CardContent></Card>;
  }

  if (!dataLoaded.shipments) {
    return <div className="flex min-h-[55vh] items-center justify-center"><Loader2 className="h-8 w-8 animate-spin text-primary" /></div>;
  }

  return (
    <div className="space-y-3">
      <div className="flex flex-col gap-2.5 rounded-xl border bg-card px-3 py-3 shadow-sm sm:px-4 xl:flex-row xl:items-center xl:justify-between">
        <div className="flex flex-col gap-2 xl:flex-row xl:items-center xl:gap-x-4">
          <div>
            <h1 className="text-lg font-bold tracking-tight sm:text-xl">Sevkiyat Yönetimi</h1>
            <p className="text-xs text-muted-foreground">Palet hazırlama, kalite kontrol, depo transferi ve fabrika çıkışı</p>
          </div>
          <div className="flex flex-nowrap items-center gap-1.5 overflow-x-auto pb-0.5 sm:flex-wrap sm:overflow-visible sm:pb-0">
            <SummaryPill icon={<Truck />} label={shipmentListMode === 'active' ? 'Açık' : 'Tamamlanan'} value={orderedShipments.length.toLocaleString('tr-TR')} tone="blue" />
            <SummaryPill icon={<Layers3 />} label="Palet" value={overall.pallets.toLocaleString('tr-TR')} tone="violet" />
            <SummaryPill icon={<Boxes />} label="Koli" value={overall.boxes.toLocaleString('tr-TR', { maximumFractionDigits: 2 })} tone="amber" />
            <SummaryPill icon={<ShieldCheck />} label="Onaylı" value={overall.qualityApproved.toLocaleString('tr-TR')} tone="emerald" />
            <SummaryPill icon={<Factory />} label="Çıkış" value={overall.exited.toLocaleString('tr-TR')} tone="slate" />
          </div>
        </div>
        <div className="grid grid-cols-2 gap-2 sm:flex sm:flex-wrap sm:items-center">
          <Button variant="outline" size="sm" className="h-9 touch-manipulation sm:h-8" asChild><Link href="/notification-settings?group=shipments"><Bell className="mr-1.5 h-3.5 w-3.5" />Bildirimler</Link></Button>
          {canCreate && <Button variant="outline" size="sm" className="h-9 touch-manipulation sm:h-8" onClick={() => setImportOpen(true)}><Upload className="mr-1.5 h-3.5 w-3.5" />Sevkiyat Yükle</Button>}
          {canCreate && <Button size="sm" className="col-span-2 h-9 touch-manipulation sm:col-span-1 sm:h-8" onClick={() => setCreateOpen(true)}><Plus className="mr-1.5 h-4 w-4" />Yeni Plan</Button>}
        </div>
      </div>

      <div className="space-y-3">
        <Card className="overflow-hidden shadow-sm">
          <CardHeader className="space-y-2 border-b bg-muted/20 px-3.5 py-2.5">
            <div className="flex flex-col gap-2 xl:flex-row xl:items-center xl:justify-between">
              <div className="flex items-center gap-2">
                <CardTitle className="text-sm font-semibold">Sevkiyat Planları</CardTitle>
                <Badge variant="secondary" className="h-5 px-1.5 text-[11px] tabular-nums">{orderedShipments.length}</Badge>
                {isFetchingShipments && <Loader2 className="h-3.5 w-3.5 animate-spin text-primary" />}
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <div className="relative w-full sm:w-[260px]">
                  {globalSearchLoading
                    ? <Loader2 className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 animate-spin text-primary" />
                    : <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" />}
                  <Input value={planSearch} onChange={event => setPlanSearch(event.target.value)} placeholder="Tümünde ara (lot, İE, ürün, müşteri)..." className="h-8 pl-8 pr-7 text-xs" />
                  {planSearch && <Button type="button" variant="ghost" size="icon" className="absolute right-0.5 top-1/2 h-7 w-7 -translate-y-1/2" aria-label="Plan aramasını temizle" onClick={() => setPlanSearch('')}><X className="h-3.5 w-3.5" /></Button>}
                </div>
                <div className="flex rounded-lg border bg-background p-0.5">
                  <Button size="sm" className="h-7 px-2.5 text-xs" variant={shipmentListMode === 'active' ? 'default' : 'ghost'} onClick={() => setShipmentListMode('active')}>Aktif Planlar</Button>
                  <Button size="sm" className="h-7 px-2.5 text-xs" variant={shipmentListMode === 'completed' ? 'default' : 'ghost'} onClick={() => setShipmentListMode('completed')}>Tamamlananlar</Button>
                </div>
                {shipmentListMode === 'completed' && <><Input type="date" value={historyFrom} onChange={event => setHistoryFrom(event.target.value)} className="h-8 w-[135px] text-xs" aria-label="Geçmiş başlangıç tarihi" /><Input type="date" value={historyTo} onChange={event => setHistoryTo(event.target.value)} className="h-8 w-[135px] text-xs" aria-label="Geçmiş bitiş tarihi" /><Button size="sm" className="h-8 text-xs" variant="outline" onClick={applyHistoryFilter}>Geçmişi Getir</Button></>}
              </div>
            </div>
            {shipmentListMode === 'completed' && <p className="text-[11px] text-muted-foreground">Yalnızca seçilen tarih aralığında oluşturulan ve tamamlanan sevkiyatlar yüklenir.</p>}
          </CardHeader>
          <CardContent className="p-2.5">
            <div className="flex snap-x snap-mandatory gap-2.5 overflow-x-auto pb-1">
              {!isFetchingShipments && !globalSearchLoading && normalizedPlanSearch && visibleShipments.length === 0 && <p className="w-full py-4 text-center text-xs text-muted-foreground">Aktif ve tamamlanan tüm sevkiyatlarda “{planSearch.trim()}” ile eşleşen kayıt bulunamadı.</p>}
              {!isFetchingShipments && !normalizedPlanSearch && orderedShipments.length === 0 && <div className="min-w-full"><EmptyState icon={<Truck />} title={shipmentListMode === 'active' ? 'Aktif sevkiyat planı bulunmuyor' : 'Seçilen tarihlerde tamamlanan sevkiyat bulunmuyor'} text={shipmentListMode === 'active' ? 'Yeni bir plan oluşturarak başlayın.' : 'Tarih aralığını değiştirerek geçmiş kayıtlara ulaşabilirsiniz.'} compact /></div>}
              {visibleShipments.map(shipment => {
                const totals = getShipmentPlanningTotals(shipment);
                const matchedLots = normalizedPlanSearch ? getMatchedLotsForShipment(shipment, normalizedPlanSearch) : [];
                return (
                  <button key={shipment.id} type="button" onClick={() => setSelectedId(shipment.id)} className={cn('w-[80vw] max-w-[260px] shrink-0 snap-start rounded-lg border px-3 py-2 text-left transition touch-manipulation hover:border-primary/50 hover:bg-muted/30 sm:w-[250px]', selectedId === shipment.id && 'border-primary bg-primary/5 ring-1 ring-primary/20')}>
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono text-xs font-semibold text-primary">İE {shipment.workOrderNumber}</span>
                      <Badge className={cn('h-4 px-1.5 text-[10px]', statusClass(shipment.status))}>{shipment.status}</Badge>
                    </div>
                    <div className="mt-1 line-clamp-1 text-sm font-semibold">{shipment.shipmentName || shipment.productName || shipment.product || 'Sevkiyat belirtilmedi'}</div>
                    <div className="line-clamp-1 text-[11px] text-muted-foreground">{shipment.customerName}</div>
                    {matchedLots.length > 0 && (
                      <div className="mt-1 flex flex-wrap gap-1">
                        {matchedLots.slice(0, 2).map(lotNo => (
                          <span key={lotNo} className="rounded bg-emerald-500/15 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-emerald-700 dark:text-emerald-300">
                            Lot: {lotNo}
                          </span>
                        ))}
                        {matchedLots.length > 2 && (
                          <span className="rounded bg-emerald-500/15 px-1.5 py-0.5 text-[10px] font-semibold text-emerald-700 dark:text-emerald-300">
                            +{matchedLots.length - 2}
                          </span>
                        )}
                      </div>
                    )}
                    <div className="mt-1.5 flex items-center justify-between text-[11px] text-muted-foreground">
                      <span className="tabular-nums">{shipment.pallets?.length || shipment.palletCount || 0} palet · {totals.boxCount.toLocaleString('tr-TR', { maximumFractionDigits: 2 })} koli</span>
                      <span className="tabular-nums">{new Date(shipment.submissionTimestamp).toLocaleDateString('tr-TR')}</span>
                    </div>
                    <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-muted">
                      <div className={cn('h-full rounded-full transition-all', totals.isOverTarget ? 'bg-rose-600' : totals.completionRate >= 100 ? 'bg-emerald-500' : 'bg-blue-600')} style={{ width: `${Math.max(0, Math.min(100, totals.completionRate))}%` }} />
                    </div>
                  </button>
                );
              })}
            </div>
          </CardContent>
        </Card>

        {!selected ? (
          <Card className="flex items-center justify-center"><EmptyState icon={<Warehouse />} title="Bir sevkiyat seçin" text="Palet çalışma alanı burada açılacaktır." /></Card>
        ) : selected.schemaVersion !== 2 || !selected.pallets ? (
          <LegacyShipmentCard shipment={selected} canManage={canManage} canDelete={canDelete} onInitialize={() => run(() => initializeShipmentPalletPlan(selected.id), 'Palet planı başlatıldı')} onDelete={() => setDeleteTarget({ type: 'shipment', id: selected.id, label: `İE ${selected.workOrderNumber} sevkiyat planı` })} />
        ) : (
          <ShipmentWorkspace
            shipment={selected}
            canManage={canManage}
            canDelete={canDelete}
            canReview={canReview}
            canCompleteProduction={canCompleteProduction}
            canDispatchWarehouse={canDispatchWarehouse}
            canCompleteExit={canCompleteExit}
            canRevertWorkflow={canRevertWorkflow}
            onEdit={updates => run(() => updateShipment(selected.id, updates), 'Sevkiyat bilgileri güncellendi')}
            onDelete={() => setDeleteTarget({ type: 'shipment', id: selected.id, label: `İE ${selected.workOrderNumber} sevkiyat planı` })}
            onAddLot={() => setLotOpen(true)}
            onEditLot={setEditLot}
            onDeleteLot={lot => setDeleteTarget({ type: 'lot', id: lot.id, label: `${lot.lotNumber} lotu` })}
            onAddPallet={() => run(() => addShipmentPallet(selected.id), 'Yeni palet eklendi')}
            onDeletePallet={pallet => setDeleteTarget({ type: 'pallet', id: pallet.id, label: pallet.name })}
            onAllocate={setAllocationPallet}
            onRemoveBoxes={setRemovePallet}
            onTransferBoxes={setTransferPallet}
            onSettings={setSettingsPallet}
            onQr={openQr}
            onPrintQr={printPalletQr}
            onPrintCard={printPallet}
            onPrintAllCards={previewAllPalletCards}
            onApprovalForm={setApprovalPallet}
            onWorkflow={(pallet, status) => setWorkflowTarget({ pallet, status })}
            onBulkExit={targets => run(() => updateShipmentPalletStatus(selected.id, targets, 'Fabrikadan Çıkış Yapıldı'), `${targets.length} paletin fabrika çıkışı kaydedildi`)}
            onRevert={setRevertTarget}
            onPrintReport={printShipmentReport}
            onExportPalletInformation={exportPalletInformation}
            onExportApprovalForms={configure => configure ? setApprovalExportFields({}) : void exportApprovalForms()}
          />
        )}
      </div>

      <Dialog open={approvalExportFields !== null} onOpenChange={open => { if (!open && !exportingApprovalForms) setApprovalExportFields(null); }}>
        <DialogContent className="max-w-sm">
          <DialogHeader>
            <DialogTitle>Excel’e Aktarılacak Alanlar</DialogTitle>
            <DialogDescription>Dosyada görmek istemediğin alanların işaretini kaldır.</DialogDescription>
          </DialogHeader>
          <fieldset className="grid gap-2" aria-label="İsteğe bağlı Excel alanları" disabled={exportingApprovalForms}>
            {approvalExcelFields.map(([key, label]) => (
              <label key={key} className="flex min-h-10 cursor-pointer items-center gap-3 rounded-md border px-3 py-2 text-sm">
                <input className="h-4 w-4 accent-primary" type="checkbox" checked={approvalExportFields?.[key] !== false} onChange={event => {
                  const checked = event.target.checked;
                  setApprovalExportFields(previous => previous === null ? null : { ...previous, [key]: checked });
                }} />
                {label}
              </label>
            ))}
          </fieldset>
          <DialogFooter>
            <Button variant="outline" disabled={exportingApprovalForms} onClick={() => setApprovalExportFields(null)}>Vazgeç</Button>
            <Button disabled={!approvalExportFields || !selected?.pallets?.length || exportingApprovalForms} onClick={() => { if (approvalExportFields) void exportApprovalForms(approvalExportFields); }}>
              {exportingApprovalForms ? 'Hazırlanıyor…' : 'Excel İndir'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
      <PalletCardPrintDialog target={palletPrintTarget} onClose={() => setPalletPrintTarget(null)} />
      <CreateShipmentDialog open={createOpen} onOpenChange={setCreateOpen} workOrders={workOrders} onSave={async data => {
        let createdId = '';
        await run(async () => { createdId = await addShipment(data as Parameters<typeof addShipment>[0]); }, 'Sevkiyat planı oluşturuldu');
        setSelectedId(createdId);
        setCreateOpen(false);
      }} />
      <ImportShipmentDialog open={importOpen} onOpenChange={setImportOpen} workOrders={workOrders} onSave={async data => {
        let createdId = '';
        await run(async () => { createdId = await addShipment(data as Parameters<typeof addShipment>[0]); }, 'Sevkiyat Excel’den yüklendi');
        setSelectedId(createdId);
        setImportOpen(false);
      }} />
      <LotDialog open={lotOpen} onOpenChange={setLotOpen} productName={selected?.productName || selected?.product || ''} onSave={async data => {
        if (!selected) return;
        await run(() => addShipmentLot(selected.id, data), 'Lot sevkiyat planına eklendi');
        setLotOpen(false);
      }} />
      <LotDialog lot={editLot} open={!!editLot} onOpenChange={open => !open && setEditLot(null)} productName={selected?.productName || selected?.product || ''} onSave={async data => {
        if (!selected || !editLot) return;
        await run(() => updateShipmentLot(selected.id, editLot.id, data), 'Lot bilgileri güncellendi');
        setEditLot(null);
      }} />
      <PalletBoxesDialog shipment={selected} pallet={allocationPallet} open={!!allocationPallet} onOpenChange={open => !open && setAllocationPallet(null)} />
      <RemoveBoxesDialog pallet={removePallet} open={!!removePallet} onOpenChange={open => !open && setRemovePallet(null)} onSave={async (lotId, boxCount) => {
        if (!selected || !removePallet) return;
        await run(() => removeShipmentBoxes(selected.id, removePallet.id, lotId, boxCount), 'Koliler paletten çıkarıldı');
        setRemovePallet(null);
      }} />
      <TransferBoxesDialog shipment={selected} pallet={transferPallet} open={!!transferPallet} onOpenChange={open => !open && setTransferPallet(null)} onSave={async (toPalletId, lotId, boxCount) => {
        if (!selected || !transferPallet) return;
        await run(() => transferShipmentBoxes(selected.id, transferPallet.id, toPalletId, lotId, boxCount), 'Koliler diğer palete taşındı');
        setTransferPallet(null);
      }} />
      <PalletSettingsDialog key={settingsPallet?.id} shipment={selected} pallet={settingsPallet} open={!!settingsPallet} onOpenChange={open => !open && setSettingsPallet(null)} onSave={async values => {
        if (!selected || !settingsPallet) return;
        await run(() => updateShipmentPallet(selected.id, settingsPallet.id, values), 'Palet bilgileri güncellendi');
        setSettingsPallet(null);
      }} />
      <PalletApprovalFormDialog shipment={selected} pallet={approvalPallet} open={!!approvalPallet} canEdit={canManage} onOpenChange={open => !open && setApprovalPallet(null)} onSave={async values => {
        if (!selected || !approvalPallet) return;
        await run(() => updateShipmentPallet(selected.id, approvalPallet.id, { approvalForm: values }), 'Sevkiyat onay formu bilgileri kaydedildi');
      }} onPrint={values => approvalPallet && printPalletApprovalForm(approvalPallet, values)} />
      <QrDialog shipment={selected} pallet={qrPallet} dataUrl={qrDataUrl} marking={selected ? getShipmentMarking(selected, workOrders) : ''} open={!!qrPallet} onOpenChange={open => !open && setQrPallet(null)} onPrintQr={() => qrPallet && printPalletQr(qrPallet)} onPrintCard={() => qrPallet && printPallet(qrPallet)} />
      <PalletWorkflowDialog target={workflowTarget} open={!!workflowTarget} onOpenChange={open => !open && setWorkflowTarget(null)} onConfirm={async notes => {
        if (!selected || !workflowTarget) return;
        await run(() => updateShipmentPalletStatus(selected.id, workflowTarget.pallet.id, workflowTarget.status, notes), `${workflowTarget.pallet.name} durumu güncellendi`);
        setWorkflowTarget(null);
      }} />
      <RevertPalletWorkflowDialog pallet={revertTarget} open={!!revertTarget} onOpenChange={open => !open && setRevertTarget(null)} onConfirm={async reason => {
        if (!selected || !revertTarget) return;
        await run(() => revertShipmentPalletStatus(selected.id, revertTarget.id, reason), `${revertTarget.name} bir önceki aşamaya alındı`);
        setRevertTarget(null);
      }} />

      <AlertDialog open={!!deleteTarget} onOpenChange={open => !open && setDeleteTarget(null)}>
        <AlertDialogContent>
          <AlertDialogHeader><AlertDialogTitle>{deleteTarget?.label} kaldırılsın mı?</AlertDialogTitle><AlertDialogDescription>{deleteTarget?.type === 'shipment' ? 'Bu işlem sevkiyat planını ve içindeki lot/palet bilgilerini kalıcı olarak siler; geri alınamaz.' : 'Bu işlem ilgili plan içeriğini güncelleyecektir. Palet kaldırılırsa üzerindeki koliler tekrar dağıtılabilir lot miktarına döner.'}</AlertDialogDescription></AlertDialogHeader>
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

function ShipmentWorkspace({ shipment, canManage, canDelete, canReview, canCompleteProduction, canDispatchWarehouse, canCompleteExit, canRevertWorkflow, onEdit, onDelete, onAddLot, onEditLot, onDeleteLot, onAddPallet, onDeletePallet, onAllocate, onRemoveBoxes, onTransferBoxes, onSettings, onQr, onPrintQr, onPrintCard, onPrintAllCards, onApprovalForm, onWorkflow, onBulkExit, onRevert, onPrintReport, onExportPalletInformation, onExportApprovalForms }: {
  shipment: Shipment;
  canManage: boolean;
  canDelete: boolean;
  canReview: boolean;
  canCompleteProduction: boolean;
  canDispatchWarehouse: boolean;
  canCompleteExit: boolean;
  canRevertWorkflow: boolean;
  onEdit: (updates: Partial<Shipment>) => Promise<void>;
  onDelete: () => void;
  onAddLot: () => void;
  onEditLot: (lot: ShipmentLot) => void;
  onDeleteLot: (lot: ShipmentLot) => void;
  onAddPallet: () => void;
  onDeletePallet: (pallet: ShipmentPallet) => void;
  onAllocate: (pallet: ShipmentPallet) => void;
  onRemoveBoxes: (pallet: ShipmentPallet) => void;
  onTransferBoxes: (pallet: ShipmentPallet) => void;
  onSettings: (pallet: ShipmentPallet) => void;
  onQr: (pallet: ShipmentPallet) => void;
  onPrintQr: (pallet: ShipmentPallet) => void;
  onPrintCard: (pallet: ShipmentPallet) => void;
  onPrintAllCards: () => void;
  onApprovalForm: (pallet: ShipmentPallet) => void;
  onWorkflow: (pallet: ShipmentPallet, status: ShipmentPalletStatus) => void;
  onBulkExit: (targets: readonly ShipmentExitTarget[]) => Promise<void>;
  onRevert: (pallet: ShipmentPallet) => void;
  onPrintReport: () => void;
  onExportPalletInformation: () => void;
  onExportApprovalForms: (configure?: boolean) => void;
}) {
  const totals = getShipmentPlanningTotals(shipment);
  const pallets = shipment.pallets || [];
  const exitedCount = pallets.filter(pallet => getPalletStatus(pallet) === 'Fabrikadan Çıkış Yapıldı').length;
  const qualityCount = pallets.filter(pallet => ['Kalite Onaylandı', 'Depoya Sevk Edildi', 'Fabrikadan Çıkış Yapıldı'].includes(getPalletStatus(pallet))).length;
  const reportReady = pallets.length > 0 && totals.unallocatedQuantity === 0 && exitedCount === pallets.length;
  const lots = shipment.lots || [];
  const pendingLots = lots.filter(lot => getLotRemainingQuantity(shipment, lot) > 0);
  const distributedLots = lots.filter(lot => getLotRemainingQuantity(shipment, lot) === 0);
  const [witnessOpen, setWitnessOpen] = React.useState(false);
  const [certificatesOpen, setCertificatesOpen] = React.useState(false);
  const [lotSearch, setLotSearch] = React.useState('');
  const [palletView, setPalletView] = React.useState<'cards' | 'table'>('cards');
  const [showPalletVisual, setShowPalletVisual] = React.useState(true);
  const [palletStatusFilter, setPalletStatusFilter] = React.useState<'all' | ShipmentPalletStatus>('all');
  const [palletAlertFilter, setPalletAlertFilter] = React.useState<null | 'empty' | 'missing_witness'>(null);
  const [showLotPanel, setShowLotPanel] = React.useState(true);
  const [mobileSection, setMobileSection] = React.useState<'pallets' | 'lots'>('pallets');
  const prefsLoaded = React.useRef(false);
  React.useEffect(() => { setLotSearch(''); setPalletStatusFilter('all'); setPalletAlertFilter(null); }, [shipment.id]);
  React.useEffect(() => {
    try {
      const saved = JSON.parse(window.localStorage.getItem('shipments-view-prefs') || '{}');
      if (saved.palletView === 'cards' || saved.palletView === 'table') setPalletView(saved.palletView);
      if (typeof saved.showPalletVisual === 'boolean') setShowPalletVisual(saved.showPalletVisual);
      if (typeof saved.showLotPanel === 'boolean') setShowLotPanel(saved.showLotPanel);
    } catch { /* tercih okunamazsa varsayılanlar kullanılır */ }
    prefsLoaded.current = true;
  }, []);
  React.useEffect(() => {
    if (!prefsLoaded.current) return;
    try { window.localStorage.setItem('shipments-view-prefs', JSON.stringify({ palletView, showPalletVisual, showLotPanel })); } catch { /* yoksay */ }
  }, [palletView, showPalletVisual, showLotPanel]);
  const normalizedLotQuery = lotSearch.trim().toLocaleLowerCase('tr-TR');
  const matchesLotQuery = (lotNumber: string, productName?: string) => {
    if (!normalizedLotQuery) return true;
    return lotNumber.toLocaleLowerCase('tr-TR').includes(normalizedLotQuery) ||
      (productName || '').toLocaleLowerCase('tr-TR').includes(normalizedLotQuery);
  };
  const filteredPendingLots = normalizedLotQuery
    ? pendingLots.filter(lot => matchesLotQuery(lot.lotNumber, lot.productName))
    : pendingLots;
  const filteredDistributedLots = normalizedLotQuery
    ? distributedLots.filter(lot => matchesLotQuery(lot.lotNumber, lot.productName))
    : distributedLots;
  const lotFilteredPallets = normalizedLotQuery
    ? pallets.filter(pallet => pallet.allocations.some(item => matchesLotQuery(item.lotNumber, item.productName)))
    : pallets;
  const statusCounts = lotFilteredPallets.reduce<Record<string, number>>((acc, pallet) => {
    const key = getPalletStatus(pallet);
    acc[key] = (acc[key] || 0) + 1;
    return acc;
  }, {});
  const statusFilterOptions: Array<{ value: ShipmentPalletStatus; label: string }> = [
    { value: 'Hazırlanıyor', label: 'Hazırlanıyor' },
    { value: 'Üretim Tamamlandı', label: 'Kalite Bekliyor' },
    { value: 'Kalite Reddedildi', label: 'Reddedildi' },
    { value: 'Kalite Onaylandı', label: 'Kalite Onaylı' },
    { value: 'Depoya Sevk Edildi', label: 'Depoda' },
    { value: 'Fabrikadan Çıkış Yapıldı', label: 'Çıkış Yapıldı' },
  ];
  const hasMissingWitnessSample = (pallet: ShipmentPallet) => {
    const grouped = groupPalletAllocations(pallet.allocations);
    return grouped.length > 0 && grouped.some(item => pallet.witnessSamplesCollectedByLot?.[item.lotId] !== true);
  };
  const emptyPalletCount = pallets.filter(pallet => pallet.allocations.length === 0).length;
  const missingWitnessCount = pallets.filter(hasMissingWitnessSample).length;
  const rejectedPalletCount = pallets.filter(pallet => getPalletStatus(pallet) === 'Kalite Reddedildi').length;
  const pendingQualityCount = pallets.filter(pallet => getPalletStatus(pallet) === 'Üretim Tamamlandı').length;
  const hasAnyAlert = totals.isOverTarget || emptyPalletCount > 0 || missingWitnessCount > 0 || rejectedPalletCount > 0 || pendingQualityCount > 0 || pendingLots.length > 0;

  const statusFilteredPallets = palletStatusFilter === 'all'
    ? lotFilteredPallets
    : lotFilteredPallets.filter(pallet => getPalletStatus(pallet) === palletStatusFilter);
  const filteredPallets = palletAlertFilter === 'empty'
    ? statusFilteredPallets.filter(pallet => pallet.allocations.length === 0)
    : palletAlertFilter === 'missing_witness'
      ? statusFilteredPallets.filter(hasMissingWitnessSample)
      : statusFilteredPallets;
  return (
    <div className="min-w-0 space-y-3">
      <WitnessSampleDialog shipment={shipment} open={witnessOpen} onOpenChange={setWitnessOpen} />
      <QualityCertificatesDialog shipment={shipment} open={certificatesOpen} onOpenChange={setCertificatesOpen} />
      <Card className="overflow-hidden shadow-sm">
        <CardContent className="space-y-3 p-3.5">
          <div className="flex flex-col gap-2.5 lg:flex-row lg:items-center lg:justify-between">
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="font-mono text-xs font-semibold text-primary">İE {shipment.workOrderNumber}</span>
                <Badge className={cn('h-5 px-1.5 text-[10px]', statusClass(shipment.status))}>{shipment.status}</Badge>
                <Badge variant="outline" className="h-5 px-1.5 font-mono text-[10px]">SKU {shipment.sku || '—'}</Badge>
                <span className="text-xs text-muted-foreground">· {shipment.customerName} · {shipment.operatorName}</span>
              </div>
              <h2 className="mt-1 truncate text-lg font-bold">{shipment.shipmentName || shipment.productName || shipment.product || 'Sevkiyat belirtilmedi'}</h2>
              {shipment.shipmentName && (shipment.productName || shipment.product) && (
                <div className="truncate text-xs text-muted-foreground">Ürün: {shipment.productName || shipment.product}</div>
              )}
            </div>
            <div className="flex flex-wrap items-center gap-1.5">
              <Button size="sm" variant={reportReady ? 'default' : 'outline'} disabled={!reportReady} onClick={onPrintReport} title={reportReady ? 'Nihai sevkiyat raporunu yazdır' : 'Tüm lotlar dağıtılıp palet çıkışları tamamlandığında açılır'}><FileCheck2 className="mr-1.5 h-3.5 w-3.5" />Sevkiyat Raporu</Button>
              {canManage && <ShipmentEditDialog shipment={shipment} onSave={onEdit} />}
              <Button size="sm" variant="outline" onClick={() => setCertificatesOpen(true)}><Award className="mr-1.5 h-3.5 w-3.5" />Kalite Sertifikaları</Button>
              <DropdownMenu><DropdownMenuTrigger asChild><Button variant="outline" size="icon" className="h-8 w-8" aria-label="Plan işlemleri"><MoreHorizontal className="h-4 w-4" /></Button></DropdownMenuTrigger><DropdownMenuContent align="end"><DropdownMenuLabel>Plan İşlemleri</DropdownMenuLabel><DropdownMenuSeparator /><DropdownMenuItem disabled={!pallets.length} onSelect={onPrintAllCards}><Printer className="mr-2 h-4 w-4" />Tüm Palet Kartlarını Yazdır</DropdownMenuItem><DropdownMenuItem onSelect={() => setWitnessOpen(true)}><ShieldCheck className="mr-2 h-4 w-4" />Şahit Numune Bilgileri</DropdownMenuItem><DropdownMenuItem onSelect={onExportPalletInformation}><Download className="mr-2 h-4 w-4" />Palet bilgilerini Excel'e aktar</DropdownMenuItem><DropdownMenuItem disabled={!pallets.length} onSelect={() => onExportApprovalForms()}><FileCheck2 className="mr-2 h-4 w-4" />Sevkiyat formlarını Excel'e aktar</DropdownMenuItem><DropdownMenuItem disabled={!pallets.length} onSelect={() => onExportApprovalForms(true)}><Settings2 className="mr-2 h-4 w-4" />Alan Seçerek Excel’e Aktar</DropdownMenuItem>{canDelete && <DropdownMenuItem className="text-destructive" onSelect={onDelete}><Trash2 className="mr-2 h-4 w-4" />Sevkiyat planını sil</DropdownMenuItem>}</DropdownMenuContent></DropdownMenu>
            </div>
          </div>

          <div className="grid grid-cols-3 gap-1.5 sm:grid-cols-4 sm:gap-2 xl:grid-cols-7">
            <Metric label="Palet" value={`${shipment.pallets?.length || 0}`} icon={<Layers3 />} />
            <Metric label="Koli" value={`${totals.boxCount.toLocaleString('tr-TR', { maximumFractionDigits: 2 })}`} icon={<Boxes />} />
            <Metric label="Dağıtılan" value={`${totals.allocatedQuantity.toLocaleString('tr-TR')}`} icon={<Package />} />
            <Metric label="Kalan" value={`${totals.remainingQuantity.toLocaleString('tr-TR')}`} icon={<CircleGauge />} />
            <Metric label="Kalite Onaylı" value={`${qualityCount}/${pallets.length}`} icon={<ShieldCheck />} />
            <Metric label="Fabrika Çıkışı" value={`${exitedCount}/${pallets.length}`} icon={<Factory />} />
            <div className="col-span-3 sm:col-span-1"><Metric label="Şahit Numune" value={totals.witnessSampleCount.toLocaleString('tr-TR')} icon={<ShieldCheck />} /></div>
          </div>

          <div className={cn('rounded-lg border px-3 py-2 transition-colors', totals.isOverTarget ? 'border-rose-300 bg-rose-50/50 dark:border-rose-900/60 dark:bg-rose-950/20' : 'bg-muted/20')}>
            <div className="mb-1.5 flex flex-wrap items-center justify-between gap-2 text-xs">
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-semibold text-foreground">Sevkiyat Ürün Dağıtım İlerlemesi</span>
                <span className={cn('rounded bg-background px-1.5 py-0.5 font-mono text-[11px] tabular-nums ring-1', totals.isOverTarget ? 'text-rose-700 ring-rose-300 dark:text-rose-400 dark:ring-rose-800' : 'text-muted-foreground ring-border')}>
                  {totals.allocatedQuantity.toLocaleString('tr-TR')} / {totals.targetQuantity.toLocaleString('tr-TR')} adet
                </span>
              </div>
              <div className="flex items-center gap-2">
                {totals.isOverTarget ? (
                  <span className="inline-flex items-center gap-1 rounded-full bg-rose-500/15 px-2 py-0.5 text-[11px] font-semibold text-rose-700 dark:text-rose-400">
                    Hedef aşıldı (+{totals.exceededQuantity.toLocaleString('tr-TR')} adet)
                  </span>
                ) : totals.remainingQuantity > 0 ? (
                  <span className="text-[11px] text-muted-foreground">Kalan: <strong className="tabular-nums text-foreground">{totals.remainingQuantity.toLocaleString('tr-TR')}</strong> adet</span>
                ) : totals.targetQuantity > 0 ? (
                  <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/15 px-2 py-0.5 text-[11px] font-semibold text-emerald-700 dark:text-emerald-400">Hedef tamamlandı</span>
                ) : null}
                <span className={cn('rounded-full px-2 py-0.5 font-mono text-xs font-bold tabular-nums', totals.isOverTarget ? 'bg-rose-500/15 text-rose-700 dark:text-rose-400' : totals.completionRate >= 100 ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-400' : 'bg-blue-500/15 text-blue-700 dark:text-blue-400')}>
                  %{(totals.isOverTarget ? totals.rawCompletionRate : totals.completionRate).toLocaleString('tr-TR', { maximumFractionDigits: 1 })}
                </span>
              </div>
            </div>
            <div className="h-2 w-full overflow-hidden rounded-full bg-muted">
              <div
                className={cn('h-full rounded-full transition-all duration-500', totals.isOverTarget ? 'bg-rose-600' : totals.completionRate >= 100 ? 'bg-emerald-500' : 'bg-blue-600')}
                style={{ width: `${Math.max(0, Math.min(100, totals.completionRate))}%` }}
              />
            </div>
          </div>

          {pallets.length > 0 && hasAnyAlert && (
            <div className="flex flex-wrap items-center gap-1.5 rounded-lg border border-amber-200/80 bg-amber-50/40 px-2.5 py-2 text-xs dark:border-amber-900/50 dark:bg-amber-950/20">
              <span className="inline-flex items-center gap-1 pr-1 text-[11px] font-semibold text-amber-900 dark:text-amber-300">
                <AlertTriangle className="h-3.5 w-3.5" />Kontrol:
              </span>
              {totals.isOverTarget && (
                <span className="inline-flex items-center gap-1 rounded-full bg-rose-500/15 px-2 py-0.5 text-[11px] font-semibold text-rose-700 dark:text-rose-400">
                  Hedef aşıldı (+{totals.exceededQuantity.toLocaleString('tr-TR')})
                </span>
              )}
              {rejectedPalletCount > 0 && (
                <button
                  type="button"
                  onClick={() => { setPalletAlertFilter(null); setPalletStatusFilter(current => current === 'Kalite Reddedildi' ? 'all' : 'Kalite Reddedildi'); }}
                  className={cn('inline-flex items-center gap-1 rounded-full bg-red-100 px-2 py-0.5 text-[11px] font-semibold text-red-800 transition hover:bg-red-200/80', palletStatusFilter === 'Kalite Reddedildi' && 'ring-2 ring-red-500')}
                >
                  Kalite reddedildi: {rejectedPalletCount}
                </button>
              )}
              {emptyPalletCount > 0 && (
                <button
                  type="button"
                  onClick={() => { setPalletStatusFilter('all'); setPalletAlertFilter(current => current === 'empty' ? null : 'empty'); }}
                  className={cn('inline-flex items-center gap-1 rounded-full bg-amber-100 px-2 py-0.5 text-[11px] font-semibold text-amber-900 transition hover:bg-amber-200/80', palletAlertFilter === 'empty' && 'ring-2 ring-amber-600')}
                >
                  Boş palet: {emptyPalletCount}
                </button>
              )}
              {missingWitnessCount > 0 && (
                <button
                  type="button"
                  onClick={() => { setPalletStatusFilter('all'); setPalletAlertFilter(current => current === 'missing_witness' ? null : 'missing_witness'); }}
                  className={cn('inline-flex items-center gap-1 rounded-full bg-violet-100 px-2 py-0.5 text-[11px] font-semibold text-violet-800 transition hover:bg-violet-200/80', palletAlertFilter === 'missing_witness' && 'ring-2 ring-violet-600')}
                >
                  Şahit numune eksik: {missingWitnessCount} palet
                </button>
              )}
              {pendingQualityCount > 0 && (
                <button
                  type="button"
                  onClick={() => { setPalletAlertFilter(null); setPalletStatusFilter(current => current === 'Üretim Tamamlandı' ? 'all' : 'Üretim Tamamlandı'); }}
                  className={cn('inline-flex items-center gap-1 rounded-full bg-blue-100 px-2 py-0.5 text-[11px] font-semibold text-blue-800 transition hover:bg-blue-200/80', palletStatusFilter === 'Üretim Tamamlandı' && 'ring-2 ring-blue-600')}
                >
                  Kalite bekliyor: {pendingQualityCount}
                </button>
              )}
              {pendingLots.length > 0 && (
                <button
                  type="button"
                  onClick={() => { setShowLotPanel(true); setMobileSection('lots'); }}
                  className="inline-flex shrink-0 items-center gap-1 rounded-full bg-slate-200/80 px-2 py-0.5 text-[11px] font-semibold text-slate-800 transition hover:bg-slate-300/80 dark:bg-slate-800 dark:text-slate-200"
                >
                  Dağıtılmamış lot: {pendingLots.length}
                </button>
              )}
              {(palletAlertFilter || palletStatusFilter !== 'all') && (
                <button
                  type="button"
                  onClick={() => { setPalletAlertFilter(null); setPalletStatusFilter('all'); }}
                  className="ml-auto inline-flex items-center gap-1 rounded-full border bg-background px-2 py-0.5 text-[11px] font-medium text-muted-foreground hover:text-foreground"
                >
                  <X className="h-3 w-3" />Filtreyi temizle
                </button>
              )}
            </div>
          )}
        </CardContent>
      </Card>

      <div className="grid grid-cols-2 gap-1.5 rounded-xl border bg-muted/40 p-1 lg:hidden">
        <button
          type="button"
          onClick={() => setMobileSection('pallets')}
          className={cn('flex h-10 items-center justify-center gap-1.5 rounded-lg text-xs font-semibold transition touch-manipulation', mobileSection === 'pallets' ? 'bg-background text-foreground shadow-sm' : 'text-muted-foreground')}
        >
          <Layers3 className="h-4 w-4" />Paletler ({filteredPallets.length})
        </button>
        <button
          type="button"
          onClick={() => setMobileSection('lots')}
          className={cn('flex h-10 items-center justify-center gap-1.5 rounded-lg text-xs font-semibold transition touch-manipulation', mobileSection === 'lots' ? 'bg-background text-foreground shadow-sm' : 'text-muted-foreground')}
        >
          <ClipboardList className="h-4 w-4" />Lot Havuzu ({pendingLots.length})
        </button>
      </div>

      <div className={cn('grid gap-3.5', showLotPanel && 'lg:grid-cols-[290px_minmax(0,1fr)]')}>
        <div className={cn('h-fit space-y-2.5 lg:sticky lg:top-3 lg:max-h-[calc(100vh-1.5rem)] lg:overflow-y-auto', mobileSection !== 'lots' ? 'hidden' : 'block', showLotPanel ? 'lg:block' : 'lg:hidden')}>
          <Card className="overflow-hidden shadow-sm">
            <CardHeader className="border-b bg-muted/20 px-3 py-2.5"><div className="flex items-center justify-between gap-2"><CardTitle className="text-sm font-semibold">Lot Havuzu</CardTitle><div className="flex items-center gap-1.5"><Badge variant="outline" className="h-5 px-1.5 text-[11px] tabular-nums">{filteredPendingLots.length}</Badge>{canManage && <Button size="sm" className="h-7 px-2 text-xs" onClick={onAddLot}><Plus className="mr-1 h-3.5 w-3.5" />Lot Ekle</Button>}</div></div></CardHeader>
            <CardContent className="space-y-2 p-2.5">
              {lots.length === 0 && <EmptyState icon={<ClipboardList />} title="Lot eklenmedi" text="Paletlere dağıtılacak ürün lotlarını ekleyin." compact />}
              {lots.length > 0 && pendingLots.length === 0 && !normalizedLotQuery && <div className="rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2.5 text-center text-xs font-medium text-emerald-800"><CheckCircle2 className="mx-auto mb-1 h-4 w-4" />Tüm lotlar paletlere dağıtıldı.</div>}
              {normalizedLotQuery && filteredPendingLots.length === 0 && <p className="py-3 text-center text-xs text-muted-foreground">Bekleyen lotlarda eşleşme bulunamadı.</p>}
              {filteredPendingLots.map(lot => <ShipmentLotCard key={lot.id} shipment={shipment} lot={lot} canManage={canManage} canDelete={canDelete} onEdit={onEditLot} onDelete={onDeleteLot} />)}
            </CardContent>
          </Card>

          {filteredDistributedLots.length > 0 && (
            <Card className="overflow-hidden border-emerald-200 shadow-sm">
              <details open={Boolean(normalizedLotQuery) || undefined}>
                <summary className="flex cursor-pointer list-none items-center justify-between gap-2 bg-emerald-50 px-3 py-2 text-xs font-semibold text-emerald-900">
                  <span className="flex items-center gap-1.5"><CheckCircle2 className="h-3.5 w-3.5" />Dağıtılan Lotlar</span>
                  <Badge className="h-5 bg-emerald-600 px-1.5 text-[11px] hover:bg-emerald-600">{filteredDistributedLots.length}</Badge>
                </summary>
                <CardContent className="space-y-2 p-2.5">
                  {filteredDistributedLots.map(lot => <ShipmentLotCard key={lot.id} shipment={shipment} lot={lot} canManage={canManage} canDelete={canDelete} onEdit={onEditLot} onDelete={onDeleteLot} completed />)}
                </CardContent>
              </details>
            </Card>
          )}
        </div>

        <div className={cn('min-w-0 space-y-2.5', mobileSection !== 'pallets' && 'hidden lg:block')}>
          <div className="flex flex-col gap-2 rounded-xl border bg-card px-3 py-2 shadow-sm sm:flex-row sm:flex-wrap sm:items-center sm:justify-between">
            <div className="flex min-w-0 flex-1 flex-wrap items-center gap-2">
              <h3 className="hidden text-sm font-semibold lg:block">Paletler <span className="font-normal text-muted-foreground">({filteredPallets.length})</span></h3>
              <div className="relative w-full flex-1 sm:min-w-[200px] sm:max-w-[280px]">
                <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" />
                <Input
                  value={lotSearch}
                  onChange={event => setLotSearch(event.target.value)}
                  placeholder="Lot veya ürün ara..."
                  className="h-9 pl-8 pr-7 font-mono text-xs sm:h-8"
                />
                {lotSearch && (
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    className="absolute right-0.5 top-1/2 h-7 w-7 -translate-y-1/2 text-muted-foreground hover:text-foreground"
                    aria-label="Lot aramasını temizle"
                    onClick={() => setLotSearch('')}
                  >
                    <X className="h-3.5 w-3.5" />
                  </Button>
                )}
              </div>
              {normalizedLotQuery && (
                <div className="flex items-center gap-1 text-[11px]">
                  <Badge variant="secondary" className="h-5 px-1.5 text-[10px] tabular-nums">{filteredPendingLots.length + filteredDistributedLots.length} lot</Badge>
                  <Badge variant="secondary" className="h-5 px-1.5 text-[10px] tabular-nums">{filteredPallets.length} palet</Badge>
                </div>
              )}
            </div>
            <div className="flex flex-wrap items-center justify-between gap-1.5 sm:justify-end">
              <Button
                type="button"
                size="sm"
                variant={showLotPanel ? 'outline' : 'secondary'}
                className="hidden h-8 px-2 text-xs lg:inline-flex"
                onClick={() => setShowLotPanel(value => !value)}
                title={showLotPanel ? 'Lot havuzunu gizle, paletlere tam genişlik ver' : 'Lot havuzunu göster'}
              >
                <ClipboardList className="mr-1.5 h-3.5 w-3.5" />
                {showLotPanel ? 'Lot Havuzunu Gizle' : `Lot Havuzu (${pendingLots.length})`}
              </Button>
              {palletView === 'cards' && (
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  className="h-9 px-2.5 text-xs touch-manipulation sm:h-8 sm:px-2"
                  onClick={() => setShowPalletVisual(value => !value)}
                  title={showPalletVisual ? 'Palet görsellerini gizle' : 'Palet görsellerini göster'}
                >
                  {showPalletVisual ? <EyeOff className="mr-1.5 h-3.5 w-3.5" /> : <Eye className="mr-1.5 h-3.5 w-3.5" />}
                  {showPalletVisual ? 'Görseli Gizle' : 'Görseli Göster'}
                </Button>
              )}
              <div className="flex rounded-md border bg-muted/40 p-0.5">
                <Button type="button" size="sm" variant={palletView === 'cards' ? 'default' : 'ghost'} className="h-8 px-2.5 text-xs sm:h-7 sm:px-2" onClick={() => setPalletView('cards')} title="Kart görünümü"><LayoutGrid className="h-3.5 w-3.5" /></Button>
                <Button type="button" size="sm" variant={palletView === 'table' ? 'default' : 'ghost'} className="h-8 px-2.5 text-xs sm:h-7 sm:px-2" onClick={() => setPalletView('table')} title="Kompakt liste görünümü"><List className="h-3.5 w-3.5" /></Button>
              </div>
              {canCompleteExit && <BulkPalletExit key={shipment.id} pallets={pallets} onConfirm={onBulkExit} />}
              {canManage && <Button size="sm" variant="outline" className="h-9 text-xs touch-manipulation sm:h-8" onClick={onAddPallet}><Plus className="mr-1.5 h-3.5 w-3.5" />Palet Ekle</Button>}
            </div>
          </div>

          {pallets.length > 0 && (
            <div className="flex flex-nowrap items-center gap-1.5 overflow-x-auto pb-1 sm:flex-wrap sm:overflow-visible sm:pb-0">
              <button type="button" onClick={() => { setPalletStatusFilter('all'); setPalletAlertFilter(null); }} className={cn('inline-flex h-8 shrink-0 items-center gap-1.5 rounded-full border px-2.5 text-xs font-medium transition touch-manipulation sm:h-7', palletStatusFilter === 'all' && !palletAlertFilter ? 'border-primary bg-primary text-primary-foreground' : 'bg-card hover:bg-muted')}>
                Tümü <span className="tabular-nums opacity-80">{lotFilteredPallets.length}</span>
              </button>
              {statusFilterOptions.filter(option => (statusCounts[option.value] || 0) > 0 || palletStatusFilter === option.value).map(option => (
                <button key={option.value} type="button" onClick={() => { setPalletAlertFilter(null); setPalletStatusFilter(current => current === option.value ? 'all' : option.value); }} className={cn('inline-flex h-8 shrink-0 items-center gap-1.5 rounded-full border px-2.5 text-xs font-medium transition touch-manipulation sm:h-7', palletStatusFilter === option.value ? 'border-primary ring-2 ring-primary/30' : 'hover:opacity-80', palletStatusClass(option.value))}>
                  {option.label} <span className="tabular-nums opacity-80">{statusCounts[option.value] || 0}</span>
                </button>
              ))}
              {palletAlertFilter && (
                <button type="button" onClick={() => setPalletAlertFilter(null)} className="inline-flex h-8 shrink-0 items-center gap-1 rounded-full border border-amber-400 bg-amber-100 px-2.5 text-xs font-semibold text-amber-900 sm:h-7">
                  {palletAlertFilter === 'empty' ? 'Boş paletler' : 'Şahit numune eksik'}
                  <X className="h-3 w-3" />
                </button>
              )}
            </div>
          )}

          {pallets.length === 0 ? (
            <Card><EmptyState icon={<Layers3 />} title="Palet bulunmuyor" text="Bu sevkiyata yeni bir palet ekleyin." compact /></Card>
          ) : filteredPallets.length === 0 ? (
            <Card><EmptyState icon={<Search />} title="Eşleşen palet bulunamadı" text={normalizedLotQuery && lotFilteredPallets.length === 0 ? `“${lotSearch.trim()}” lotunu içeren palet bulunmuyor.` : 'Seçili durum filtresine uygun palet bulunmuyor.'} compact /></Card>
          ) : palletView === 'table' ? (
            <PalletCompactTable
              shipment={shipment}
              pallets={filteredPallets}
              highlightLotQuery={normalizedLotQuery}
              canManage={canManage}
              canReview={canReview}
              canCompleteProduction={canCompleteProduction}
              canDispatchWarehouse={canDispatchWarehouse}
              canCompleteExit={canCompleteExit}
              onAllocate={onAllocate}
              onRemove={onRemoveBoxes}
              onTransfer={onTransferBoxes}
              canTransfer={pallets.length > 1}
              onQr={onQr}
              onPrintCard={onPrintCard}
              onApprovalForm={onApprovalForm}
              onWorkflow={onWorkflow}
            />
          ) : (
            <div className="grid gap-2.5 xl:grid-cols-2 2xl:grid-cols-3 min-[1800px]:grid-cols-4">
              {filteredPallets.map(pallet => (
                <PalletCard
                  key={pallet.id}
                  shipment={shipment}
                  pallet={pallet}
                  showVisual={showPalletVisual}
                  highlightLotQuery={normalizedLotQuery}
                  canManage={canManage}
                  canDelete={canDelete}
                  canReview={canReview}
                  canCompleteProduction={canCompleteProduction}
                  canDispatchWarehouse={canDispatchWarehouse}
                  canCompleteExit={canCompleteExit}
                  canRevertWorkflow={canRevertWorkflow}
                  onAllocate={() => onAllocate(pallet)}
                  onRemove={() => onRemoveBoxes(pallet)}
                  onTransfer={() => onTransferBoxes(pallet)}
                  canTransfer={pallets.length > 1}
                  onSettings={() => onSettings(pallet)}
                  onQr={() => onQr(pallet)}
                  onPrintQr={() => onPrintQr(pallet)}
                  onPrintCard={() => onPrintCard(pallet)}
                  onApprovalForm={() => onApprovalForm(pallet)}
                  onDelete={() => onDeletePallet(pallet)}
                  onWorkflow={status => onWorkflow(pallet, status)}
                  onRevert={() => onRevert(pallet)}
                />
              ))}
            </div>
          )}
        </div>
      </div>

      {!!shipment.activityHistory?.length && <Card><CardHeader className="border-b bg-muted/20 px-3.5 py-2.5"><CardTitle className="flex items-center gap-2 text-sm"><History className="h-3.5 w-3.5" />Son İşlemler</CardTitle></CardHeader><CardContent className="divide-y p-0">{[...shipment.activityHistory].reverse().slice(0, 8).map(item => <div key={item.id} className="flex flex-col gap-0.5 px-3.5 py-2 sm:flex-row sm:items-center sm:justify-between"><div className="min-w-0"><span className="text-xs font-medium">{item.detail}</span> <span className="text-[11px] text-muted-foreground">· {item.userName}</span></div><div className="shrink-0 text-[11px] text-muted-foreground">{new Date(item.timestamp).toLocaleString('tr-TR')}</div></div>)}</CardContent></Card>}
    </div>
  );
}

function ShipmentLotCard({ shipment, lot, canManage, canDelete, onEdit, onDelete, completed = false }: { shipment: Shipment; lot: ShipmentLot; canManage: boolean; canDelete: boolean; onEdit: (lot: ShipmentLot) => void; onDelete: (lot: ShipmentLot) => void; completed?: boolean }) {
  const allocated = getLotAllocatedQuantity(shipment, lot.id);
  const remaining = getLotRemainingQuantity(shipment, lot);
  const rate = lot.quantity ? (allocated / lot.quantity) * 100 : 0;
  return (
    <div className={cn('rounded-lg border bg-card p-2.5', completed && 'border-emerald-200')}>
      <div className="flex items-start justify-between gap-1.5">
        <div className="min-w-0">
          <div className="flex items-center gap-1"><div className="truncate font-mono text-xs font-semibold text-primary">{lot.lotNumber}</div>{completed && <CheckCircle2 className="h-3 w-3 shrink-0 text-emerald-600" />}</div>
          <div className="truncate text-[11px] text-muted-foreground">{lot.productName}</div>
        </div>
        {(canManage || canDelete) && <div className="flex shrink-0">{canManage && <Button variant="ghost" size="icon" className="h-6 w-6" onClick={() => onEdit(lot)} title="Lotu düzenle"><Pencil className="h-3 w-3" /></Button>}{canDelete && <Button variant="ghost" size="icon" className="h-6 w-6 text-muted-foreground hover:text-destructive" onClick={() => onDelete(lot)} title="Lotu kaldır"><Trash2 className="h-3 w-3" /></Button>}</div>}
      </div>
      <div className="mt-1.5 flex flex-wrap items-center justify-between gap-x-2 gap-y-0.5 text-[11px] tabular-nums">
        <span><span className="text-muted-foreground">Top:</span> <strong>{lot.quantity.toLocaleString('tr-TR')}</strong></span>
        <span><span className="text-muted-foreground">Kal:</span> <strong className={cn(remaining === 0 && 'text-emerald-600')}>{remaining.toLocaleString('tr-TR')}</strong></span>
        <span><span className="text-muted-foreground">Şahit:</span> <strong className="text-violet-700">{(lot.witnessSampleCount || 0).toLocaleString('tr-TR')}</strong></span>
      </div>
      <div className="mt-1.5 flex items-center gap-2">
        <Progress value={rate} className="h-1 flex-1" />
        <span className="shrink-0 text-[10px] text-muted-foreground tabular-nums">{getLotAllocatedBoxes(shipment, lot.id).toLocaleString('tr-TR', { maximumFractionDigits: 2 })} koli</span>
      </div>
      {lot.notes && <p className="mt-1.5 line-clamp-1 border-t pt-1 text-[10px] text-muted-foreground">{lot.notes}</p>}
    </div>
  );
}

function PalletCompactTable({ shipment, pallets, highlightLotQuery = '', canManage, canTransfer = false, canReview, canCompleteProduction, canDispatchWarehouse, canCompleteExit, onAllocate, onRemove, onTransfer, onQr, onPrintCard, onApprovalForm, onWorkflow }: {
  shipment: Shipment;
  pallets: ShipmentPallet[];
  highlightLotQuery?: string;
  canManage: boolean;
  canTransfer?: boolean;
  canReview: boolean;
  canCompleteProduction: boolean;
  canDispatchWarehouse: boolean;
  canCompleteExit: boolean;
  onAllocate: (pallet: ShipmentPallet) => void;
  onRemove: (pallet: ShipmentPallet) => void;
  onTransfer: (pallet: ShipmentPallet) => void;
  onQr: (pallet: ShipmentPallet) => void;
  onPrintCard: (pallet: ShipmentPallet) => void;
  onApprovalForm: (pallet: ShipmentPallet) => void;
  onWorkflow: (pallet: ShipmentPallet, status: ShipmentPalletStatus) => void;
}) {
  return (
    <Card className="overflow-hidden shadow-sm">
      <div className="overflow-x-auto">
        <table className="w-full text-left text-xs">
          <thead className="border-b bg-muted/40 text-[11px] text-muted-foreground">
            <tr>
              <th className="px-3 py-2 font-semibold">Palet</th>
              <th className="px-3 py-2 font-semibold">Durum</th>
              <th className="px-3 py-2 font-semibold">Lotlar</th>
              <th className="px-3 py-2 text-right font-semibold">Koli</th>
              <th className="px-3 py-2 text-right font-semibold">Adet</th>
              <th className="px-3 py-2 text-right font-semibold">İşlemler</th>
            </tr>
          </thead>
          <tbody className="divide-y">
            {pallets.map(pallet => {
              const grouped = groupPalletAllocations(pallet.allocations);
              const status = getPalletStatus(pallet);
              return (
                <tr key={pallet.id} className="hover:bg-muted/20">
                  <td className="whitespace-nowrap px-3 py-2">
                    <div className="font-semibold">{pallet.name}</div>
                    <div className="font-mono text-[10px] text-muted-foreground">{pallet.code}</div>
                  </td>
                  <td className="whitespace-nowrap px-3 py-2">
                    <Badge className={cn('h-5 px-1.5 text-[10px]', palletStatusClass(status))}>{status}</Badge>
                  </td>
                  <td className="px-3 py-2">
                    {grouped.length === 0 ? (
                      <span className="text-muted-foreground">Boş</span>
                    ) : (
                      <div className="flex flex-wrap gap-1">
                        {grouped.map(item => {
                          const highlighted = Boolean(highlightLotQuery) && (item.lotNumber.toLocaleLowerCase('tr-TR').includes(highlightLotQuery) || item.productName.toLocaleLowerCase('tr-TR').includes(highlightLotQuery));
                          return (
                            <span key={item.lotId} className={cn('inline-flex items-center gap-1 rounded border bg-muted/40 px-1.5 py-0.5 font-mono text-[11px]', highlighted && 'border-primary bg-primary/10 font-semibold')}>
                              {item.lotNumber}
                              <span className="font-sans text-[10px] text-muted-foreground">({item.boxCount.toLocaleString('tr-TR', { maximumFractionDigits: 2 })}k · {item.quantity.toLocaleString('tr-TR')})</span>
                            </span>
                          );
                        })}
                      </div>
                    )}
                  </td>
                  <td className="whitespace-nowrap px-3 py-2 text-right font-semibold tabular-nums">{getPalletBoxCount(pallet).toLocaleString('tr-TR', { maximumFractionDigits: 2 })}</td>
                  <td className="whitespace-nowrap px-3 py-2 text-right font-semibold tabular-nums">{getPalletQuantity(pallet).toLocaleString('tr-TR')}</td>
                  <td className="whitespace-nowrap px-3 py-2 text-right">
                    <div className="inline-flex items-center gap-1">
                      {canManage && <Button size="sm" variant="outline" className="h-7 px-2 text-[11px]" onClick={() => onAllocate(pallet)}><PackagePlus className="mr-1 h-3 w-3" />Ekle</Button>}
                      {canManage && canTransfer && <Button size="sm" variant="ghost" className="h-7 px-2 text-[11px]" title="Başka palete taşı" disabled={!grouped.length} onClick={() => onTransfer(pallet)}><ArrowLeftRight className="h-3 w-3" /></Button>}
                      {canManage && <Button size="sm" variant="ghost" className="h-7 px-2 text-[11px]" title="Koli çıkar" disabled={!grouped.length} onClick={() => onRemove(pallet)}><PackageMinus className="h-3 w-3" /></Button>}
                      {status === 'Hazırlanıyor' && canCompleteProduction && <Button size="sm" className="h-7 px-2 text-[11px]" disabled={!pallet.allocations.length} onClick={() => onWorkflow(pallet, 'Üretim Tamamlandı')}>Üretimi Bitir</Button>}
                      {status === 'Üretim Tamamlandı' && canReview && <Button size="sm" className="h-7 px-2 text-[11px]" onClick={() => onWorkflow(pallet, 'Kalite Onaylandı')}>Onayla</Button>}
                      {status === 'Kalite Onaylandı' && canDispatchWarehouse && <Button size="sm" className="h-7 px-2 text-[11px]" onClick={() => onWorkflow(pallet, 'Depoya Sevk Edildi')}>Depoya Sevk</Button>}
                      {status === 'Depoya Sevk Edildi' && canCompleteExit && <Button size="sm" className="h-7 px-2 text-[11px]" onClick={() => onWorkflow(pallet, 'Fabrikadan Çıkış Yapıldı')}>Çıkış</Button>}
                      <Button size="icon" variant="ghost" className="h-7 w-7" title="QR" onClick={() => onQr(pallet)}><QrCode className="h-3.5 w-3.5" /></Button>
                      <Button size="icon" variant="ghost" className="h-7 w-7" title="Palet Kartı" onClick={() => onPrintCard(pallet)}><Printer className="h-3.5 w-3.5" /></Button>
                      <Button size="icon" variant="ghost" className="h-7 w-7" title="Sevkiyat Onay Formu" onClick={() => onApprovalForm(pallet)}><FileCheck2 className="h-3.5 w-3.5" /></Button>
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </Card>
  );
}

function PalletCard({ shipment, pallet, showVisual = true, highlightLotQuery = '', canManage, canTransfer = false, canDelete, canReview, canCompleteProduction, canDispatchWarehouse, canCompleteExit, canRevertWorkflow, onAllocate, onRemove, onTransfer, onSettings, onQr, onPrintQr, onPrintCard, onApprovalForm, onDelete, onWorkflow, onRevert }: { shipment: Shipment; pallet: ShipmentPallet; showVisual?: boolean; highlightLotQuery?: string; canManage: boolean; canTransfer?: boolean; canDelete: boolean; canReview: boolean; canCompleteProduction: boolean; canDispatchWarehouse: boolean; canCompleteExit: boolean; canRevertWorkflow: boolean; onAllocate: () => void; onRemove: () => void; onTransfer: () => void; onSettings: () => void; onQr: () => void; onPrintQr: () => void; onPrintCard: () => void; onApprovalForm: () => void; onDelete: () => void; onWorkflow: (status: ShipmentPalletStatus) => void; onRevert: () => void }) {
  const grouped = groupPalletAllocations(pallet.allocations);
  const status = getPalletStatus(pallet);
  const [witnessOpen, setWitnessOpen] = React.useState(false);
  const [certificatesOpen, setCertificatesOpen] = React.useState(false);
  const [editContentsLotId, setEditContentsLotId] = React.useState<string | null>(null);
  return <><PalletBoxesDialog shipment={shipment} pallet={pallet} editLotId={editContentsLotId || undefined} open={!!editContentsLotId} onOpenChange={open => !open && setEditContentsLotId(null)} /><Card className="overflow-hidden shadow-sm"><WitnessSampleDialog shipment={shipment} pallet={pallet} open={witnessOpen} onOpenChange={setWitnessOpen} /><CardHeader className="border-b bg-muted/20 px-3 py-2"><div className="flex items-center justify-between gap-2"><div className="min-w-0"><div className="flex flex-wrap items-center gap-1.5"><CardTitle className="text-sm font-semibold">{pallet.name}</CardTitle><Badge className={cn('h-5 px-1.5 text-[10px]', palletStatusClass(status))}>{status}</Badge></div><div className="font-mono text-[11px] text-muted-foreground">{pallet.code}</div></div><div className="flex shrink-0 gap-0.5"><Button variant="ghost" size="icon" className="h-7 w-7" onClick={onQr} title="QR kodu aç"><QrCode className="h-3.5 w-3.5" /></Button>{<DropdownMenu><DropdownMenuTrigger asChild><Button variant="ghost" size="icon" className="h-7 w-7"><MoreHorizontal className="h-3.5 w-3.5" /></Button></DropdownMenuTrigger><DropdownMenuContent align="end"><DropdownMenuItem onSelect={() => setWitnessOpen(true)}><ShieldCheck className="mr-2 h-4 w-4" />Şahit Numune Bilgileri</DropdownMenuItem>{canManage && <DropdownMenuItem onSelect={onSettings}><Settings2 className="mr-2 h-4 w-4" />Palet bilgileri</DropdownMenuItem>}{canManage && canDelete && <DropdownMenuSeparator />}{canDelete && <DropdownMenuItem className="text-destructive" onSelect={onDelete}><Trash2 className="mr-2 h-4 w-4" />Paleti kaldır</DropdownMenuItem>}</DropdownMenuContent></DropdownMenu>}</div></div></CardHeader><CardContent className="space-y-2.5 p-2.5"><PalletWorkflowTracker pallet={pallet} />{showVisual && <PalletVisual pallet={pallet} compact />}<div className="grid grid-cols-3 gap-1.5 text-center"><MiniMetric label="Koli" value={getPalletBoxCount(pallet).toLocaleString('tr-TR', { maximumFractionDigits: 2 })} /><MiniMetric label="Adet" value={getPalletQuantity(pallet).toLocaleString('tr-TR')} /><MiniMetric label="Şahit" value={getPalletWitnessSampleCount(shipment, pallet).toLocaleString('tr-TR')} /></div><div className="rounded-lg border"><div className="flex flex-wrap items-center justify-between gap-1.5 border-b px-2.5 py-1.5"><span className="text-[11px] font-semibold">Palet İçeriği</span>{canManage && <div className="flex flex-wrap gap-1"><Button size="sm" className="h-9 px-2.5 text-xs touch-manipulation sm:h-8" onClick={onAllocate}><PackagePlus className="mr-1 h-3.5 w-3.5" />Ekle</Button>{canTransfer && <Button size="sm" variant="outline" className="h-9 px-2.5 text-xs touch-manipulation sm:h-8" title="Başka palete koli taşı" onClick={onTransfer} disabled={!grouped.length}><ArrowLeftRight className="mr-1 h-3.5 w-3.5" />Taşı</Button>}<Button size="sm" variant="outline" className="h-9 px-2 text-xs touch-manipulation sm:h-8" title="Koli çıkar" onClick={onRemove} disabled={!grouped.length}><PackageMinus className="h-3.5 w-3.5" /></Button></div>}</div><div className="space-y-1 p-1.5">{grouped.length === 0 ? <p className="py-2 text-center text-[11px] text-muted-foreground">Palet içeriği boş</p> : grouped.map(item => {
    const isHighlighted = Boolean(highlightLotQuery) && (item.lotNumber.toLocaleLowerCase('tr-TR').includes(highlightLotQuery) || item.productName.toLocaleLowerCase('tr-TR').includes(highlightLotQuery));
    const linkedLot = shipment.lots?.find(l => l.id === item.lotId);
    const witnessCount = linkedLot?.witnessSampleCount ?? 0;
    const itemMarking = pallet.allocations.find(a => a.lotId === item.lotId && a.marking?.trim())?.marking || linkedLot?.marking;
    return <div key={item.lotId} className={cn('flex items-center justify-between gap-2 rounded-md bg-muted/50 px-2.5 py-1.5 text-xs', isHighlighted && 'bg-primary/10 ring-1 ring-primary/40')}><div className="min-w-0"><div className="flex items-center gap-1.5"><div className="truncate font-mono text-xs font-semibold">{item.lotNumber}</div>{item.hasMixedBox && <span className="shrink-0 rounded bg-blue-500/15 px-1 py-0.5 text-[9px] font-semibold text-blue-700 dark:text-blue-300">Karışık</span>}{itemMarking && <span className="truncate rounded bg-slate-500/15 px-1.5 py-0.5 text-[9px] font-medium text-slate-700 dark:text-slate-300">{itemMarking}</span>}</div><div className="truncate text-[11px] text-muted-foreground">{item.productName}</div><div className="flex flex-wrap items-center gap-2"><WitnessCollectedCheckbox shipmentId={shipment.id} palletId={pallet.id} lotId={item.lotId} lotNumber={item.lotNumber} checked={pallet.witnessSamplesCollectedByLot?.[item.lotId] === true} canEdit={canManage} /><span className="rounded bg-amber-500/15 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-amber-800 dark:text-amber-300">Şahit: {witnessCount.toLocaleString('tr-TR')} ad</span></div></div><div className="shrink-0 text-right tabular-nums"><div className="text-xs font-semibold">{item.boxCount.toLocaleString('tr-TR', { maximumFractionDigits: 2 })} koli</div><div className="text-[11px] text-muted-foreground">{item.quantity.toLocaleString('tr-TR')} adet</div></div>{canManage && <Button variant="ghost" size="icon" className="h-7 w-7 shrink-0" aria-label={`${item.lotNumber} koli bilgilerini düzenle`} onClick={() => setEditContentsLotId(item.lotId)}><Pencil className="h-3.5 w-3.5" /></Button>}</div>;
  })}</div></div>{pallet.qualityNotes && <div className={cn('rounded-md border px-2.5 py-1.5 text-[11px]', status === 'Kalite Reddedildi' ? 'border-red-200 bg-red-50 text-red-800' : 'bg-muted/30 text-muted-foreground')}><span className="font-semibold">Kalite notu: </span>{pallet.qualityNotes}</div>}{pallet.notes && <div className="rounded-md border border-dashed px-2.5 py-1.5 text-[11px] text-muted-foreground">{pallet.notes}</div>}<PalletWorkflowActions pallet={pallet} canManage={canManage} canReview={canReview} canCompleteProduction={canCompleteProduction} canDispatchWarehouse={canDispatchWarehouse} canCompleteExit={canCompleteExit} onWorkflow={onWorkflow} />{canRevertWorkflow && status !== 'Hazırlanıyor' && <Button size="sm" variant="outline" className="h-8 w-full border-amber-300 text-xs text-amber-800 hover:bg-amber-50 hover:text-amber-900" onClick={onRevert}><Undo2 className="mr-1.5 h-3.5 w-3.5" />Son İşlemi Geri Al</Button>}<div className="grid grid-cols-3 gap-1.5"><Button size="sm" variant="outline" className="h-9 px-2 text-[11px] touch-manipulation sm:h-8" onClick={onPrintQr}><QrCode className="mr-1 h-3.5 w-3.5" />QR</Button><Button size="sm" variant="outline" className="h-9 px-2 text-[11px] touch-manipulation sm:h-8" onClick={onPrintCard}><Printer className="mr-1 h-3.5 w-3.5" />Kart</Button><Button size="sm" variant="outline" className="h-9 px-2 text-[11px] touch-manipulation sm:h-8" onClick={onApprovalForm}><FileCheck2 className="mr-1 h-3.5 w-3.5" />Form</Button></div></CardContent></Card></>;
}

function PalletWorkflowTracker({ pallet }: { pallet: ShipmentPallet }) {
  const status = getPalletStatus(pallet);
  const currentIndex = status === 'Kalite Reddedildi' ? 0 : palletWorkflow.findIndex(step => step.status === status);
  return <div className="grid grid-cols-4 gap-1">{palletWorkflow.map((step, index) => { const completed = currentIndex >= index; const rejected = status === 'Kalite Reddedildi' && index === 1; return <div key={step.status} className="min-w-0"><div className={cn('h-1.5 rounded-full bg-muted', completed && 'bg-primary', rejected && 'bg-red-500')} /><div className={cn('mt-1 truncate text-center text-[10px] text-muted-foreground', completed && 'font-semibold text-foreground', rejected && 'text-red-700')}>{step.shortLabel}</div></div>; })}</div>;
}

function PalletWorkflowActions({ pallet, canManage, canReview, canCompleteProduction, canDispatchWarehouse, canCompleteExit, onWorkflow }: { pallet: ShipmentPallet; canManage: boolean; canReview: boolean; canCompleteProduction: boolean; canDispatchWarehouse: boolean; canCompleteExit: boolean; onWorkflow: (status: ShipmentPalletStatus) => void }) {
  const status = getPalletStatus(pallet);
  if (status === 'Hazırlanıyor' && canCompleteProduction) return <Button size="sm" className="h-9 w-full text-xs touch-manipulation sm:h-8" disabled={!pallet.allocations.length} onClick={() => onWorkflow('Üretim Tamamlandı')}><CheckCircle2 className="mr-1.5 h-3.5 w-3.5" />Üretimi Tamamla</Button>;
  if (status === 'Kalite Reddedildi' && canCompleteProduction) return <Button size="sm" className="h-9 w-full text-xs touch-manipulation sm:h-8" onClick={() => onWorkflow('Üretim Tamamlandı')}><ArrowRight className="mr-1.5 h-3.5 w-3.5" />Düzeltme Sonrası Kaliteye Gönder</Button>;
  if (status === 'Üretim Tamamlandı' && canReview) return <div className="grid grid-cols-2 gap-1.5"><Button size="sm" className="h-9 text-xs touch-manipulation sm:h-8" onClick={() => onWorkflow('Kalite Onaylandı')}><ShieldCheck className="mr-1.5 h-3.5 w-3.5" />Onayla</Button><Button size="sm" className="h-9 text-xs touch-manipulation sm:h-8" variant="destructive" onClick={() => onWorkflow('Kalite Reddedildi')}><XCircle className="mr-1.5 h-3.5 w-3.5" />Reddet</Button></div>;
  if (status === 'Kalite Onaylandı' && canDispatchWarehouse) return <Button size="sm" className="h-9 w-full text-xs touch-manipulation sm:h-8" onClick={() => onWorkflow('Depoya Sevk Edildi')}><Warehouse className="mr-1.5 h-3.5 w-3.5" />Depoya Sevk Et</Button>;
  if (status === 'Depoya Sevk Edildi' && canCompleteExit) return <Button size="sm" className="h-9 w-full text-xs touch-manipulation sm:h-8" onClick={() => onWorkflow('Fabrikadan Çıkış Yapıldı')}><Factory className="mr-1.5 h-3.5 w-3.5" />Fabrika Çıkışını Tamamla</Button>;
  if (status === 'Fabrikadan Çıkış Yapıldı') return <div className="flex items-center justify-center rounded-md border border-emerald-200 bg-emerald-50 px-2.5 py-1.5 text-xs font-semibold text-emerald-800"><CheckCircle2 className="mr-1.5 h-3.5 w-3.5" />Sevkiyat tamamlandı</div>;
  return null;
}

function CreateShipmentDialog({ open, onOpenChange, workOrders, onSave }: { open: boolean; onOpenChange: (open: boolean) => void; workOrders: WorkOrder[]; onSave: (data: Partial<Shipment>) => Promise<void> }) {
  const [workOrderId, setWorkOrderId] = React.useState('');
  const [workOrderNumber, setWorkOrderNumber] = React.useState('');
  const [shipmentName, setShipmentName] = React.useState('');
  const [marking, setMarking] = React.useState('');
  const [sku, setSku] = React.useState('');
  const [customer, setCustomer] = React.useState('');
  const [product, setProduct] = React.useState('');
  const [palletCount, setPalletCount] = React.useState('1');
  const [plannedQuantity, setPlannedQuantity] = React.useState('');
  const [notes, setNotes] = React.useState('');
  const [saving, setSaving] = React.useState(false);
  React.useEffect(() => { if (!open) return; setWorkOrderId(''); setWorkOrderNumber(''); setShipmentName(''); setMarking(''); setSku(''); setCustomer(''); setProduct(''); setPalletCount('1'); setPlannedQuantity(''); setNotes(''); }, [open]);
  const selectWorkOrder = (id: string) => { const order = workOrders.find(item => item.id === id); setWorkOrderId(id); if (order) { setWorkOrderNumber(order.id_custom); setMarking(order.markalama || ''); setCustomer(order.firmaAdi || ''); setProduct(order.urun || order.description || ''); if (order.target && order.target > 0) setPlannedQuantity(String(order.target)); } };
  const clearWorkOrder = () => { setWorkOrderId(''); setWorkOrderNumber(''); setMarking(''); };
  const submit = async () => { const palletTotal = parseCountInput(palletCount); const targetQty = parseCountInput(plannedQuantity); if (!workOrderNumber.trim() || !customer.trim() || !product.trim() || palletTotal < 1 || targetQty < 1) return; setSaving(true); try { await onSave({ workOrderId: workOrderId || undefined, workOrderNumber: workOrderNumber.trim(), shipmentName: shipmentName.trim() || undefined, workOrderMarking: marking.trim(), sku: sku.trim(), customerName: customer.trim(), product: product.trim(), productName: product.trim(), palletCount: palletTotal, plannedQuantity: targetQty, notes: notes.trim(), description: notes.trim(), referenceSample: 'Alınmadı', qualityCertificates: 'Hazırlanıyor' }); } finally { setSaving(false); } };
  return <Dialog open={open} onOpenChange={onOpenChange}><DialogContent className="max-w-2xl"><DialogHeader><DialogTitle>Yeni Sevkiyat Planı</DialogTitle><DialogDescription>İş emrinden bilgi getirebilir veya sevkiyat bilgilerini elle girebilirsiniz.</DialogDescription></DialogHeader><div className="grid gap-4 py-2"><div className="rounded-xl border bg-muted/20 p-3"><div className="flex items-end gap-2"><div className="min-w-0 flex-1"><Field label="Mevcut İş Emrinden Getir (İsteğe Bağlı)"><Select value={workOrderId} onValueChange={selectWorkOrder}><SelectTrigger><SelectValue placeholder="İş emri seçmeden devam edebilirsiniz" /></SelectTrigger><SelectContent>{workOrders.map(order => <SelectItem key={order.id} value={order.id}>İE {order.id_custom} · {order.urun || order.description}</SelectItem>)}</SelectContent></Select></Field></div>{workOrderId && <Button variant="outline" onClick={clearWorkOrder}>Temizle</Button>}</div></div><Field label="Sevkiyat Adı"><Input value={shipmentName} onChange={e => setShipmentName(e.target.value)} placeholder="Örn. USA Karma Sevkiyat — Aralık 2026" /></Field><div className="grid gap-4 sm:grid-cols-2"><Field label="İş Emri Numarası *"><Input className="font-mono" value={workOrderNumber} onChange={e => { setWorkOrderNumber(e.target.value); if (workOrderId) setWorkOrderId(''); }} placeholder="Örn. 260166" /></Field><Field label="Markalama"><Input value={marking} onChange={e => setMarking(e.target.value)} /></Field></div><div className="grid gap-4 sm:grid-cols-2"><Field label="Müşteri / Firma *"><Input value={customer} onChange={e => setCustomer(e.target.value)} /></Field><Field label="Sevkiyat Ürün Adedi *"><CountInput value={plannedQuantity} onValueChange={setPlannedQuantity} placeholder="Örn. 500.000" /></Field></div><div className="grid gap-4 sm:grid-cols-3"><Field label="Ürün Adı *"><Input value={product} onChange={e => setProduct(e.target.value)} /></Field><Field label="SKU Kodu"><Input className="font-mono uppercase" value={sku} onChange={e => setSku(e.target.value)} placeholder="Örn. 919001VM" /></Field><Field label="Başlangıç Palet Sayısı *"><CountInput value={palletCount} onValueChange={setPalletCount} /></Field></div><Field label="Sevkiyat Notu"><Textarea rows={3} value={notes} onChange={e => setNotes(e.target.value)} /></Field></div><DialogFooter><Button variant="outline" onClick={() => onOpenChange(false)}>İptal</Button><Button onClick={submit} disabled={saving || !workOrderNumber.trim() || !customer.trim() || !product.trim() || parseCountInput(palletCount) < 1 || parseCountInput(plannedQuantity) < 1}>{saving && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}Planı Oluştur</Button></DialogFooter></DialogContent></Dialog>;
}

function LotDialog({ open, onOpenChange, productName, lot, onSave }: { open: boolean; onOpenChange: (open: boolean) => void; productName: string; lot?: ShipmentLot | null; onSave: (data: Pick<ShipmentLot, 'lotNumber' | 'productName' | 'quantity' | 'witnessSampleCount' | 'notes'>) => Promise<void> }) {
  const [lotNumber, setLotNumber] = React.useState(''); const [product, setProduct] = React.useState(productName); const [quantity, setQuantity] = React.useState(''); const [witnessSamples, setWitnessSamples] = React.useState('0'); const [notes, setNotes] = React.useState(''); const [saving, setSaving] = React.useState(false);
  React.useEffect(() => { if (open) { setLotNumber(lot?.lotNumber || ''); setProduct(lot?.productName || productName); setQuantity(lot ? String(lot.quantity) : ''); setWitnessSamples(lot ? String(lot.witnessSampleCount || 0) : '0'); setNotes(lot?.notes || ''); } }, [open, productName, lot]);
  const submit = async () => { setSaving(true); try { await onSave({ lotNumber: lotNumber.trim(), productName: product.trim(), quantity: parseCountInput(quantity), witnessSampleCount: parseCountInput(witnessSamples), notes: notes.trim() }); } finally { setSaving(false); } };
  return <Dialog open={open} onOpenChange={onOpenChange}><DialogContent><DialogHeader><DialogTitle>{lot ? 'Lot Bilgilerini Düzenle' : 'Sevkiyata Lot Ekle'}</DialogTitle><DialogDescription>{lot ? 'Lot numarası, ürün, toplam adet ve lot bazındaki şahit numunesini güncelleyin.' : 'Lotun toplam adedi ve şahit numunesi paletlere dağıtılacak ürün havuzuna eklenir.'}</DialogDescription></DialogHeader><div className="grid gap-4 py-2 sm:grid-cols-2"><Field label="Lot Numarası *"><Input className="font-mono" value={lotNumber} onChange={e => setLotNumber(e.target.value)} /></Field><Field label="Toplam Adet *"><CountInput value={quantity} onValueChange={setQuantity} placeholder="Örn. 10.000" /></Field><Field label="Şahit Numune Adedi"><CountInput value={witnessSamples} onValueChange={setWitnessSamples} placeholder="Örn. 5" /></Field><div className="sm:col-span-2"><Field label="Ürün Adı *"><Input value={product} onChange={e => setProduct(e.target.value)} /></Field></div><div className="sm:col-span-2"><Field label="Lot Notu"><Textarea rows={3} value={notes} onChange={e => setNotes(e.target.value)} /></Field></div></div><DialogFooter><Button variant="outline" onClick={() => onOpenChange(false)}>İptal</Button><Button onClick={submit} disabled={saving || !lotNumber.trim() || !product.trim() || parseCountInput(quantity) <= 0 || parseCountInput(witnessSamples) < 0}>{saving && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}{lot ? 'Değişiklikleri Kaydet' : 'Lotu Ekle'}</Button></DialogFooter></DialogContent></Dialog>;
}



function RemoveBoxesDialog({ pallet, open, onOpenChange, onSave }: { pallet: ShipmentPallet | null; open: boolean; onOpenChange: (open: boolean) => void; onSave: (lotId: string, boxCount: number) => Promise<void> }) {
  const grouped = pallet ? groupPalletAllocations(pallet.allocations) : []; const [lotId, setLotId] = React.useState(''); const [count, setCount] = React.useState('1'); const [saving, setSaving] = React.useState(false); const selected = grouped.find(item => item.lotId === lotId);
  React.useEffect(() => { if (open) { setLotId(''); setCount('1'); } }, [open]);
  const handleSelectLot = (nextLotId: string) => {
    setLotId(nextLotId);
    const found = grouped.find(item => item.lotId === nextLotId);
    if (found && found.boxCount < 1) setCount(String(found.boxCount));
    else setCount('1');
  };
  const parsedRemove = Number(count.replace(',', '.'));
  const removeTotal = Number.isFinite(parsedRemove) && parsedRemove > 0 ? Number(parsedRemove.toFixed(4)) : 0;
  const submit = async () => { setSaving(true); try { await onSave(lotId, removeTotal); } finally { setSaving(false); } };
  return <Dialog open={open} onOpenChange={onOpenChange}><DialogContent><DialogHeader><DialogTitle>{pallet?.name} Üzerinden Koli Çıkar</DialogTitle><DialogDescription>Çıkarılan kolilerin ürün adedi yeniden lotun dağıtılabilir miktarına döner.</DialogDescription></DialogHeader><div className="space-y-4 py-2"><Field label="Lot *"><Select value={lotId} onValueChange={handleSelectLot}><SelectTrigger><SelectValue placeholder="Lot seçin" /></SelectTrigger><SelectContent>{grouped.map(item => <SelectItem key={item.lotId} value={item.lotId}>{item.lotNumber} · {item.boxCount.toLocaleString('tr-TR', { maximumFractionDigits: 2 })} koli</SelectItem>)}</SelectContent></Select></Field><Field label="Çıkarılacak Koli Sayısı *"><Input type="number" step="any" min="0.01" max={selected?.boxCount || undefined} value={count} onChange={e => setCount(e.target.value)} /></Field>{selected && !Number.isInteger(selected.boxCount) && <p className="text-xs text-muted-foreground">Karışık koli parçası için {selected.boxCount.toLocaleString('tr-TR', { maximumFractionDigits: 4 })} koli değerini kullanabilirsiniz.</p>}</div><DialogFooter><Button variant="outline" onClick={() => onOpenChange(false)}>İptal</Button><Button variant="destructive" onClick={submit} disabled={saving || !lotId || removeTotal <= 0 || removeTotal > (selected?.boxCount || 0) + 0.0001}>{saving && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}Kolileri Çıkar</Button></DialogFooter></DialogContent></Dialog>;
}

function TransferBoxesDialog({ shipment, pallet, open, onOpenChange, onSave }: { shipment: Shipment | null; pallet: ShipmentPallet | null; open: boolean; onOpenChange: (open: boolean) => void; onSave: (toPalletId: string, lotId: string, boxCount: number) => Promise<void> }) {
  const grouped = pallet ? groupPalletAllocations(pallet.allocations) : [];
  const targetPallets = (shipment?.pallets || []).filter(item => item.id !== pallet?.id);
  const [lotId, setLotId] = React.useState('');
  const [toPalletId, setToPalletId] = React.useState('');
  const [count, setCount] = React.useState('1');
  const [saving, setSaving] = React.useState(false);
  const selectedLot = grouped.find(item => item.lotId === lotId);
  const targetPallet = targetPallets.find(item => item.id === toPalletId);

  React.useEffect(() => {
    if (!open) return;
    const firstLot = grouped[0];
    setLotId(firstLot?.lotId || '');
    setToPalletId(targetPallets[0]?.id || '');
    setCount(firstLot ? String(firstLot.boxCount < 1 ? firstLot.boxCount : 1) : '1');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, pallet?.id]);

  const handleSelectLot = (nextLotId: string) => {
    setLotId(nextLotId);
    const found = grouped.find(item => item.lotId === nextLotId);
    if (found && found.boxCount < 1) setCount(String(found.boxCount));
    else setCount('1');
  };

  const parsedMove = Number(count.replace(',', '.'));
  const moveTotal = Number.isFinite(parsedMove) && parsedMove > 0 ? Number(parsedMove.toFixed(4)) : 0;
  const workflowWillReset = (pallet?.workflowStatus && pallet.workflowStatus !== 'Hazırlanıyor') ||
    (targetPallet?.workflowStatus && targetPallet.workflowStatus !== 'Hazırlanıyor');

  const submit = async () => {
    if (!toPalletId || !lotId || moveTotal <= 0) return;
    setSaving(true);
    try { await onSave(toPalletId, lotId, moveTotal); }
    finally { setSaving(false); }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2"><ArrowLeftRight className="h-4 w-4" />{pallet?.name} · Koli Taşı</DialogTitle>
          <DialogDescription>Seçtiğiniz lotun kolilerini tek adımda başka bir palete aktarın.</DialogDescription>
        </DialogHeader>
        <div className="space-y-4 py-2">
          <Field label="Taşınacak Lot *">
            <Select value={lotId} onValueChange={handleSelectLot}>
              <SelectTrigger><SelectValue placeholder="Lot seçin" /></SelectTrigger>
              <SelectContent>
                {grouped.map(item => (
                  <SelectItem key={item.lotId} value={item.lotId}>
                    {item.lotNumber} · {item.boxCount.toLocaleString('tr-TR', { maximumFractionDigits: 2 })} koli ({item.quantity.toLocaleString('tr-TR')} adet)
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </Field>
          <Field label="Hedef Palet *">
            <Select value={toPalletId} onValueChange={setToPalletId}>
              <SelectTrigger><SelectValue placeholder="Hedef palet seçin" /></SelectTrigger>
              <SelectContent>
                {targetPallets.map(item => (
                  <SelectItem key={item.id} value={item.id}>
                    {item.name} ({item.code}) · {getPalletBoxCount(item).toLocaleString('tr-TR', { maximumFractionDigits: 2 })} koli
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </Field>
          <Field label="Taşınacak Koli Sayısı *">
            <div className="flex gap-2">
              <Input type="number" step="any" min="0.01" max={selectedLot?.boxCount || undefined} value={count} onChange={e => setCount(e.target.value)} />
              {selectedLot && (
                <Button type="button" variant="outline" size="sm" className="shrink-0" onClick={() => setCount(String(selectedLot.boxCount))}>
                  Tümü ({selectedLot.boxCount.toLocaleString('tr-TR', { maximumFractionDigits: 2 })})
                </Button>
              )}
            </div>
          </Field>
          {workflowWillReset && (
            <p className="rounded-lg border border-amber-300 bg-amber-50 px-3 py-2 text-xs text-amber-900">
              İçeriği değişen paletlerin onay durumu sıfırlanır ve Hazırlanıyor aşamasına döner.
            </p>
          )}
        </div>
        <DialogFooter>
          <Button variant="outline" disabled={saving} onClick={() => onOpenChange(false)}>İptal</Button>
          <Button onClick={submit} disabled={saving || !toPalletId || !lotId || moveTotal <= 0 || moveTotal > (selectedLot?.boxCount || 0) + 0.0001}>
            {saving && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}Palete Taşı
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function PalletSettingsDialog({ shipment, pallet, open, onOpenChange, onSave }: { shipment: Shipment | null | undefined; pallet: ShipmentPallet | null; open: boolean; onOpenChange: (open: boolean) => void; onSave: (values: Pick<ShipmentPallet, 'notes' | 'witnessSamplesByLot'>) => Promise<void> }) {
  const [notes, setNotes] = React.useState(pallet?.notes || '');
  const [draft, setDraft] = React.useState<Record<string, string>>({});
  const [saving, setSaving] = React.useState(false);
  const rows = shipment && pallet ? getShipmentWitnessLots(shipment, pallet) : [];
  const changes = rows.flatMap(row => draft[row.lotId] ? [[row.lotId, parseCountInput(draft[row.lotId])] as const] : []);
  const valid = changes.every(([, count]) => Number.isSafeInteger(count) && count >= 0);
  const submit = async () => {
    if (saving || !valid) return;
    setSaving(true);
    try { await onSave({ notes, witnessSamplesByLot: Object.fromEntries(changes) }); }
    catch { /* The page reports the error; keep the draft open. */ }
    finally { setSaving(false); }
  };
  const setSample = (lotId: string, value: string) => setDraft(previous => ({ ...previous, [lotId]: value }));
  return <Dialog open={open} onOpenChange={value => { if (!saving) onOpenChange(value); }}>
    <DialogContent className="max-h-[90dvh] overflow-y-auto">
      <DialogHeader><DialogTitle>{pallet?.name} Bilgileri</DialogTitle><DialogDescription>Numune adetleri yalnızca bu palet için kaydedilir.</DialogDescription></DialogHeader>
      <fieldset disabled={saving} className="space-y-4">
        <div className="space-y-2">
          <h3 className="text-sm font-semibold">Şahit Numune Adedi</h3>
          {!rows.length && <p className="text-sm text-muted-foreground">Önce bu palete bir lot ekleyin.</p>}
          {rows.map(row => <div key={row.lotId} className="grid grid-cols-[minmax(0,1fr)_5rem_auto] items-center gap-2 rounded-lg border p-2">
            <label htmlFor={`pallet-sample-${row.lotId}`} className="min-w-0 break-words font-mono text-sm font-semibold">{row.lotNumber}</label>
            <CountInput id={`pallet-sample-${row.lotId}`} aria-label={`${row.lotNumber} şahit numune adedi`} placeholder={row.count?.toLocaleString('tr-TR') ?? '—'} value={draft[row.lotId] ?? (pallet?.witnessSamplesByLot?.[row.lotId]?.toString() || '')} onValueChange={value => setSample(row.lotId, value)} />
            <Button type="button" variant="outline" size="sm" aria-label={`${row.lotNumber} için 50 şahit numune yaz`} onClick={() => setSample(row.lotId, '50')}>50</Button>
          </div>)}
          {rows.length > 0 && <p className="text-xs text-muted-foreground">Mevcut adedi sıfırlamak için 0 yazın.</p>}
        </div>
        <Field label="Palet Notu"><Textarea rows={3} value={notes} onChange={e => setNotes(e.target.value)} /></Field>
      </fieldset>
      <DialogFooter><Button variant="outline" disabled={saving} onClick={() => onOpenChange(false)}>İptal</Button><Button onClick={submit} disabled={saving || !valid}>{saving && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}Kaydet</Button></DialogFooter>
    </DialogContent>
  </Dialog>;
}

function BulkPalletExit({ pallets, onConfirm }: { pallets: readonly ShipmentPallet[]; onConfirm: (targets: readonly ShipmentExitTarget[]) => Promise<void> }) {
  const eligible = pallets.filter(pallet => pallet.workflowStatus === 'Depoya Sevk Edildi');
  const [candidates, setCandidates] = React.useState<ShipmentPallet[] | null>(null);
  const [selected, setSelected] = React.useState<Set<string>>(() => new Set());
  const [saving, setSaving] = React.useState(false);
  const submitting = React.useRef(false);
  const [error, setError] = React.useState('');
  const submit = async () => {
    if (!candidates || !selected.size || submitting.current) return;
    submitting.current = true;
    setSaving(true);
    setError('');
    try {
      await onConfirm(candidates.filter(pallet => selected.has(pallet.id)).map(({ id, warehouseDispatchedAt }) => ({ id, warehouseDispatchedAt })));
      setCandidates(null);
    } catch (error) {
      setError(messageOf(error));
    } finally {
      submitting.current = false;
      setSaving(false);
    }
  };
  return <>
    <Button size="sm" variant="outline" className="h-8 text-xs" disabled={!eligible.length || saving} onClick={() => { setSelected(new Set()); setError(''); setCandidates(eligible); }}>
      <Factory className="mr-1.5 h-3.5 w-3.5" />Toplu Çıkış
    </Button>
    <Dialog open={candidates !== null} onOpenChange={open => { if (!open && !submitting.current) setCandidates(null); }}>
      <DialogContent className="flex max-h-[85dvh] max-w-md flex-col">
        <DialogHeader>
          <DialogTitle>Toplu Fabrika Çıkışı</DialogTitle>
          <DialogDescription>Yalnızca depoya sevk edilmiş ve fiilen fabrikadan çıkmış paletleri seç. Bu işlem gerçekleşen çıkışı kaydeder.</DialogDescription>
        </DialogHeader>
        <div className="flex justify-between gap-2">
          <Button variant="outline" size="sm" disabled={saving} onClick={() => setSelected(new Set(candidates?.map(pallet => pallet.id)))}>Tümünü Seç</Button>
          <Button variant="ghost" size="sm" disabled={saving || !selected.size} onClick={() => setSelected(new Set())}>Seçimi Temizle</Button>
        </div>
        <fieldset aria-label="Çıkışı kaydedilecek paletler" disabled={saving} className="min-h-0 divide-y overflow-y-auto rounded-md border">
          {candidates?.map(pallet => <label key={pallet.id} className="flex min-h-11 cursor-pointer items-center gap-3 px-3 py-2 text-sm">
            <input className="h-4 w-4 shrink-0 accent-primary" type="checkbox" checked={selected.has(pallet.id)} onChange={event => {
              const checked = event.target.checked;
              setSelected(previous => {
                const next = new Set(previous);
                if (checked) next.add(pallet.id); else next.delete(pallet.id);
                return next;
              });
            }} />
            <span className="font-medium">{pallet.name}</span><span className="break-all text-xs text-muted-foreground">{pallet.code}</span>
          </label>)}
        </fieldset>
        {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
        <DialogFooter>
          <Button variant="outline" disabled={saving} onClick={() => setCandidates(null)}>Vazgeç</Button>
          <Button disabled={!selected.size || saving} onClick={() => void submit()}>{saving ? 'Kaydediliyor…' : `${selected.size} Paletin Çıkışını Kaydet`}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  </>;
}

function PalletWorkflowDialog({ target, open, onOpenChange, onConfirm }: { target: { pallet: ShipmentPallet; status: ShipmentPalletStatus } | null; open: boolean; onOpenChange: (open: boolean) => void; onConfirm: (notes: string) => Promise<void> }) {
  const [notes, setNotes] = React.useState('');
  const [saving, setSaving] = React.useState(false);
  React.useEffect(() => { if (open) setNotes(''); }, [open, target?.status]);
  if (!target) return null;
  const isQuality = target.status === 'Kalite Onaylandı' || target.status === 'Kalite Reddedildi';
  const isReject = target.status === 'Kalite Reddedildi';
  const submit = async () => { setSaving(true); try { await onConfirm(notes); } finally { setSaving(false); } };
  return <Dialog open={open} onOpenChange={onOpenChange}><DialogContent><DialogHeader><DialogTitle>{target.pallet.name} · {target.status}</DialogTitle><DialogDescription>{isReject ? 'Red nedenini açık ve izlenebilir şekilde yazın. Palet düzeltme sonrası yeniden kalite kontrolüne gönderilebilir.' : `Paletin durumunu “${target.status}” olarak kaydetmek üzeresiniz.`}</DialogDescription></DialogHeader>{isQuality && <div className="py-2"><Field label={isReject ? 'Kalite Red Açıklaması *' : 'Kalite Kontrol Notu'}><Textarea rows={4} value={notes} onChange={event => setNotes(event.target.value)} placeholder={isReject ? 'Uygunsuzluğu ve yapılması gereken düzeltmeyi yazın' : 'İsteğe bağlı kontrol notu'} /></Field></div>}<DialogFooter><Button variant="outline" onClick={() => onOpenChange(false)}>Vazgeç</Button><Button variant={isReject ? 'destructive' : 'default'} disabled={saving || (isReject && !notes.trim())} onClick={submit}>{saving && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}{isReject ? 'Reddi Kaydet' : 'Durumu Kaydet'}</Button></DialogFooter></DialogContent></Dialog>;
}

function RevertPalletWorkflowDialog({ pallet, open, onOpenChange, onConfirm }: { pallet: ShipmentPallet | null; open: boolean; onOpenChange: (open: boolean) => void; onConfirm: (reason: string) => Promise<void> }) {
  const [reason, setReason] = React.useState('');
  const [saving, setSaving] = React.useState(false);
  React.useEffect(() => { if (open) setReason(''); }, [open, pallet?.id]);
  if (!pallet) return null;
  const currentStatus = getPalletStatus(pallet);
  const previousStatus = getPreviousPalletStatus(currentStatus);
  const submit = async () => { if (!reason.trim() || !previousStatus) return; setSaving(true); try { await onConfirm(reason.trim()); } finally { setSaving(false); } };
  return <Dialog open={open} onOpenChange={onOpenChange}><DialogContent><DialogHeader><DialogTitle>{pallet.name} İşlemini Geri Al</DialogTitle><DialogDescription>Palet durumu <strong>{currentStatus}</strong> aşamasından <strong>{previousStatus}</strong> aşamasına alınacaktır. Sonraki aşamaya ait onaylayan kişi ve tarih bilgileri temizlenir.</DialogDescription></DialogHeader><div className="py-2"><Field label="Geri Alma Nedeni *"><Textarea rows={4} value={reason} onChange={event => setReason(event.target.value)} placeholder="Yanlış işlem nedenini yazın" /></Field></div><DialogFooter><Button variant="outline" onClick={() => onOpenChange(false)}>Vazgeç</Button><Button className="bg-amber-600 text-white hover:bg-amber-700" disabled={saving || !reason.trim() || !previousStatus} onClick={submit}>{saving && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}İşlemi Geri Al</Button></DialogFooter></DialogContent></Dialog>;
}

function ShipmentEditDialog({ shipment, onSave }: { shipment: Shipment; onSave: (updates: Partial<Shipment>) => Promise<void> }) {
  const [open, setOpen] = React.useState(false); const [shipmentName, setShipmentName] = React.useState(shipment.shipmentName || ''); const [workOrderNumber, setWorkOrderNumber] = React.useState(shipment.workOrderNumber); const [marking, setMarking] = React.useState(shipment.workOrderMarking || ''); const [sku, setSku] = React.useState(shipment.sku || ''); const [customer, setCustomer] = React.useState(shipment.customerName); const [product, setProduct] = React.useState(shipment.productName || shipment.product || ''); const [plannedQuantity, setPlannedQuantity] = React.useState(shipment.plannedQuantity ? String(shipment.plannedQuantity) : ''); const [notes, setNotes] = React.useState(shipment.notes || shipment.description || ''); const [saving, setSaving] = React.useState(false);
  React.useEffect(() => { if (open) { setShipmentName(shipment.shipmentName || ''); setWorkOrderNumber(shipment.workOrderNumber); setMarking(shipment.workOrderMarking || ''); setSku(shipment.sku || ''); setCustomer(shipment.customerName); setProduct(shipment.productName || shipment.product || ''); setPlannedQuantity(shipment.plannedQuantity ? String(shipment.plannedQuantity) : ''); setNotes(shipment.notes || shipment.description || ''); } }, [open, shipment]);
  const submit = async () => { setSaving(true); const targetQty = parseCountInput(plannedQuantity); try { await onSave({ shipmentName: shipmentName.trim(), workOrderNumber: workOrderNumber.trim(), workOrderMarking: marking.trim(), sku: sku.trim(), customerName: customer.trim(), product: product.trim(), productName: product.trim(), ...(targetQty > 0 ? { plannedQuantity: targetQty } : {}), notes: notes.trim(), description: notes.trim() }); setOpen(false); } finally { setSaving(false); } };
  return <Dialog open={open} onOpenChange={setOpen}><Button size="sm" variant="outline" onClick={() => setOpen(true)}><Settings2 className="mr-1.5 h-3.5 w-3.5" />Bilgiler</Button><DialogContent><DialogHeader><DialogTitle>Sevkiyat Bilgilerini Düzenle</DialogTitle></DialogHeader><div className="grid gap-4 py-2 sm:grid-cols-2"><div className="sm:col-span-2"><Field label="Sevkiyat Adı"><Input value={shipmentName} onChange={e => setShipmentName(e.target.value)} placeholder="Örn. USA Karma Sevkiyat — Aralık 2026" /></Field></div><Field label="İş Emri Numarası"><Input className="font-mono" value={workOrderNumber} onChange={e => setWorkOrderNumber(e.target.value)} /></Field><Field label="Markalama"><Input value={marking} onChange={e => setMarking(e.target.value)} /></Field><Field label="SKU Kodu"><Input className="font-mono uppercase" value={sku} onChange={e => setSku(e.target.value)} /></Field><Field label="Müşteri / Firma"><Input value={customer} onChange={e => setCustomer(e.target.value)} /></Field><Field label="Ürün Adı"><Input value={product} onChange={e => setProduct(e.target.value)} /></Field><Field label="Sevkiyat Ürün Adedi"><CountInput value={plannedQuantity} onValueChange={setPlannedQuantity} placeholder="Örn. 500.000" /></Field><div className="sm:col-span-2"><Field label="Sevkiyat Notu"><Textarea rows={4} value={notes} onChange={e => setNotes(e.target.value)} /></Field></div></div><DialogFooter><Button variant="outline" onClick={() => setOpen(false)}>İptal</Button><Button onClick={submit} disabled={saving || !workOrderNumber.trim() || !customer.trim() || !product.trim()}>{saving && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}Kaydet</Button></DialogFooter></DialogContent></Dialog>;
}

function QrDialog({ shipment, pallet, dataUrl, marking, open, onOpenChange, onPrintQr, onPrintCard }: { shipment: Shipment | null; pallet: ShipmentPallet | null; dataUrl: string; marking: string; open: boolean; onOpenChange: (open: boolean) => void; onPrintQr: () => void; onPrintCard: () => void }) {
  if (!shipment || !pallet) return null;
  const url = typeof window !== 'undefined' ? `${window.location.origin}/shipments/pallet/${shipment.id}/${pallet.id}?t=${pallet.qrToken}` : '';
  return <Dialog open={open} onOpenChange={onOpenChange}><DialogContent className="max-w-md"><DialogHeader><DialogTitle>{pallet.name} QR Kodu</DialogTitle><DialogDescription>Telefon kamerasıyla okutulduğunda doğrudan bu paletin içerik düzenleme ekranı açılır.</DialogDescription></DialogHeader><div className="rounded-2xl border bg-white p-5 text-center text-slate-950">{dataUrl ? <img src={dataUrl} alt={`${pallet.name} QR kodu`} className="mx-auto aspect-square w-full max-w-[300px]" /> : <Loader2 className="mx-auto h-8 w-8 animate-spin" />}<div className="mt-3 font-mono text-sm font-bold">{pallet.code}</div><div className="mt-1 text-xs text-slate-500">İE {shipment.workOrderNumber}{marking ? ` · ${marking}` : ''}</div></div><DialogFooter className="grid gap-2 sm:grid-cols-3"><Button variant="outline" asChild><a href={url} target="_blank" rel="noreferrer"><QrCode className="mr-2 h-4 w-4" />Aç</a></Button><Button onClick={onPrintQr}><Printer className="mr-2 h-4 w-4" />QR Yazdır</Button><Button variant="outline" onClick={onPrintCard}><ClipboardList className="mr-2 h-4 w-4" />Palet Kartı</Button></DialogFooter></DialogContent></Dialog>;
}

function PalletQrPrint({ shipment, pallet, qrDataUrl, marking }: { shipment: Shipment; pallet: ShipmentPallet; qrDataUrl: string; marking: string }) {
  return <div className="qr-print-page bg-white p-2 text-slate-950"><div className="mx-auto flex w-full max-w-[185mm] flex-col items-center rounded-[6mm] border-[3px] border-slate-950 p-[5mm] text-center"><img src={qrDataUrl} alt="Palet QR" className="aspect-square w-full max-w-[148mm] object-contain" /><div className="mt-[3mm] grid w-full grid-cols-[34mm_1fr] gap-x-[4mm] gap-y-[1.5mm] border-t-[2px] border-slate-950 pt-[3mm] text-left text-[13pt] leading-tight"><div className="font-bold text-slate-600">Palet</div><div className="font-mono font-black">{pallet.code}</div><div className="font-bold text-slate-600">İş Emri</div><div className="font-black">{shipment.workOrderNumber}</div><div className="font-bold text-slate-600">Markalama</div><div className="font-black">{marking || '—'}</div></div></div></div>;
}

function ShipmentFinalReport({ shipment, marking }: { shipment: Shipment; marking: string }) {
  const pallets = shipment.pallets || [];
  const totals = getShipmentPlanningTotals(shipment);
  const rows = pallets.reduce<Array<{ pallet: ShipmentPallet; item: ReturnType<typeof groupPalletAllocations>[number] | null; first: boolean; sampleCount: number }>>((result, pallet) => {
    const grouped = groupPalletAllocations(pallet.allocations);
    const sampleCounts = new Map(getShipmentWitnessLots(shipment, pallet).map(row => [row.lotId, row.count]));
    if (grouped.length) result.push(...grouped.map((item, index) => ({ pallet, item, first: index === 0, sampleCount: sampleCounts.get(item.lotId) ?? 0 })));
    else result.push({ pallet, item: null, first: true, sampleCount: 0 });
    return result;
  }, []);
  const date = new Date().toLocaleString('tr-TR');
  return <div className="mx-auto min-h-[190mm] w-[277mm] bg-white p-5 text-slate-950"><div className="border-2 border-slate-900"><div className="flex items-start justify-between border-b-2 border-slate-900 p-5"><div><div className="text-xs font-bold tracking-[0.24em]">MEDEF DEFENCE</div><h1 className="mt-1 text-2xl font-black">SEVKİYAT SONUÇ RAPORU</h1><div className="mt-2 text-xs text-slate-600">Rapor Tarihi: {date}</div></div><div className="grid min-w-[360px] grid-cols-[110px_1fr] gap-x-4 gap-y-1 text-sm"><span className="font-bold text-slate-500">İş Emri</span><span className="font-mono font-black">{shipment.workOrderNumber}</span><span className="font-bold text-slate-500">Markalama</span><span className="font-semibold">{marking || '—'}</span><span className="font-bold text-slate-500">Müşteri</span><span className="font-semibold">{shipment.customerName}</span><span className="font-bold text-slate-500">Ürün</span><span className="font-semibold">{shipment.productName || shipment.product || '—'}</span></div></div><div className="grid grid-cols-5 border-b-2 border-slate-900 bg-slate-100 text-center text-xs"><div className="border-r p-3"><div className="text-slate-500">Palet</div><strong className="text-base">{pallets.length}</strong></div><div className="border-r p-3"><div className="text-slate-500">Koli</div><strong className="text-base">{totals.boxCount.toLocaleString('tr-TR')}</strong></div><div className="border-r p-3"><div className="text-slate-500">Toplam Adet</div><strong className="text-base">{totals.allocatedQuantity.toLocaleString('tr-TR')}</strong></div><div className="border-r p-3"><div className="text-slate-500">Lot</div><strong className="text-base">{shipment.lots?.length || 0}</strong></div><div className="p-3"><div className="text-slate-500">Şahit Numune</div><strong className="text-base">{totals.witnessSampleCount.toLocaleString('tr-TR')}</strong></div></div><table className="w-full border-collapse text-[10px]"><thead><tr className="bg-slate-900 text-left text-white"><th className="p-2">Palet</th><th className="p-2">Durum</th><th className="p-2">Lot</th><th className="p-2">Ürün</th><th className="p-2 text-right">Koli</th><th className="p-2 text-right">Adet</th><th className="p-2 text-right">Şahit Numune</th><th className="p-2">Kalite Kontrol</th><th className="p-2">Depo / Çıkış</th></tr></thead><tbody>{rows.map(({ pallet, item, first, sampleCount }, index) => <tr key={`${pallet.id}-${item?.lotId || 'empty'}-${index}`} className="border-t align-top"><td className="p-2"><div className="font-bold">{first ? pallet.name : ''}</div><div className="font-mono text-[9px] text-slate-500">{first ? pallet.code : ''}</div></td><td className="p-2 font-semibold">{first ? getPalletStatus(pallet) : ''}</td><td className="p-2 font-mono font-bold">{item?.lotNumber || '—'}</td><td className="p-2">{item?.productName || '—'}</td><td className="p-2 text-right font-semibold">{item?.boxCount.toLocaleString('tr-TR') || '0'}</td><td className="p-2 text-right font-semibold">{item?.quantity.toLocaleString('tr-TR') || '0'}</td><td className="p-2 text-right font-semibold">{sampleCount.toLocaleString('tr-TR')}</td><td className="p-2">{first ? <><div className="font-semibold">{pallet.qualityCheckedBy || '—'}</div><div className="text-[9px] text-slate-500">{formatPrintDate(pallet.qualityCheckedAt)}</div></> : null}</td><td className="p-2">{first ? <><div>{pallet.warehouseDispatchedBy || '—'} · {formatPrintDate(pallet.warehouseDispatchedAt)}</div><div className="mt-1 font-semibold">{pallet.factoryExitedBy || '—'} · {formatPrintDate(pallet.factoryExitedAt)}</div></> : null}</td></tr>)}</tbody></table><div className="grid grid-cols-3 gap-10 p-8 pt-14 text-center text-xs"><div className="border-t border-slate-900 pt-2">Sevkiyat Sorumlusu</div><div className="border-t border-slate-900 pt-2">Kalite Kontrol</div><div className="border-t border-slate-900 pt-2">Depo / Çıkış Onayı</div></div></div></div>;
}

const formatPrintDate = (value?: string | null) => value ? new Date(value).toLocaleString('tr-TR') : '—';

function Field({ label, children }: { label: string; children: React.ReactNode }) { return <div className="space-y-2"><Label>{label}</Label>{children}</div>; }
function MiniMetric({ label, value }: { label: string; value: string }) { return <div className="rounded-md bg-muted/60 px-2 py-1"><div className="text-[10px] uppercase text-muted-foreground">{label}</div><div className="text-xs font-semibold tabular-nums">{value}</div></div>; }
function Metric({ label, value, icon }: { label: string; value: string; icon: React.ReactNode }) { return <div className="flex items-center gap-2 rounded-lg border bg-muted/20 px-2.5 py-1.5"><div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md bg-primary/10 text-primary [&>svg]:h-3.5 [&>svg]:w-3.5">{icon}</div><div className="min-w-0"><div className="truncate text-[10px] text-muted-foreground">{label}</div><div className="truncate text-sm font-bold leading-tight tabular-nums">{value}</div></div></div>; }
function SummaryPill({ icon, label, value, tone }: { icon: React.ReactNode; label: string; value: string; tone: 'blue' | 'violet' | 'amber' | 'emerald' | 'slate' }) { const colors = { blue: 'bg-blue-50 text-blue-700 border-blue-200/70 dark:bg-blue-950/40 dark:text-blue-300 dark:border-blue-900', violet: 'bg-violet-50 text-violet-700 border-violet-200/70 dark:bg-violet-950/40 dark:text-violet-300 dark:border-violet-900', amber: 'bg-amber-50 text-amber-700 border-amber-200/70 dark:bg-amber-950/40 dark:text-amber-300 dark:border-amber-900', emerald: 'bg-emerald-50 text-emerald-700 border-emerald-200/70 dark:bg-emerald-950/40 dark:text-emerald-300 dark:border-emerald-900', slate: 'bg-slate-100 text-slate-700 border-slate-200/70 dark:bg-slate-800/60 dark:text-slate-200 dark:border-slate-700' }; return <div className={cn('inline-flex shrink-0 items-center gap-1.5 rounded-lg border px-2 py-1 text-xs [&>svg]:h-3.5 [&>svg]:w-3.5', colors[tone])}>{icon}<span className="opacity-80">{label}:</span><strong className="tabular-nums">{value}</strong></div>; }
function EmptyState({ icon, title, text, compact = false }: { icon: React.ReactNode; title: string; text: string; compact?: boolean }) { return <div className={cn('flex flex-col items-center justify-center px-5 text-center text-muted-foreground', compact ? 'min-h-40' : 'min-h-64')}><div className="mb-3 text-primary [&>svg]:h-9 [&>svg]:w-9">{icon}</div><div className="font-semibold text-foreground">{title}</div><p className="mt-1 max-w-sm text-xs">{text}</p></div>; }
function LegacyShipmentCard({ shipment, canManage, canDelete, onInitialize, onDelete }: { shipment: Shipment; canManage: boolean; canDelete: boolean; onInitialize: () => Promise<void>; onDelete: () => void }) { const [loading, setLoading] = React.useState(false); return <Card className="flex items-center justify-center"><div className="max-w-lg p-8 text-center"><Warehouse className="mx-auto h-12 w-12 text-primary" /><h2 className="mt-4 text-xl font-bold">Eski sevkiyat kaydı</h2><p className="mt-2 text-sm text-muted-foreground">İE {shipment.workOrderNumber} kaydı korunuyor. Palet ve lot çalışma alanını kullanmak için mevcut {shipment.palletCount || 1} paletle planı başlatabilirsiniz.</p><div className="mt-5 flex flex-wrap justify-center gap-2">{canManage && <Button disabled={loading} onClick={async () => { setLoading(true); try { await onInitialize(); } finally { setLoading(false); } }}>{loading && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}Palet Planını Başlat</Button>}{canDelete && <Button variant="destructive" onClick={onDelete}><Trash2 className="mr-2 h-4 w-4" />Eski Planı Sil</Button>}</div></div></Card>; }
