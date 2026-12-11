
"use client";

import * as React from "react";
import dynamic from "next/dynamic";
import { GkkProductPicker } from '@/components/gkk-product-picker';
import { GkkLabelStatus, GkkSampleLabel } from "@/components/gkk-sample-label";
import { GkkMobileRecord } from "@/components/gkk-mobile-record";
import { useGkkTrackingRecords } from "@/hooks/use-gkk-tracking-records";
import { recentGkkTrackingRange } from "@/lib/gkk-tracking-range";
import { normalizeQCDecimalText } from "@/lib/quality-control";
import { useStore, type GkkItem } from "@/lib/store";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Label } from "@/components/ui/label";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Calendar } from "@/components/ui/calendar";
import { Loader2, PlusCircle, CalendarIcon, MoreHorizontal, Edit, Trash2, Printer, CheckCircle2, AlertTriangle, XCircle } from "lucide-react";
import { useToast } from "@/hooks/use-toast";
import { format, isValid, parseISO } from "date-fns";
import { tr } from "date-fns/locale";
import { cn } from "@/lib/utils";
import { Textarea } from "@/components/ui/textarea";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { renderToStaticMarkup } from "react-dom/server";
import { Badge } from "@/components/ui/badge";
import { Archive, FileDown, FileSpreadsheet } from "lucide-react";
import {
  createDefaultWitnessStorageState,
  subscribeWitnessPalletStorage,
  type WitnessPalletStorageState,
} from "@/lib/witness-pallet-storage";
import { GkkPlaceWitnessDialog } from "@/components/witness-storage/gkk-place-witness-dialog";

const GkkReportFormDialog = dynamic(() => import("./gkk-report-form-dialog").then(module => module.GkkReportFormDialog), { ssr: false });

