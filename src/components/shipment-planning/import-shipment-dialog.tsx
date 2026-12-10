"use client"

import * as React from 'react';
import * as XLSX from 'xlsx';
import { AlertCircle, CheckCircle2, Download, FileSpreadsheet, Loader2, Upload } from 'lucide-react';
import type { Shipment, ShipmentLot, ShipmentPallet, ShipmentPalletAllocation, WorkOrder } from '@/lib/data';
import { useToast } from '@/hooks/use-toast';
import { CountInput, parseCountInput } from './count-input';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';

type ParsedImportRow = {
  palletKey: string;
  palletNumber: number;
  productName: string;
  marking: string;
  sku: string;
  lotNumber: string;
  boxCount: number;
  quantity: number;
};

type ParsedImportResult = {
  sheetName: string;
  rows: ParsedImportRow[];
  detectedProduct: string;
  detectedMarking: string;
  detectedSku: string;
  totalBoxes: number;
  totalQuantity: number;
  uniquePallets: number;
  uniqueLots: number;
};

const normalizeHeader = (value: unknown) =>
  String(value ?? '')
    .trim()
    .toLocaleLowerCase('tr-TR')
    .replace(/[\s._\-/]+/g, '');

const parseNumeric = (value: unknown): number => {
  if (typeof value === 'number') return Number.isFinite(value) ? value : 0;
  const raw = String(value ?? '').trim();
  if (!raw) return 0;
  // "84.000" (TR binlik) vs "0,5" veya "0.5"
  const cleaned = /^\d{1,3}(\.\d{3})+$/.test(raw)
    ? raw.replace(/\./g, '')
    : raw.replace(/\s/g, '').replace(',', '.');
  const parsed = Number(cleaned);
  return Number.isFinite(parsed) ? parsed : 0;
};

function resolveSheetMatrix(sheet: XLSX.WorkSheet): unknown[][] {
  const ref = sheet['!ref'];
  if (!ref) return [];
  const range = XLSX.utils.decode_range(ref);
  const rows: unknown[][] = [];
  for (let r = range.s.r; r <= range.e.r; r += 1) {
    const row: unknown[] = [];
    for (let c = range.s.c; c <= range.e.c; c += 1) {
      const cell = sheet[XLSX.utils.encode_cell({ r, c })];
      row.push(cell ? cell.v : '');
    }
    rows.push(row);
  }
  // Birleştirilmiş hücrelerin değerini tüm birleşik hücrelere yay (özellikle PALLET sütunu için)
  const merges = sheet['!merges'] || [];
  for (const merge of merges) {
    const topLeftVal = rows[merge.s.r - range.s.r]?.[merge.s.c - range.s.c];
    for (let r = merge.s.r; r <= merge.e.r; r += 1) {
      for (let c = merge.s.c; c <= merge.e.c; c += 1) {
        const rr = r - range.s.r;
        const cc = c - range.s.c;
        if (rows[rr] && (rows[rr][cc] === '' || rows[rr][cc] === undefined || rows[rr][cc] === null)) {
          rows[rr][cc] = topLeftVal;
        }
      }
    }
  }
  return rows;
}