const GkkDialog = ({
  isOpen,
  setOpen,
  onSave,
  item,
  placedAtLabel,
  onOpenWitnessPlace,
}: {
  isOpen: boolean;
  setOpen: (open: boolean) => void;
  onSave: (data: any) => void;
  item: GkkItem | null;
  placedAtLabel?: string;
  onOpenWitnessPlace?: (item: GkkItem) => void;
}) => {
  const { gkkSuppliers, gkkProducts, gkkTypes, getNextGkkLotSequence } = useStore();
  const isEditing = !!item;

  const [shipmentDate, setShipmentDate] = React.useState<Date | undefined>(new Date());
  const [acceptanceDate, setAcceptanceDate] = React.useState<Date | undefined>(new Date());
  const [supplier, setSupplier] = React.useState("");
  const [product, setProduct] = React.useState("");
  const [productType, setProductType] = React.useState("");
  const [quantityKg, setQuantityKg] = React.useState("");
  const [quantityUnits, setQuantityUnits] = React.useState("");
  const [witnessSampleQuantity, setWitnessSampleQuantity] = React.useState("");
  const [packagingCount, setPackagingCount] = React.useState("");
  const [invoiceNumber, setInvoiceNumber] = React.useState("");
  const [rawMaterialLot, setRawMaterialLot] = React.useState("");
  const [description, setDescription] = React.useState("");
  const [status, setStatus] = React.useState<GkkItem['status']>("Onaylandı");

  // Sync state with item when editing or opening for new
  React.useEffect(() => {
    if (isOpen) {
      if (item) {
        setShipmentDate(new Date(item.shipmentDate));
        setAcceptanceDate(new Date(item.acceptanceDate));
        setSupplier(item.supplier || "");
        setProduct(item.product || "");
        setProductType(item.productType || "");
        setQuantityKg(item.quantityKg ? normalizeQCDecimalText(item.quantityKg) : "");
        setQuantityUnits(item.quantityUnits ? String(item.quantityUnits) : "");
        setWitnessSampleQuantity(item.witnessSampleQuantity ? String(item.witnessSampleQuantity) : "");
        setPackagingCount(item.packagingCount || "");
        setInvoiceNumber(item.invoiceNumber || "");
        setRawMaterialLot(item.rawMaterialLot || "");
        setDescription(item.description || "");
        setStatus(item.status || "Onaylandı");
      } else {
        setShipmentDate(new Date());
        setAcceptanceDate(new Date());
        setSupplier("");
        setProduct("");
        setProductType("");
        setQuantityKg("");
        setQuantityUnits("");
        setWitnessSampleQuantity("");
        setPackagingCount("");
        setInvoiceNumber("");
        setRawMaterialLot("");
        setDescription("");
        setStatus("Onaylandı");
      }
    }
  }, [item, isOpen]);

  const generateLotNumber = React.useCallback(async () => {
      if (isEditing || !product || !supplier) {
          return;
      }
      
      const selectedProduct = gkkProducts.find(p => p.name === product);
      const selectedSupplier = gkkSuppliers.find(s => s.name === supplier);

      if (!selectedProduct || !selectedSupplier) {
          setRawMaterialLot("");
          return;
      }

      const year = format(acceptanceDate || new Date(), 'yy');
      const sequence = await getNextGkkLotSequence(product, format(acceptanceDate || new Date(), 'yyyy'));
      const sequenceStr = String(sequence).padStart(3, '0');
      const supplierCode = selectedSupplier.code.padStart(2, '0');
      const productCode = selectedProduct.code.padStart(2, '0');

      setRawMaterialLot(`${year}${sequenceStr}${supplierCode}${productCode}`);

  }, [product, supplier, acceptanceDate, isEditing, gkkProducts, gkkSuppliers, getNextGkkLotSequence]);

  React.useEffect(() => {
    generateLotNumber();
  }, [generateLotNumber]);


  const handleSubmit = () => {
    const data = {
      shipmentDate: shipmentDate!.toISOString(),
      acceptanceDate: acceptanceDate!.toISOString(),
      supplier,
      product,
      productType,
      quantityKg: quantityKg ? parseFloat(quantityKg.replace(',', '.')) : null,
      quantityUnits: quantityUnits ? parseInt(quantityUnits, 10) : null,
      witnessSampleQuantity: witnessSampleQuantity ? Math.max(0, parseInt(witnessSampleQuantity, 10) || 0) : null,
      packagingCount,
      invoiceNumber,
      rawMaterialLot,
      description,
      status,
    };
    onSave(data);
  };

  return (
    <Dialog open={isOpen} onOpenChange={setOpen}>
      <DialogContent className="max-h-[94dvh] w-[calc(100%-1rem)] overflow-y-auto rounded-xl p-3 sm:max-w-2xl sm:p-6" onOpenAutoFocus={event => event.preventDefault()}>
        <DialogHeader>
          <DialogTitle>{isEditing ? "GKK Kaydını Düzenle" : "Yeni GKK Kaydı Oluştur"}</DialogTitle>
          <DialogDescription>
            Girdi kalite kontrolü için bilgileri girin.
          </DialogDescription>
        </DialogHeader>
        <div className="min-w-0">
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 py-2 sm:gap-4 sm:py-4">
                <div className="space-y-2">
                    <Label>Sevk Tarihi</Label>
                    <Popover>
                        <PopoverTrigger asChild>
                            <Button variant={"outline"} className={cn("w-full justify-start text-left font-normal", !shipmentDate && "text-muted-foreground")}>
                                <CalendarIcon className="mr-2 h-4 w-4" />
                                {shipmentDate ? format(shipmentDate, "d MMMM yyyy", { locale: tr }) : <span>Tarih seçin</span>}
                            </Button>
                        </PopoverTrigger>
                        <PopoverContent className="w-auto p-0"><Calendar mode="single" selected={shipmentDate} onSelect={setShipmentDate} initialFocus locale={tr}/></PopoverContent>
                    </Popover>
                </div>
                <div className="space-y-2">
                    <Label>Kabul Tarihi</Label>
                    <Popover>
                        <PopoverTrigger asChild>
                            <Button variant={"outline"} className={cn("w-full justify-start text-left font-normal", !acceptanceDate && "text-muted-foreground")}>
                                <CalendarIcon className="mr-2 h-4 w-4" />
                                {acceptanceDate ? format(acceptanceDate, "d MMMM yyyy", { locale: tr }) : <span>Tarih seçin</span>}
                            </Button>
                        </PopoverTrigger>
                        <PopoverContent className="w-auto p-0"><Calendar mode="single" selected={acceptanceDate} onSelect={setAcceptanceDate} initialFocus locale={tr}/></PopoverContent>
                    </Popover>
                </div>
                <div className="space-y-2">
                    <Label>Sevkiyatı Yapan Firma</Label>
                    <Select value={supplier} onValueChange={setSupplier}>
                        <SelectTrigger><SelectValue placeholder="Firma Seçin" /></SelectTrigger>
                        <SelectContent>
                            {gkkSuppliers.map(s => <SelectItem key={s.id} value={s.name}>{s.code} - {s.name}</SelectItem>)}
                        </SelectContent>
                    </Select>
                </div>
                <div className="space-y-2">
                    <Label>Gelen Ürün</Label>
                    <GkkProductPicker products={gkkProducts} value={product} onChange={setProduct} />
                </div>
                <div className="space-y-2">
                    <Label>Türü</Label>
                    <Select value={productType} onValueChange={setProductType}>
                        <SelectTrigger><SelectValue placeholder="Tür Seçin" /></SelectTrigger>
                        <SelectContent>
                            {gkkTypes.map(t => <SelectItem key={t.id} value={t.name}>{t.name}</SelectItem>)}
                        </SelectContent>
                    </Select>
                </div>
                <div className="space-y-2">
                    <Label>Miktar (kg)</Label>
                    <Input type="text" value={quantityKg} onChange={e => setQuantityKg(normalizeQCDecimalText(e.target.value))} placeholder="Opsiyonel" />
                </div>
                <div className="space-y-2">
                    <Label>Miktar (Adet)</Label>
                    <Input type="number" value={quantityUnits} onChange={e => setQuantityUnits(e.target.value)} placeholder="Opsiyonel" />
                </div>
                <div className="space-y-2">
                    <Label>Sandık/Palet Sayısı</Label>
                    <Input value={packagingCount} onChange={e => setPackagingCount(e.target.value)} />
                </div>
                <div className="space-y-2">
                    <Label>Fatura No</Label>
                    <Input value={invoiceNumber} onChange={e => setInvoiceNumber(e.target.value)} />
                </div>
                <div className="space-y-2">
                    <Label>Hammadde Lot Numarası</Label>
                    <Input value={rawMaterialLot} onChange={e => setRawMaterialLot(e.target.value)} />
                </div>
                <div className="space-y-2">
                    <Label>Şahit Numune Adedi</Label>
                    <Input type="number" min="0" value={witnessSampleQuantity} onChange={e => setWitnessSampleQuantity(e.target.value)} placeholder="Opsiyonel" />
                </div>
                <div className="space-y-2 col-span-1 sm:col-span-2 lg:col-span-3">
                    <Label>Onay Durumu</Label>
                    <div className="grid grid-cols-1 gap-2 min-[400px]:grid-cols-3">
                        <Button 
                            type="button" 
                            variant={status === 'Onaylandı' ? 'default' : 'outline'} 
                            className={cn("flex-1", status === 'Onaylandı' && "bg-green-600 hover:bg-green-700")}
                            onClick={() => setStatus('Onaylandı')}
                        >
                            <CheckCircle2 className="mr-2 h-4 w-4" /> Onaylandı
                        </Button>
                        <Button 
                            type="button" 
                            variant={status === 'Şartlı Kabul' ? 'default' : 'outline'} 
                            className={cn("flex-1", status === 'Şartlı Kabul' && "bg-yellow-500 hover:bg-yellow-600 text-black")}
                            onClick={() => setStatus('Şartlı Kabul')}
                        >
                            <AlertTriangle className="mr-2 h-4 w-4" /> Şartlı Kabul
                        </Button>
                        <Button 
                            type="button" 
                            variant={status === 'Reddedildi' ? 'default' : 'outline'} 
                            className={cn("flex-1", status === 'Reddedildi' && "bg-red-600 hover:bg-red-700")}
                            onClick={() => setStatus('Reddedildi')}
                        >
                            <XCircle className="mr-2 h-4 w-4" /> Red
                        </Button>
                    </div>
                </div>
                <div className="space-y-2 col-span-1 sm:col-span-2 lg:col-span-3">
                    <Label>Açıklamalar</Label>
                    <Textarea value={description} onChange={e => setDescription(e.target.value)} placeholder="GKK test sonuçları veya ek notlar..."/>
                </div>
            </div>
        </div>
        <DialogFooter className="sticky -bottom-3 flex-wrap gap-2 border-t bg-background py-3 sm:static sm:justify-between sm:border-0 sm:py-0">
          <div>
            {isEditing && item && onOpenWitnessPlace && (
              placedAtLabel ? (
                <Badge variant="outline" className="h-9 border-emerald-300 bg-emerald-50 px-3 text-xs font-medium text-emerald-800">
                  <Archive className="mr-1.5 h-3.5 w-3.5" />Şahit Depoda: {placedAtLabel}
                </Badge>
              ) : (
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => onOpenWitnessPlace({ ...item, witnessSampleQuantity: witnessSampleQuantity ? Math.max(0, parseInt(witnessSampleQuantity, 10) || 0) : item.witnessSampleQuantity })}
                >
                  <Archive className="mr-2 h-4 w-4 text-primary" />Şahit Deposuna Yerleştir
                </Button>
              )
            )}
          </div>
          <div className="flex gap-2">
            <Button variant="outline" onClick={() => setOpen(false)}>İptal</Button>
            <Button onClick={handleSubmit}>{isEditing ? 'Kaydet' : 'Oluştur'}</Button>
          </div>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
};

const LabelToPrint = ({ item, width, height, labelIndex, totalLabels, showDescription, descriptionOverride }: { item: GkkItem, width: number, height: number, labelIndex: number, totalLabels: number, showDescription: boolean, descriptionOverride: string }) => {
    const formatMiktar = () => {
        const kg = item.quantityKg ? `${String(item.quantityKg)} kg` : '';
        const adet = item.quantityUnits ? `${item.quantityUnits.toLocaleString('tr-TR')} adet` : '';
        if (kg && adet) return `${kg} / ${adet}`;
        return kg || adet || 'Belirtilmemiş';
    }

    const formattedLotNumber = totalLabels > 1
        ? `${item.rawMaterialLot}-${String(labelIndex).padStart(2, '0')}/${String(totalLabels).padStart(2, '0')}`
        : item.rawMaterialLot;

    return (
        <div className="printable-label bg-white text-black font-sans flex flex-col justify-start" style={{ width: `${width}mm`, height: `${height}mm`, padding: '10px', boxSizing: 'border-box', border: '2px solid black' }}>
            <header className="text-center border-b-2 border-black pb-1 mb-2">
                 <h1 className="text-center font-bold text-base">GKK MALZEME TANITIM ETİKETİ</h1>
            </header>
            <div className="flex-grow grid grid-cols-2 gap-x-4 text-xs mt-2">
                 <div className="space-y-1">
                    <p><strong className="font-semibold w-[90px] inline-block">MALZEME ADI:</strong>{item.product} ({item.productType})</p>
                    <p><strong className="font-semibold w-[90px] inline-block">SEVK TARİHİ:</strong>{format(new Date(item.shipmentDate), 'dd.MM.yyyy')}</p>
                    <p><strong className="font-semibold w-[90px] inline-block">FATURA NO:</strong>{item.invoiceNumber}</p>
                 </div>
                 <div className="space-y-1">
                    <p><strong className="font-semibold w-[90px] inline-block">MİKTAR:</strong>{formatMiktar()}</p>
                    <p><strong className="font-semibold w-[90px] inline-block">KONTROL TARİHİ:</strong>{format(new Date(item.acceptanceDate), 'dd.MM.yyyy')}</p>
                    <p><strong className="font-semibold w-[90px] inline-block">ONAY DURUMU:</strong><GkkLabelStatus status={item.status} /></p>
                 </div>
             </div>
            <div className="mt-2 text-center">
                <strong className="block text-xs font-semibold mb-1">LOT NUMARASI</strong>
                <p className="font-bold text-xl border-2 border-black py-1 rounded-md tracking-wider">
                  {formattedLotNumber}
                </p>
            </div>
            {showDescription && descriptionOverride && (
                <div className="mt-2 border-t border-dotted border-black pt-1">
                    <strong className="text-[10px] font-semibold block">AÇIKLAMA:</strong>
                    <p className="text-[10px] leading-tight whitespace-pre-wrap break-words">
                        {descriptionOverride}
                    </p>
                </div>
            )}
            <div className="text-center text-[8px] mt-auto border-t border-black pt-1">
                Bu Etiket MEDEF ERP sistemi tarafından hazırlanmıştır.
            </div>
        </div>
    );
};