function parseShipmentWorkbook(workbook: XLSX.WorkBook): ParsedImportResult {
  const sheetName = workbook.SheetNames.find(name => name.trim().toUpperCase() === 'SHIPMENT') || workbook.SheetNames[0];
  if (!sheetName) throw new Error('Excel dosyasında okunacak sayfa bulunamadı.');
  const sheet = workbook.Sheets[sheetName];
  const matrix = resolveSheetMatrix(sheet);
  if (matrix.length < 2) throw new Error('Excel sayfasında yeterli veri satırı bulunamadı.');

  // Başlık satırını bul (ilk 10 satır içinde LOT ve PCS/BOX geçen satır)
  let headerRowIndex = -1;
  let colMap = { pallet: -1, product: -1, marking: -1, sku: -1, lot: -1, box: -1, pcs: -1 };

  for (let r = 0; r < Math.min(10, matrix.length); r += 1) {
    const row = matrix[r];
    const candidate = { pallet: -1, product: -1, marking: -1, sku: -1, lot: -1, box: -1, pcs: -1 };
    row.forEach((cell, c) => {
      const h = normalizeHeader(cell);
      if (!h) return;
      if (candidate.pallet === -1 && (h === 'pallet' || h === 'palet' || h === 'palletno' || h === 'paletno')) candidate.pallet = c;
      else if (candidate.product === -1 && (h === 'product' || h === 'productname' || h === 'ürün' || h === 'urun' || h === 'ürünadı' || h === 'urunadi')) candidate.product = c;
      else if (candidate.marking === -1 && (h.includes('headstamp') || h.includes('fmj') || h === 'markalama' || h === 'marking')) candidate.marking = c;
      else if (candidate.sku === -1 && (h === 'sku' || h === 'skukodu')) candidate.sku = c;
      else if (candidate.lot === -1 && (h === 'lot' || h === 'lotno' || h === 'lotnumber' || h === 'lotnumarası')) candidate.lot = c;
      else if (candidate.box === -1 && (h === 'box' || h === 'koli' || h === 'boxes' || h === 'kolisayısı')) candidate.box = c;
      else if (candidate.pcs === -1 && (h === 'pcs' || h === 'adet' || h === 'qty' || h === 'qtypcs' || h === 'quantity' || h === 'miktar')) candidate.pcs = c;
    });
    if (candidate.lot !== -1 && (candidate.pcs !== -1 || candidate.box !== -1)) {
      headerRowIndex = r;
      colMap = candidate;
      break;
    }
  }

  if (headerRowIndex === -1) {
    throw new Error('Başlık satırı tanınamadı. En azından PALLET, LOT, BOX ve PCS sütunları bulunmalıdır.');
  }

  const parsedRows: ParsedImportRow[] = [];
  let lastPalletNum = 1;
  let detectedProduct = '';
  let detectedMarking = '';
  let detectedSku = '';

  for (let r = headerRowIndex + 1; r < matrix.length; r += 1) {
    const row = matrix[r];
    const rawLot = String(row[colMap.lot] ?? '').trim();
    const rawPallet = colMap.pallet !== -1 ? String(row[colMap.pallet] ?? '').trim() : '';
    const rawProduct = colMap.product !== -1 ? String(row[colMap.product] ?? '').trim() : '';
    const rawMarking = colMap.marking !== -1 ? String(row[colMap.marking] ?? '').trim() : '';
    const rawSku = colMap.sku !== -1 ? String(row[colMap.sku] ?? '').trim() : '';

    // Toplam satırlarını atla
    const rowLabelCheck = `${rawPallet} ${rawProduct} ${rawLot}`.toLocaleUpperCase('tr-TR');
    if (rowLabelCheck.includes('TOTAL') || rowLabelCheck.includes('TOPLAM')) continue;
    if (!rawLot) continue;

    const pcs = colMap.pcs !== -1 ? Math.round(parseNumeric(row[colMap.pcs])) : 0;
    const rawBox = colMap.box !== -1 ? parseNumeric(row[colMap.box]) : 0;
    const boxCount = rawBox > 0 ? Number(rawBox.toFixed(4)) : 1;
    const quantity = pcs > 0 ? pcs : Math.round(boxCount * 1000);
    if (quantity <= 0) continue;

    const palletMatch = rawPallet.match(/\d+/);
    const palletNumber = palletMatch ? Math.max(1, Number(palletMatch[0])) : lastPalletNum;
    lastPalletNum = palletNumber;

    if (!detectedProduct && rawProduct) detectedProduct = rawProduct;
    if (!detectedMarking && rawMarking) detectedMarking = rawMarking;
    if (!detectedSku && rawSku) detectedSku = rawSku;

    parsedRows.push({
      palletKey: `PAL-${palletNumber}`,
      palletNumber,
      productName: rawProduct || detectedProduct,
      marking: rawMarking || detectedMarking,
      sku: rawSku || detectedSku,
      lotNumber: rawLot,
      boxCount,
      quantity,
    });
  }

  if (!parsedRows.length) {
    throw new Error('Excel dosyasında geçerli lot/adet satırı bulunamadı.');
  }

  return {
    sheetName,
    rows: parsedRows,
    detectedProduct,
    detectedMarking,
    detectedSku,
    totalBoxes: Number(parsedRows.reduce((sum, item) => sum + item.boxCount, 0).toFixed(4)),
    totalQuantity: parsedRows.reduce((sum, item) => sum + item.quantity, 0),
    uniquePallets: new Set(parsedRows.map(item => item.palletNumber)).size,
    uniqueLots: new Set(parsedRows.map(item => item.lotNumber.toLocaleLowerCase('tr-TR'))).size,
  };
}