const PrintPreviewDialog = ({
  isOpen,
  setOpen,
  item,
}: {
  isOpen: boolean,
  setOpen: (open: boolean) => void,
  item: GkkItem | null,
}) => {
    const [width, setWidth] = React.useState(100);
    const [height, setHeight] = React.useState(70);
    const [showDescription, setShowDescription] = React.useState(true);
    const [descriptionOverride, setDescriptionOverride] = React.useState("");
    const [includeSample, setIncludeSample] = React.useState(false);
    const [sampleQuantity, setSampleQuantity] = React.useState("");
    const [sampleDate, setSampleDate] = React.useState(() => format(new Date(), 'yyyy-MM-dd'));
    
    React.useEffect(() => {
        if (item) {
            setDescriptionOverride(item.description || "");
            setShowDescription(!!item.description);
            setIncludeSample(false);
            setSampleQuantity("");
            setSampleDate(format(new Date(), 'yyyy-MM-dd'));
        }
    }, [item, isOpen]);
    
    if (!item) return null;

    const totalLabels = !item.packagingCount || isNaN(parseInt(item.packagingCount, 10)) || parseInt(item.packagingCount, 10) < 1 ? 1 : parseInt(item.packagingCount, 10);
    
    const handlePrint = () => {
        const printArea = document.getElementById('print-area');
        if (!printArea) return;
        const printContent = printArea.innerHTML;

        const printWindow = window.open('', '', 'height=800,width=1200');
        if (printWindow) {
            printWindow.document.write(`
                <html>
                <head>
                    <title>Etiket Yazdır</title>
                    <style>
                        ${Array.from(document.styleSheets).map(s => { try { return Array.from(s.cssRules).map(r => r.cssText).join('') } catch { return '' }}).join('\n')}
                        @page { size: ${width}mm ${height}mm !important; margin: 0 !important; }
                        html, body { margin: 0 !important; padding: 0 !important; background: #fff !important; font-family: Arial, Helvetica, sans-serif; -webkit-print-color-adjust: exact !important; print-color-adjust: exact !important; }
                        .print-area > div { page-break-after: always; break-inside: avoid; width: ${width}mm !important; height: ${height}mm !important; box-sizing: border-box !important; }
                        .print-area > div:last-child { page-break-after: auto; }
                        .print-area [data-gkk-sample-label] {
                            display: flex !important;
                            flex-direction: column !important;
                            justify-content: space-between !important;
                            padding: 2.5mm !important;
                            border: 1.8px solid #000 !important;
                            box-sizing: border-box !important;
                            overflow: hidden !important;
                        }
                        .print-area [data-gkk-sample-label] .gkk-sample-top {
                            display: flex !important;
                            flex-direction: column !important;
                            gap: 1.1mm !important;
                            flex: 1 !important;
                            min-height: 0 !important;
                            overflow: hidden !important;
                        }
                        .print-area [data-gkk-sample-label] table {
                            width: 100% !important;
                            border-collapse: collapse !important;
                        }
                        .print-area [data-gkk-sample-label] .gkk-sample-lot {
                            margin-top: 1.4mm !important;
                            padding: 1.2mm 2mm !important;
                            border: 1.8px solid #000 !important;
                            border-radius: 1.8mm !important;
                        }
                    </style>
                </head>
                <body>
                    <div class="print-area">${printContent}</div>
                </body>
                </html>
            `);
            printWindow.document.close();
            printWindow.focus();
            printWindow.print();
            printWindow.close();
        }
    }

    return (
        <Dialog open={isOpen} onOpenChange={setOpen}>
            <DialogContent className="w-[calc(100%-1rem)] max-w-4xl max-h-[94dvh] overflow-y-auto rounded-xl p-3 sm:p-6" onOpenAutoFocus={event => event.preventDefault()}>
                <DialogHeader>
                    <DialogTitle>Etiket Önizleme ve Yazdırma</DialogTitle>
                    <DialogDescription>
                        {totalLabels} malzeme etiketi{includeSample ? ' + 1 numune etiketi' : ''} yazdırılacak. Her etiket ayrı bir sayfada basılacaktır.
                    </DialogDescription>
                </DialogHeader>
                <div className="flex flex-wrap gap-2" role="group" aria-label="Etiket boyutu hızlı seçimi">
                    {[{ width: 70, height: 100 }, { width: 100, height: 70 }].map((size) => (
                        <Button
                            key={`${size.width}x${size.height}`}
                            type="button"
                            size="sm"
                            variant={width === size.width && height === size.height ? 'default' : 'outline'}
                            aria-pressed={width === size.width && height === size.height}
                            onClick={() => { setWidth(size.width); setHeight(size.height); }}
                        >
                            {size.width}×{size.height} mm
                        </Button>
                    ))}
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 items-end">
                     <div className="space-y-2">
                        <Label htmlFor="width">Genişlik (mm)</Label>
                        <Input id="width" type="number" value={width} onChange={(e) => setWidth(Number(e.target.value))} />
                    </div>
                     <div className="space-y-2">
                        <Label htmlFor="height">Yükseklik (mm)</Label>
                        <Input id="height" type="number" value={height} onChange={(e) => setHeight(Number(e.target.value))} />
                    </div>
                    <div className="space-y-2 col-span-2">
                        <div className="flex items-center space-x-2 mb-2">
                            <input 
                                type="checkbox" 
                                id="showDesc" 
                                checked={showDescription} 
                                onChange={(e) => setShowDescription(e.target.checked)}
                                className="h-4 w-4 rounded border-gray-300 text-primary focus:ring-primary"
                            />
                            <Label htmlFor="showDesc" className="cursor-pointer">Açıklama Yazdır</Label>
                        </div>
                        {showDescription && (
                            <Input 
                                placeholder="Etiket açıklaması..." 
                                value={descriptionOverride} 
                                onChange={(e) => setDescriptionOverride(e.target.value)}
                                className="h-8 text-xs"
                            />
                        )}
                    </div>
                </div>
                <div className="space-y-3 rounded-lg border p-3">
                    <label className="flex items-center gap-2 font-medium">
                        <input type="checkbox" checked={includeSample} onChange={event => setIncludeSample(event.target.checked)} className="h-4 w-4" />
                        Numune Etiketi Yazdır
                    </label>
                    {includeSample && <div className="grid gap-3 sm:grid-cols-2">
                        <div className="space-y-1"><Label htmlFor="sample-quantity">Numune Adedi (isteğe bağlı)</Label><Input id="sample-quantity" inputMode="numeric" value={sampleQuantity} onChange={event => setSampleQuantity(event.target.value.replace(/[^0-9]/g, ''))} /></div>
                        <div className="space-y-1"><Label htmlFor="sample-date">Numune Tarihi</Label><Input id="sample-date" type="date" value={sampleDate} onChange={event => setSampleDate(event.target.value)} /></div>
                    </div>}
                </div>
                <div role="region" aria-label="Etiket önizlemesi" tabIndex={0} className="max-h-[45dvh] min-w-0 overflow-auto overscroll-x-contain border rounded-md p-2 sm:p-4 bg-muted">
                    <div id="print-area" className="flex min-w-max flex-col gap-4 items-center">
                        {Array.from({ length: totalLabels }).map((_, index) => (
                            <LabelToPrint 
                                key={index} 
                                item={item} 
                                width={width} 
                                height={height} 
                                labelIndex={index + 1} 
                                totalLabels={totalLabels} 
                                showDescription={showDescription}
                                descriptionOverride={descriptionOverride}
                            />
                        ))}
                        {includeSample && <GkkSampleLabel item={item} width={width} height={height} quantity={sampleQuantity} date={sampleDate} description={showDescription ? descriptionOverride : ''} />}
                    </div>
                </div>
                <DialogFooter>
                    <Button variant="outline" onClick={() => setOpen(false)}>Kapat</Button>
                    <Button onClick={handlePrint}><Printer className="mr-2 h-4 w-4" /> Yazdır</Button>
                </DialogFooter>
            </DialogContent>
        </Dialog>
    );
};