async function downloadEmptyShipmentTemplate() {
  const { default: ExcelJS } = await import('exceljs');
  const workbook = new ExcelJS.Workbook();
  const sheet = workbook.addWorksheet('SHIPMENT', {
    pageSetup: {
      paperSize: 9,
      orientation: 'landscape',
      fitToPage: true,
      fitToWidth: 1,
      fitToHeight: 0,
      horizontalCentered: true,
    },
    views: [{ showGridLines: true }],
  });

  sheet.columns = [9.5, 25.5, 10, 24.5, 13, 10, 6, 10, 7.5, 8.5, 6.5, 6.5, 7.5, 8.5].map(width => ({ width }));

  const thin = { style: 'thin' as const, color: { argb: 'FF000000' } };
  const medium = { style: 'medium' as const, color: { argb: 'FF000000' } };
  const grayFill = { type: 'pattern' as const, pattern: 'solid' as const, fgColor: { argb: 'FFD9D9D9' } };

  const headerBlocks: Array<[number, number, string]> = [
    [1, 1, 'PALLET'],
    [2, 3, 'PRODUCT'],
    [4, 4, 'Case Headstamp / FMJ Type'],
    [5, 5, 'SKU'],
    [6, 7, 'LOT'],
    [8, 8, 'BOX'],
    [9, 10, 'PCS'],
    [11, 12, 'TOTAL BOX'],
    [13, 14, 'TOTAL PCS'],
  ];

  sheet.getRow(1).height = 30;
  headerBlocks.forEach(([left, right, title], idx) => {
    if (right > left) sheet.mergeCells(1, left, 1, right);
    const cell = sheet.getCell(1, left);
    cell.value = title;
    cell.font = { name: 'Arial', size: 11, bold: true };
    cell.alignment = { horizontal: 'center', vertical: 'middle', wrapText: true };
    cell.fill = grayFill;
    for (let c = left; c <= right; c += 1) {
      sheet.getCell(1, c).border = {
        top: medium,
        bottom: medium,
        left: c === left ? (idx === 0 ? medium : thin) : undefined,
        right: c === right ? (idx === headerBlocks.length - 1 ? medium : thin) : undefined,
      };
    }
  });

  const sampleGroups: Array<{ pallet: number; rows: Array<{ product: string; marking: string; sku: string; lot: string; box: number; pcs: number }> }> = [
    {
      pallet: 1,
      rows: [
        { product: '9x19 mm Luger 115 Grain FMJ Cartridge', marking: '9x19 VNM', sku: '919001VM', lot: '32160805', box: 99, pcs: 99000 },
        { product: '9x19 mm Luger 115 Grain FMJ Cartridge', marking: '9x19 VNM', sku: '919001VM', lot: '31160806', box: 69, pcs: 69000 },
      ],
    },
    {
      pallet: 2,
      rows: [
        { product: '9x19 mm Luger 115 Grain FMJ Cartridge', marking: '9x19 VNM', sku: '919001VM', lot: '12160802', box: 110, pcs: 110000 },
        { product: '9x19 mm Luger 115 Grain FMJ Cartridge', marking: '9x19 VNM', sku: '919001VM', lot: '11160803', box: 58, pcs: 58000 },
      ],
    },
  ];

  let currentRow = 2;
  sampleGroups.forEach(group => {
    const firstRow = currentRow;
    group.rows.forEach(item => {
      const r = currentRow++;
      sheet.getRow(r).height = 24;
      const blocks: Array<[number, number, string | number, string?]> = [
        [2, 3, item.product],
        [4, 4, item.marking],
        [5, 5, item.sku],
        [6, 7, item.lot],
        [8, 8, item.box, '#,##0.##'],
        [9, 10, item.pcs, '#,##0'],
      ];
      blocks.forEach(([left, right, val, numFmt]) => {
        if (right > left) sheet.mergeCells(r, left, r, right);
        const cell = sheet.getCell(r, left);
        cell.value = val;
        cell.font = { name: 'Arial', size: 10 };
        cell.alignment = { horizontal: 'center', vertical: 'middle' };
        if (numFmt) cell.numFmt = numFmt;
        for (let c = left; c <= right; c += 1) {
          sheet.getCell(r, c).border = { top: thin, bottom: thin, left: thin, right: thin };
        }
      });
    });
    const lastRow = currentRow - 1;
    // PALLET merged
    if (lastRow > firstRow) sheet.mergeCells(firstRow, 1, lastRow, 1);
    const palCell = sheet.getCell(firstRow, 1);
    palCell.value = group.pallet;
    palCell.font = { name: 'Arial', size: 11, bold: true };
    palCell.alignment = { horizontal: 'center', vertical: 'middle' };
    for (let r = firstRow; r <= lastRow; r += 1) {
      sheet.getCell(r, 1).border = { left: medium, right: thin, top: r === firstRow ? thin : undefined, bottom: r === lastRow ? medium : undefined };
    }
    // TOTAL BOX merged
    sheet.mergeCells(firstRow, 11, lastRow, 12);
    const totalBoxCell = sheet.getCell(firstRow, 11);
    totalBoxCell.value = { formula: `SUM(H${firstRow}:H${lastRow})`, result: group.rows.reduce((s, i) => s + i.box, 0) };
    totalBoxCell.font = { name: 'Arial', size: 10, bold: true };
    totalBoxCell.alignment = { horizontal: 'center', vertical: 'middle' };
    totalBoxCell.numFmt = '#,##0.##';
    // TOTAL PCS merged
    sheet.mergeCells(firstRow, 13, lastRow, 14);
    const totalPcsCell = sheet.getCell(firstRow, 13);
    totalPcsCell.value = { formula: `SUM(I${firstRow}:I${lastRow})`, result: group.rows.reduce((s, i) => s + i.pcs, 0) };
    totalPcsCell.font = { name: 'Arial', size: 10, bold: true };
    totalPcsCell.alignment = { horizontal: 'center', vertical: 'middle' };
    totalPcsCell.numFmt = '#,##0';

    for (let r = firstRow; r <= lastRow; r += 1) {
      for (let c = 11; c <= 14; c += 1) {
        sheet.getCell(r, c).border = {
          top: r === firstRow ? thin : undefined,
          bottom: r === lastRow ? medium : undefined,
          left: c === 11 || c === 13 ? thin : undefined,
          right: c === 14 ? medium : c === 12 ? thin : undefined,
        };
      }
      for (let c = 2; c <= 10; c += 1) {
        if (r === lastRow) {
          sheet.getCell(r, c).border = { ...sheet.getCell(r, c).border, bottom: medium };
        }
      }
    }
  });

  const buffer = await workbook.xlsx.writeBuffer();
  const blob = new Blob([buffer], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = 'Sevkiyat_Yukleme_Sablonu.xlsx';
  anchor.click();
  URL.revokeObjectURL(url);
}

export function ImportShipmentDialog({
  open,
  onOpenChange,
  workOrders,
  onSave,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  workOrders: WorkOrder[];
  onSave: (data: Partial<Shipment>) => Promise<void>;
}) {
  const { toast } = useToast();
  const fileInputRef = React.useRef<HTMLInputElement>(null);
  const [fileName, setFileName] = React.useState('');
  const [parsed, setParsed] = React.useState<ParsedImportResult | null>(null);
  const [parseError, setParseError] = React.useState('');
  const [workOrderId, setWorkOrderId] = React.useState('');
  const [workOrderNumber, setWorkOrderNumber] = React.useState('');
  const [customerName, setCustomerName] = React.useState('');
  const [productName, setProductName] = React.useState('');
  const [marking, setMarking] = React.useState('');
  const [sku, setSku] = React.useState('');
  const [plannedQuantity, setPlannedQuantity] = React.useState('');
  const [saving, setSaving] = React.useState(false);

  React.useEffect(() => {
    if (!open) return;
    setFileName('');
    setParsed(null);
    setParseError('');
    setWorkOrderId('');
    setWorkOrderNumber('');
    setCustomerName('');
    setProductName('');
    setMarking('');
    setSku('');
    setPlannedQuantity('');
    if (fileInputRef.current) fileInputRef.current.value = '';
  }, [open]);

  const handleFileChange = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;
    setFileName(file.name);
    setParseError('');
    try {
      const buffer = await file.arrayBuffer();
      const workbook = XLSX.read(buffer, { type: 'array' });
      const result = parseShipmentWorkbook(workbook);
      setParsed(result);
      if (result.detectedProduct && !productName) setProductName(result.detectedProduct);
      if (result.detectedMarking && !marking) setMarking(result.detectedMarking);
      if (result.detectedSku && !sku) setSku(result.detectedSku);
      if (!plannedQuantity) setPlannedQuantity(String(result.totalQuantity));
    } catch (error) {
      setParsed(null);
      setParseError(error instanceof Error ? error.message : 'Excel dosyası okunamadı.');
    }
  };

  const selectWorkOrder = (id: string) => {
    const order = workOrders.find(item => item.id === id);
    setWorkOrderId(id);
    if (order) {
      setWorkOrderNumber(order.id_custom);
      if (order.firmaAdi) setCustomerName(order.firmaAdi);
      if (order.markalama && !marking) setMarking(order.markalama);
      if ((order.urun || order.description) && !productName) setProductName(order.urun || order.description || '');
      if (order.target && order.target > 0) setPlannedQuantity(String(order.target));
    }
  };

  const submit = async () => {
    if (!parsed || !workOrderNumber.trim() || !customerName.trim() || !productName.trim()) return;
    setSaving(true);
    try {
      const now = new Date().toISOString();
      const resolvedProduct = productName.trim();
      const lotMap = new Map<string, ShipmentLot>();
      const palletMap = new Map<number, { palletNumber: number; allocations: ShipmentPalletAllocation[] }>();

      parsed.rows.forEach((row, index) => {
        const lotKey = row.lotNumber.toLocaleLowerCase('tr-TR');
        let lot = lotMap.get(lotKey);
        if (!lot) {
          lot = {
            id: `LOT-IMP-${Date.now()}-${index + 1}`,
            lotNumber: row.lotNumber,
            productName: row.productName || resolvedProduct,
            quantity: 0,
            witnessSampleCount: 0,
            createdAt: now,
            createdBy: '',
          };
          lotMap.set(lotKey, lot);
        }
        lot.quantity += row.quantity;

        let palletEntry = palletMap.get(row.palletNumber);
        if (!palletEntry) {
          palletEntry = { palletNumber: row.palletNumber, allocations: [] };
          palletMap.set(row.palletNumber, palletEntry);
        }
        const qtyPerBox = row.boxCount > 0 ? Math.max(1, Math.round(row.quantity / row.boxCount)) : row.quantity;
        palletEntry.allocations.push({
          id: `BOX-IMP-${Date.now()}-${index + 1}`,
          lotId: lot.id,
          lotNumber: lot.lotNumber,
          productName: row.productName || resolvedProduct,
          boxCount: row.boxCount,
          quantityPerBox: row.boxCount < 1 ? row.quantity : qtyPerBox,
          totalQuantity: row.quantity,
          createdAt: now,
          createdBy: '',
        });
      });

      const sortedPallets: ShipmentPallet[] = [...palletMap.values()]
        .sort((a, b) => a.palletNumber - b.palletNumber)
        .map(entry => ({
          id: `PAL-IMP-${Date.now()}-${entry.palletNumber}`,
          code: `PLT-${workOrderNumber.trim()}-${String(entry.palletNumber).padStart(2, '0')}`,
          name: `Palet ${entry.palletNumber}`,
          qrToken: '',
          witnessSampleCount: 0,
          allocations: entry.allocations,
          createdAt: now,
          workflowStatus: 'Hazırlanıyor',
        }));

      const targetQty = parseCountInput(plannedQuantity) || parsed.totalQuantity;

      await onSave({
        workOrderId: workOrderId || undefined,
        workOrderNumber: workOrderNumber.trim(),
        workOrderMarking: marking.trim(),
        sku: sku.trim(),
        customerName: customerName.trim(),
        product: resolvedProduct,
        productName: resolvedProduct,
        palletCount: sortedPallets.length,
        plannedQuantity: targetQty,
        lots: [...lotMap.values()],
        pallets: sortedPallets,
        referenceSample: 'Alınmadı',
        qualityCertificates: 'Hazırlanıyor',
      });
    } catch (error) {
      toast({ title: 'Sevkiyat yüklenemedi', description: error instanceof Error ? error.message : 'Kayıt oluşturulamadı.', variant: 'destructive' });
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={value => { if (!saving) onOpenChange(value); }}>
      <DialogContent className="flex max-h-[92dvh] w-[calc(100vw-1rem)] max-w-3xl flex-col gap-4 p-4 sm:p-6">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2 text-lg">
            <FileSpreadsheet className="h-5 w-5 text-primary" />
            Excel’den Sevkiyat Yükle
          </DialogTitle>
          <DialogDescription>
            <strong>SHIPMENT</strong> formatındaki Excel dosyanızı yükleyerek tüm palet, lot, koli ve adetleri tek seferde sevkiyat planına dönüştürün.
          </DialogDescription>
        </DialogHeader>

        <div className="min-h-0 flex-1 space-y-4 overflow-y-auto pr-1">
          <div className="flex flex-col gap-2.5 rounded-xl border border-dashed bg-muted/20 p-3.5 sm:flex-row sm:items-center sm:justify-between">
            <div className="space-y-1">
              <div className="text-sm font-semibold">1. Excel Dosyası Seçin (.xlsx / .xls)</div>
              <p className="text-xs text-muted-foreground">
                Gerekli sütunlar: <span className="font-mono">PALLET, LOT, BOX, PCS</span> (isteğe bağlı: <span className="font-mono">PRODUCT, SKU, Case Headstamp</span>)
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              <Button type="button" size="sm" variant="outline" onClick={downloadEmptyShipmentTemplate}>
                <Download className="mr-1.5 h-3.5 w-3.5" />Boş Şablon İndir
              </Button>
              <Button type="button" size="sm" onClick={() => fileInputRef.current?.click()}>
                <Upload className="mr-1.5 h-3.5 w-3.5" />{fileName ? 'Dosyayı Değiştir' : 'Excel Seç'}
              </Button>
              <input
                ref={fileInputRef}
                type="file"
                accept=".xlsx,.xls,.xlsm"
                className="hidden"
                onChange={handleFileChange}
              />
            </div>
          </div>

          {parseError && (
            <div className="flex items-start gap-2 rounded-lg border border-destructive/40 bg-destructive/10 p-3 text-xs text-destructive">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
              <span>{parseError}</span>
            </div>
          )}

          {parsed && (
            <>
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-emerald-200 bg-emerald-50/70 px-3 py-2 text-xs text-emerald-900 dark:border-emerald-900/50 dark:bg-emerald-950/30 dark:text-emerald-200">
                <span className="flex items-center gap-1.5 font-semibold">
                  <CheckCircle2 className="h-4 w-4 text-emerald-600" />
                  {fileName} ({parsed.sheetName}) okundu
                </span>
                <div className="flex flex-wrap gap-1.5">
                  <Badge variant="secondary" className="tabular-nums">{parsed.uniquePallets} palet</Badge>
                  <Badge variant="secondary" className="tabular-nums">{parsed.uniqueLots} lot</Badge>
                  <Badge variant="secondary" className="tabular-nums">{parsed.totalBoxes.toLocaleString('tr-TR', { maximumFractionDigits: 2 })} koli</Badge>
                  <Badge variant="secondary" className="tabular-nums">{parsed.totalQuantity.toLocaleString('tr-TR')} adet</Badge>
                </div>
              </div>

              <div className="space-y-3 rounded-xl border p-3.5">
                <div className="text-sm font-semibold">2. Sevkiyat Bilgileri</div>
                <div className="space-y-1">
                  <Label className="text-xs">Mevcut İş Emrinden Getir (İsteğe Bağlı)</Label>
                  <Select value={workOrderId} onValueChange={selectWorkOrder}>
                    <SelectTrigger className="h-9 text-xs"><SelectValue placeholder="İş emri seçerek bilgileri otomatik doldurabilirsiniz" /></SelectTrigger>
                    <SelectContent>
                      {workOrders.map(order => (
                        <SelectItem key={order.id} value={order.id}>İE {order.id_custom} · {order.firmaAdi || ''} · {order.urun || order.description}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                  <div className="space-y-1"><Label className="text-xs">İş Emri No *</Label><Input className="h-9 font-mono text-xs" value={workOrderNumber} onChange={e => setWorkOrderNumber(e.target.value)} placeholder="Örn. 260201" /></div>
                  <div className="space-y-1"><Label className="text-xs">Müşteri / Firma *</Label><Input className="h-9 text-xs" value={customerName} onChange={e => setCustomerName(e.target.value)} placeholder="Örn. Vector-S LLC" /></div>
                  <div className="space-y-1"><Label className="text-xs">Ürün Adı *</Label><Input className="h-9 text-xs" value={productName} onChange={e => setProductName(e.target.value)} /></div>
                  <div className="space-y-1"><Label className="text-xs">Markalama</Label><Input className="h-9 text-xs" value={marking} onChange={e => setMarking(e.target.value)} /></div>
                  <div className="space-y-1"><Label className="text-xs">SKU Kodu</Label><Input className="h-9 font-mono text-xs uppercase" value={sku} onChange={e => setSku(e.target.value)} /></div>
                  <div className="space-y-1"><Label className="text-xs">Hedef Sevkiyat Adedi</Label><CountInput className="h-9 text-xs" value={plannedQuantity} onValueChange={setPlannedQuantity} /></div>
                </div>
              </div>

              <div className="overflow-x-auto rounded-xl border">
                <table className="w-full text-left text-xs">
                  <thead className="border-b bg-muted/40 text-[11px] text-muted-foreground">
                    <tr>
                      <th className="px-3 py-2 font-semibold">Palet</th>
                      <th className="px-3 py-2 font-semibold">Lot</th>
                      <th className="px-3 py-2 font-semibold">Ürün</th>
                      <th className="px-3 py-2 text-right font-semibold">Koli</th>
                      <th className="px-3 py-2 text-right font-semibold">Adet</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y">
                    {parsed.rows.slice(0, 15).map((row, idx) => (
                      <tr key={idx}>
                        <td className="px-3 py-1.5 font-semibold">Palet {row.palletNumber}</td>
                        <td className="px-3 py-1.5 font-mono">{row.lotNumber}</td>
                        <td className="px-3 py-1.5 text-muted-foreground">{row.productName || productName || '—'}</td>
                        <td className="px-3 py-1.5 text-right tabular-nums">{row.boxCount.toLocaleString('tr-TR', { maximumFractionDigits: 2 })}</td>
                        <td className="px-3 py-1.5 text-right tabular-nums font-medium">{row.quantity.toLocaleString('tr-TR')}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                {parsed.rows.length > 15 && (
                  <div className="border-t bg-muted/20 px-3 py-1.5 text-center text-[11px] text-muted-foreground">
                    +{parsed.rows.length - 15} satır daha yüklenecek (toplam {parsed.rows.length} satır)
                  </div>
                )}
              </div>
            </>
          )}
        </div>

        <DialogFooter className="gap-2">
          <Button variant="outline" disabled={saving} onClick={() => onOpenChange(false)}>İptal</Button>
          <Button disabled={saving || !parsed || !workOrderNumber.trim() || !customerName.trim() || !productName.trim()} onClick={submit}>
            {saving && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
            Sevkiyatı Yükle ve Oluştur
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