export default function GkkTakipPage() {
  const {
    currentUser,
    addGkkItem,
    updateGkkItem,
    deleteGkkItem,
    fetchGkkSuppliers,
    fetchGkkProducts,
    fetchGkkTypes,
    dataLoaded,
    hasPermission,
  } = useStore();
  const { toast } = useToast();
  const [isDialogOpen, setDialogOpen] = React.useState(false);
  const [editingItem, setEditingItem] = React.useState<GkkItem | null>(null);
  const [isAlertOpen, setAlertOpen] = React.useState(false);
  const [itemToDelete, setItemToDelete] = React.useState<string | null>(null);
  const [isPrintDialogOpen, setPrintDialogOpen] = React.useState(false);
  const [itemToPrint, setItemToPrint] = React.useState<GkkItem | null>(null);
  const [isReportOpen, setReportOpen] = React.useState(false);
  const [reportItem, setReportItem] = React.useState<GkkItem | null>(null);
  const [downloadItem, setDownloadItem] = React.useState<GkkItem | null>(null);
  const [witnessStorage, setWitnessStorage] = React.useState<WitnessPalletStorageState>(() => createDefaultWitnessStorageState());
  const [witnessPlaceItem, setWitnessPlaceItem] = React.useState<GkkItem | null>(null);
  
  // Filtreleme State'leri
  const [searchTerm, setSearchTerm] = React.useState("");
  const [date, setDate] = React.useState(() => recentGkkTrackingRange());
  const appliedFrom = format(date.from, "yyyy-MM-dd");
  const appliedTo = format(date.to, "yyyy-MM-dd");
  const [draftFrom, setDraftFrom] = React.useState(appliedFrom);
  const [draftTo, setDraftTo] = React.useState(appliedTo);
  const from = React.useMemo(() => parseISO(draftFrom), [draftFrom]);
  const to = React.useMemo(() => parseISO(draftTo), [draftTo]);
  const validDraft = isValid(from) && isValid(to) && from <= to;
  const hasDateChange = draftFrom !== appliedFrom || draftTo !== appliedTo;

  React.useEffect(() => {
    if (!validDraft || !hasDateChange) return;
    const timer = window.setTimeout(() => setDate({ from, to }), 450);
    return () => window.clearTimeout(timer);
  }, [from, to, validDraft, hasDateChange]);

  const canCreate = hasPermission('create_gkk_item');
  const canEdit = hasPermission('edit_gkk_item');
  const canDelete = hasPermission('delete_gkk_item');
  const canReport = hasPermission('edit_gkk_reports');
  const canManage = hasPermission('view_gkk_tracking');
  const canPlaceWitness = hasPermission('manage_witness_pallet_storage') || currentUser?.role === 'Admin';
  const { items: gkkItems, loading, failed, retry } = useGkkTrackingRecords(canManage ? currentUser?.id : undefined, date);

  React.useEffect(() => {
    if (!canManage) return;
    fetchGkkSuppliers();
    fetchGkkProducts();
    fetchGkkTypes();
    const unsubWitness = subscribeWitnessPalletStorage(next => setWitnessStorage(next));
    return () => unsubWitness();
  }, [canManage, fetchGkkSuppliers, fetchGkkProducts, fetchGkkTypes]);

  const placedGkkLocation = React.useMemo(() => {
    const map = new Map<string, string>();
    for (const pallet of witnessStorage.pallets) {
      for (const [slotCode, items] of Object.entries(pallet.slots || {})) {
        for (const entry of items) {
          if (entry.sourceKey?.startsWith('gkk:')) {
            map.set(entry.sourceKey.slice(4), `${pallet.name} · ${slotCode}`);
          }
        }
      }
    }
    return map;
  }, [witnessStorage.pallets]);

  const handleOpenDialog = (item: GkkItem | null = null) => {
    setEditingItem(item);
    setDialogOpen(true);
  }

  const handleOpenPrintDialog = (item: GkkItem) => {
    setItemToPrint(item);
    setPrintDialogOpen(true);
  };

  const handleOpenReportDialog = (item: GkkItem) => {
    setReportItem(item);
    setReportOpen(true);
  };

  const handleSave = async (data: any) => {
    try {
      if (editingItem) {
        await updateGkkItem(editingItem.id, data);
        toast({ title: "Başarılı", description: "GKK kaydı güncellendi." });
      } else {
        await addGkkItem(data);
        toast({ title: "Başarılı", description: "GKK kaydı oluşturuldu." });
      }
      setDialogOpen(false);
      setEditingItem(null);
    } catch (error) {
      toast({ title: "Hata", description: "Kayıt sırasında bir hata oluştu.", variant: "destructive" });
    }
  };

  const handleDeleteClick = (id: string) => {
    setItemToDelete(id);
    setAlertOpen(true);
  };
  
  const confirmDelete = async () => {
      if (itemToDelete) {
          await deleteGkkItem(itemToDelete);
          toast({ title: "Başarılı", description: "Kayıt silindi."});
          setAlertOpen(false);
          setItemToDelete(null);
      }
  };

  // Filtreleme Mantığı
  const filteredGkkItems = React.useMemo(() => {
    if (searchTerm.trim()) {
      const term = searchTerm.toLowerCase().trim();
      return gkkItems.filter(item =>
        (item.product && item.product.toLowerCase().includes(term)) ||
        (item.rawMaterialLot && item.rawMaterialLot.toLowerCase().includes(term)) ||
        (item.supplier && item.supplier.toLowerCase().includes(term)) ||
        (item.invoiceNumber && item.invoiceNumber.toLowerCase().includes(term)) ||
        (item.description && item.description.toLowerCase().includes(term))
      );
    }

    return gkkItems;
  }, [gkkItems, searchTerm]);

  const renderItemActions = (item: GkkItem) => {
    if (!canManage) return null;
    const witnessLoc = placedGkkLocation.get(item.id);
    return (
    <div className="inline-flex shrink-0 items-center gap-1">
      {canPlaceWitness && (
        <Button
          type="button"
          variant="ghost"
          size="icon"
          className={cn("h-11 w-11 shrink-0", witnessLoc && "text-emerald-600")}
          title={witnessLoc ? `Şahit Depoda: ${witnessLoc}` : "Şahit Numune Deposuna Yerleştir"}
          aria-label={`${item.rawMaterialLot} şahit numune deposuna yerleştir`}
          disabled={Boolean(witnessLoc)}
          onClick={() => setWitnessPlaceItem(item)}
        >
          <Archive className="h-4 w-4" />
        </Button>
      )}
      {canReport && <Button type="button" variant="ghost" size="icon" className="h-11 w-11 shrink-0"
        title={item.report ? "Raporu PDF indir" : "Henüz kaydedilmiş rapor yok"}
        aria-label={`${item.rawMaterialLot} raporunu PDF indir`}
        disabled={!item.report || !!downloadItem}
        onClick={() => setDownloadItem(item)}>
        {downloadItem?.id === item.id ? <Loader2 className="h-4 w-4 animate-spin" /> : <FileDown className="h-4 w-4" />}
      </Button>}
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="ghost" size="icon" className="h-11 w-11 shrink-0" aria-label={`${item.rawMaterialLot} kayıt işlemleri`}><MoreHorizontal className="h-4 w-4" /></Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end">
        <DropdownMenuLabel>İşlemler</DropdownMenuLabel>
        <DropdownMenuItem className="min-h-11" disabled={!canEdit} onSelect={() => handleOpenDialog(item)}><Edit className="mr-2 h-4 w-4" />Düzenle</DropdownMenuItem>
        {canPlaceWitness && (
          <DropdownMenuItem
            className="min-h-11"
            disabled={Boolean(witnessLoc)}
            onSelect={() => setWitnessPlaceItem(item)}
          >
            <Archive className="mr-2 h-4 w-4" />
            {witnessLoc ? `Depoda (${witnessLoc})` : 'Şahit Deposuna Yerleştir'}
          </DropdownMenuItem>
        )}
        <DropdownMenuItem className="min-h-11" disabled={!canReport} onSelect={() => handleOpenReportDialog(item)}><FileSpreadsheet className="mr-2 h-4 w-4" />Rapor Düzenle</DropdownMenuItem>
        <DropdownMenuItem className="min-h-11" onSelect={() => handleOpenPrintDialog(item)}><Printer className="mr-2 h-4 w-4" />Etiket Yazdır</DropdownMenuItem>
        <DropdownMenuItem disabled={!canDelete} className="min-h-11 text-destructive focus:text-destructive-foreground" onSelect={() => handleDeleteClick(item.id)}><Trash2 className="mr-2 h-4 w-4" />Sil</DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
    </div>
    );
  };

  if (canManage && (!dataLoaded.gkkSuppliers || !dataLoaded.gkkProducts || !dataLoaded.gkkTypes)) {
    return (
      <div className="flex h-[calc(100vh-200px)] w-full items-center justify-center">
        <Loader2 className="h-8 w-8 animate-spin" />
      </div>
    );
  }

  return (
    <>
      <Card className="min-w-0">
        <CardHeader className="p-3 sm:p-6">
          <div className="flex flex-wrap justify-between items-center gap-3">
            <div className="min-w-0">
              <CardTitle className="text-lg sm:text-2xl">Girdi Kalite Kontrol Takip</CardTitle>
              <CardDescription>
                Gelen ürünlerin kalite kontrol kayıtları.
              </CardDescription>
            </div>
             {canCreate && (
              <Button className="h-11 w-full sm:w-auto" onClick={() => handleOpenDialog()}>
                <PlusCircle className="mr-2 h-4 w-4" /> GKK Oluştur
              </Button>
            )}
          </div>
        </CardHeader>
        <CardContent className="min-w-0 p-3 pt-0 sm:p-6 sm:pt-0">
          {/* Filtre Barı */}
          <div className="mb-4 flex flex-wrap items-end gap-3">
              <div className="w-full min-w-0 space-y-1 lg:w-auto lg:max-w-sm lg:flex-1">
                <Label htmlFor="gkk-search" className="text-xs">Kayıt ara</Label>
                <Input
                  id="gkk-search"
                  placeholder="Ürün, Lot veya Firma Ara..."
                  aria-label="GKK kayıtlarında ara"
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  className="w-full"
                />
              </div>
              <div role="group" aria-label="Kabul tarihi filtresi" className="flex w-full min-w-0 flex-wrap items-end gap-2 lg:w-auto">
                <div className="grid min-w-0 flex-1 grid-cols-2 gap-2 sm:flex-none">
                  <div className="min-w-0 space-y-1">
                    <Label htmlFor="gkk-from" className="text-xs">Başlangıç</Label>
                    <Input id="gkk-from" type="date" required value={draftFrom} onChange={event => setDraftFrom(event.target.value)} className="min-w-0 px-2 sm:px-3" />
                  </div>
                  <div className="min-w-0 space-y-1">
                    <Label htmlFor="gkk-to" className="text-xs">Bitiş</Label>
                    <Input id="gkk-to" type="date" required value={draftTo} onChange={event => setDraftTo(event.target.value)} className="min-w-0 px-2 sm:px-3" />
                  </div>
                </div>
                <div className="flex w-full items-center justify-end gap-2 sm:w-auto">
                  <Button type="button" variant="outline" onClick={() => {
                    const recent = recentGkkTrackingRange();
                    setDraftFrom(format(recent.from, "yyyy-MM-dd"));
                    setDraftTo(format(recent.to, "yyyy-MM-dd"));
                    setDate(recent);
                  }}>Son 7 gün</Button>
                </div>
                {draftFrom && draftTo && !validDraft && <p role="alert" className="w-full text-xs text-destructive">Bitiş tarihi başlangıç tarihinden önce olamaz.</p>}
              </div>
            <div role="status" className="w-full text-right text-xs font-medium text-muted-foreground">
              {hasDateChange && <span>Gösterilen aralık: {format(date.from, "dd.MM.yyyy")} – {format(date.to, "dd.MM.yyyy")} · </span>}
              {loading ? "Kayıtlar yükleniyor…" : !failed && `${filteredGkkItems.length} kayıt`}
            </div>
          </div>

          {failed && <div role="alert" className="flex items-center justify-center gap-2 py-6 text-sm">
            <span>Kayıtlar yüklenemedi.</span>
            <Button type="button" variant="outline" size="sm" onClick={retry}>Tekrar dene</Button>
          </div>}
          <div className="space-y-3 md:hidden" aria-label="GKK kayıtları mobil görünüm">
            {filteredGkkItems.map(item => <GkkMobileRecord key={item.id} item={item} actions={renderItemActions(item)} />)}
            {!loading && !failed && !filteredGkkItems.length && <p className="py-8 text-center text-sm text-muted-foreground">Seçili tarihlerde eşleşen GKK kaydı yok.</p>}
          </div>
          <div className="hidden md:block">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Kabul Tarihi</TableHead>
                <TableHead>Ürün</TableHead>
                <TableHead>Lot No</TableHead>
                <TableHead>Miktar</TableHead>
                <TableHead>Fatura No</TableHead>
                <TableHead>Onay Durumu</TableHead>
                <TableHead>Açıklama</TableHead>
                <TableHead>Oluşturan</TableHead>
                {canManage && <TableHead className="text-right">Eylemler</TableHead>}
              </TableRow>
            </TableHeader>
            <TableBody>
              {filteredGkkItems.map((item) => (
                <TableRow key={item.id}>
                  <TableCell className="whitespace-nowrap">{format(new Date(item.acceptanceDate), "d MMMM yyyy", { locale: tr })}</TableCell>
                  <TableCell className="font-medium">{item.product}</TableCell>
                  <TableCell className="font-mono text-xs">{item.rawMaterialLot}</TableCell>
                  <TableCell className="whitespace-nowrap">
                    {item.quantityKg && `${item.quantityKg} kg`}
                    {item.quantityKg && item.quantityUnits && " / "}
                    {item.quantityUnits && `${item.quantityUnits} adet`}
                  </TableCell>
                  <TableCell>{item.invoiceNumber}</TableCell>
                  <TableCell>
                    <Badge className={cn({
                        "bg-green-600 text-white hover:bg-green-700": item.status === "Onaylandı",
                        "bg-yellow-500 text-black hover:bg-yellow-600": item.status === "Şartlı Kabul",
                        "bg-red-600 text-white hover:bg-red-700": item.status === "Reddedildi",
                    })}>
                        {item.status}
                    </Badge>
                  </TableCell>
                  <TableCell className="max-w-[300px] whitespace-pre-wrap break-words text-xs">{item.description || '—'}</TableCell>
                  <TableCell>{item.createdBy}</TableCell>
                   {canManage && (
                    <TableCell className="text-right">
                       {renderItemActions(item)}
                    </TableCell>
                   )}
                </TableRow>
              ))}
              {!loading && !failed && filteredGkkItems.length === 0 && (
                <TableRow>
                    <TableCell colSpan={canManage ? 9 : 8} className="h-24 text-center">Seçili tarihlerde eşleşen GKK kaydı yok.</TableCell>
                </TableRow>
              )}
            </TableBody>
          </Table>
          </div>
        </CardContent>
      </Card>
      <GkkDialog
        isOpen={isDialogOpen}
        setOpen={setDialogOpen}
        onSave={handleSave}
        item={editingItem}
        placedAtLabel={editingItem ? placedGkkLocation.get(editingItem.id) : undefined}
        onOpenWitnessPlace={canPlaceWitness ? (target => setWitnessPlaceItem(target)) : undefined}
      />
      <GkkPlaceWitnessDialog
        open={!!witnessPlaceItem}
        onOpenChange={open => !open && setWitnessPlaceItem(null)}
        item={witnessPlaceItem}
        storage={witnessStorage}
        userName={currentUser?.name || currentUser?.email || 'Kullanıcı'}
        onPlaced={async qty => {
          if (witnessPlaceItem && !(witnessPlaceItem.witnessSampleQuantity && witnessPlaceItem.witnessSampleQuantity > 0)) {
            await updateGkkItem(witnessPlaceItem.id, { witnessSampleQuantity: qty });
          }
        }}
      />
       <AlertDialog open={isAlertOpen} onOpenChange={setAlertOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Emin misiniz?</AlertDialogTitle>
            <AlertDialogDescription>
              Bu GKK kaydı kalıcı olarak silinecektir. Bu işlem geri alınamaz.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>İptal</AlertDialogCancel>
            <AlertDialogAction onClick={confirmDelete}>Sil</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
      <PrintPreviewDialog
        isOpen={isPrintDialogOpen}
        setOpen={setPrintDialogOpen}
        item={itemToPrint}
      />
      {isReportOpen && reportItem && <GkkReportFormDialog
        isOpen={isReportOpen}
        setOpen={setReportOpen}
        item={reportItem}
      />}
      {canManage && canReport && downloadItem && <GkkReportFormDialog key={downloadItem.id} item={downloadItem} isOpen downloadOnly setOpen={open => { if (!open) setDownloadItem(null); }} />}
    </>
  );
}
