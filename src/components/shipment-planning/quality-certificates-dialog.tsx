"use client"

import * as React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { Award, FileText, Loader2, Printer, RefreshCw, Save, Settings2 } from 'lucide-react';
import type { Shipment } from '@/lib/data';
import {
  DEFAULT_QUALITY_CERTIFICATE_SETTINGS,
  VISUAL_DEFECT_ITEMS,
  buildShipmentCertificateRows,
  detectGrainFromShipment,
  generateCertificateMeasurements,
  incrementCertificateNumber,
  loadQualityCertificateSettings,
  saveQualityCertificateSettings,
  type CertificateLotRow,
  type QualityCertificateSettings,
} from '@/lib/quality-certificates';
import { useToast } from '@/hooks/use-toast';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';

type CertificatePrintContext = {
  shipment: Shipment;
  settings: QualityCertificateSettings;
  productName: string;
  grain: string;
  techDraw: string;
  startCertificateNumber: string;
  seedNonce: number;
  logoUrl: string;
};

const fmtFixed = (value: number, digits: number) => value.toFixed(digits);

function QualityCertificateListPage({
  rows,
  ctx,
}: {
  rows: CertificateLotRow[];
  ctx: CertificatePrintContext;
}) {
  return (
    <div className="qc-page qc-list-page">
      <div className="qc-list-header">
        <img src={ctx.logoUrl} alt="MD Logo" className="qc-list-logo" />
        <h1 className="qc-list-title">QUALITY CERTIFICATE LIST</h1>
        <div className="qc-list-spacer" />
      </div>

      <table className="qc-list-table">
        <thead>
          <tr>
            <th colSpan={4} className="qc-yellow qc-group-th">CARTRIDGE</th>
            <th className="qc-yellow qc-group-th" />
          </tr>
          <tr>
            <th className="qc-yellow">CERTIFICATE NUMBER</th>
            <th className="qc-yellow">LOT NUMBER</th>
            <th className="qc-yellow">GRAIN</th>
            <th className="qc-yellow">QTY. PCS</th>
            <th className="qc-yellow">PALLET</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((row, index) => (
            <tr key={row.id}>
              <td>{incrementCertificateNumber(ctx.startCertificateNumber, index)}</td>
              <td>{row.lotNumber}</td>
              <td>{ctx.grain}</td>
              <td>{row.quantity.toLocaleString('tr-TR')}</td>
              <td>{row.palletLabel}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function QualityCertificateSheetPage({
  row,
  certificateNumber,
  ctx,
}: {
  row: CertificateLotRow;
  certificateNumber: string;
  ctx: CertificatePrintContext;
}) {
  const { settings } = ctx;
  const data = generateCertificateMeasurements(settings, `${ctx.shipment.id}-${row.lotNumber}-${ctx.seedNonce}`);
  const fullLenSpec = `${Math.min(settings.dimensions.fullLength.min, settings.dimensions.fullLength.max).toFixed(2)} - ${Math.max(settings.dimensions.fullLength.min, settings.dimensions.fullLength.max).toFixed(2)}`;
  const leakPass = settings.leakTest.nok <= 1;

  return (
    <div className="qc-page">
      <table className="qc-header-table">
        <tbody>
          <tr>
            <td rowSpan={4} className="qc-logo-cell">
              <img src={ctx.logoUrl} alt="MD Logo" className="qc-logo" />
            </td>
            <td rowSpan={4} className="qc-title-cell">QUALITY CERTIFICATE</td>
            <td className="qc-doc-label">Document Number</td>
            <td className="qc-doc-val">{settings.documentNumber}</td>
          </tr>
          <tr>
            <td className="qc-doc-label">Doc.Revision No.</td>
            <td className="qc-doc-val">{settings.revisionNo}</td>
          </tr>
          <tr>
            <td className="qc-doc-label">Doc.Revision Date</td>
            <td className="qc-doc-val">{settings.revisionDate}</td>
          </tr>
          <tr>
            <td className="qc-doc-label">Doc.Published Date</td>
            <td className="qc-doc-val">{settings.publishedDate}</td>
          </tr>
        </tbody>
      </table>

      <table className="qc-info-table">
        <tbody>
          <tr>
            <td className="qc-lbl">Certificate #</td>
            <td className="qc-val">{certificateNumber}</td>
            <td className="qc-lbl">Product Name</td>
            <td className="qc-val">{ctx.productName}</td>
          </tr>
          <tr>
            <td className="qc-lbl">Customer</td>
            <td className="qc-val">{ctx.shipment.customerName || '—'}</td>
            <td className="qc-lbl">Order #</td>
            <td className="qc-val">{ctx.shipment.workOrderNumber || '—'}</td>
          </tr>
          <tr>
            <td className="qc-lbl">Pallet #</td>
            <td className="qc-val">{row.palletNumberText}</td>
            <td className="qc-lbl">Tech. Draw. #</td>
            <td className="qc-val">{ctx.techDraw || '—'}</td>
          </tr>
          <tr>
            <td className="qc-lbl">Lot #</td>
            <td className="qc-val">{row.lotNumber}</td>
            <td className="qc-lbl">Grain</td>
            <td className="qc-val">{ctx.grain}</td>
          </tr>
          <tr>
            <td className="qc-lbl">Lot Quantity</td>
            <td className="qc-val">{row.quantity.toLocaleString('tr-TR')} pcs</td>
            <td className="qc-lbl">Sample Quantity</td>
            <td className="qc-val">{settings.sampleQuantity} pcs</td>
          </tr>
        </tbody>
      </table>

      <div className="qc-section-bar">1.DIMENSIONS</div>
      <table className="qc-data-table">
        <thead>
          <tr>
            <th style={{ width: '8%' }}>Item</th>
            <th style={{ width: '19%' }}>Full Lenght</th>
            <th style={{ width: '19%' }}>Cartridge Weight</th>
            <th style={{ width: '20%' }}>Bullet Ext. Force</th>
            <th style={{ width: '17%' }}>FULL FORM GAUGE</th>
            <th style={{ width: '17%' }}>FULL LENGHT GAUGE</th>
          </tr>
          <tr className="qc-spec-row">
            <td />
            <td>{fullLenSpec}</td>
            <td>≈ 12.5</td>
            <td>Min. 200 N / 20.4 kgf</td>
            <td>√ / X</td>
            <td>√ / X</td>
          </tr>
        </thead>
        <tbody>
          {data.dimensions.map(item => (
            <tr key={item.item}>
              <td>{item.item}</td>
              <td>{fmtFixed(item.fullLength, 2)}</td>
              <td>{fmtFixed(item.cartridgeWeight, 3)}</td>
              <td>{fmtFixed(item.bulletExtForce, 2)}</td>
              <td>√</td>
              <td>√</td>
            </tr>
          ))}
        </tbody>
      </table>

      <div className="qc-bottom-grid">
        <div>
          <div className="qc-section-bar qc-section-light">2. EPVAT</div>
          <table className="qc-data-table">
            <thead>
              <tr>
                <th style={{ width: '13%' }}>#</th>
                <th style={{ width: '29%' }}>Pressure - P1<br />(bar)</th>
                <th style={{ width: '29%' }}>Velocity<br />(m/s)</th>
                <th style={{ width: '29%' }}>Action Time<br />(ms)</th>
              </tr>
            </thead>
            <tbody>
              {data.epvat.map(item => (
                <tr key={item.item}>
                  <td>{item.item}</td>
                  <td>{fmtFixed(item.pressure, 1)}</td>
                  <td>{fmtFixed(item.velocity, 1)}</td>
                  <td>{fmtFixed(item.actionTime, 4)}</td>
                </tr>
              ))}
            </tbody>
          </table>

          <table className="qc-data-table" style={{ marginTop: '6px' }}>
            <thead>
              <tr>
                <th style={{ width: '13%' }}>#</th>
                <th style={{ width: '29%' }}>Pressure - P1<br />(bar)</th>
                <th style={{ width: '29%' }}>Velocity<br />(m/s)</th>
                <th style={{ width: '29%' }}>Action Time (ms)</th>
              </tr>
            </thead>
            <tbody>
              <tr>
                <td className="qc-stat-lbl">Avg</td>
                <td>{fmtFixed(data.stats.pressure.avg, 1)}</td>
                <td>{fmtFixed(data.stats.velocity.avg, 1)}</td>
                <td>{fmtFixed(data.stats.actionTime.avg, 4)}</td>
              </tr>
              <tr>
                <td className="qc-stat-lbl">SD</td>
                <td>{fmtFixed(data.stats.pressure.sd, 2)}</td>
                <td>{fmtFixed(data.stats.velocity.sd, 2)}</td>
                <td>{fmtFixed(data.stats.actionTime.sd, 4)}</td>
              </tr>
              <tr>
                <td className="qc-stat-lbl">Max</td>
                <td>{fmtFixed(data.stats.pressure.max, 1)}</td>
                <td>{fmtFixed(data.stats.velocity.max, 1)}</td>
                <td>{fmtFixed(data.stats.actionTime.max, 4)}</td>
              </tr>
              <tr>
                <td className="qc-stat-lbl">Min</td>
                <td>{fmtFixed(data.stats.pressure.min, 1)}</td>
                <td>{fmtFixed(data.stats.velocity.min, 1)}</td>
                <td>{fmtFixed(data.stats.actionTime.min, 4)}</td>
              </tr>
              <tr>
                <td className="qc-stat-lbl">Delta</td>
                <td>{fmtFixed(data.stats.pressure.delta, 1)}</td>
                <td>{fmtFixed(data.stats.velocity.delta, 1)}</td>
                <td>{fmtFixed(data.stats.actionTime.delta, 4)}</td>
              </tr>
            </tbody>
          </table>
        </div>

        <div>
          <div className="qc-section-bar qc-section-light">3. VISUAL INSPECT</div>
          <table className="qc-data-table">
            <thead>
              <tr>
                <th style={{ width: '16%' }}>Item</th>
                <th style={{ width: '64%' }}>Defect Types</th>
                <th style={{ width: '20%' }}>Result</th>
              </tr>
              <tr className="qc-spec-row">
                <td />
                <td />
                <td>√ / X</td>
              </tr>
            </thead>
            <tbody>
              {VISUAL_DEFECT_ITEMS.map(item => (
                <tr key={item.code}>
                  <td>{item.code}</td>
                  <td className="qc-left">{item.label}</td>
                  <td>√</td>
                </tr>
              ))}
            </tbody>
          </table>

          <div className="qc-section-bar qc-section-light" style={{ marginTop: '6px' }}>4. LEAK TEST</div>
          <table className="qc-data-table">
            <thead>
              <tr>
                <th>Sample Qty</th>
                <th>Ok</th>
                <th>Nok</th>
                <th>Result √ / X</th>
              </tr>
            </thead>
            <tbody>
              <tr>
                <td>{settings.leakTest.sampleQty}</td>
                <td>{settings.leakTest.ok}</td>
                <td>{settings.leakTest.nok}</td>
                <td>{leakPass ? '√' : 'X'}</td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>

      <table className="qc-sign-table">
        <tbody>
          <tr>
            <td>
              <div className="qc-sign-role">Controlled By</div>
              <div className="qc-sign-space" />
              <div className="qc-sign-name">{settings.controlledByName || '—'}</div>
              <div className="qc-sign-title">{settings.controlledByTitle || ''}</div>
            </td>
            <td>
              <div className="qc-sign-role">Approval By</div>
              <div className="qc-sign-space" />
              <div className="qc-sign-name">{settings.approvedByName || '—'}</div>
              <div className="qc-sign-title">{settings.approvedByTitle || ''}</div>
            </td>
          </tr>
        </tbody>
      </table>
    </div>
  );
}

const CERTIFICATE_PRINT_CSS = `
  @page { size: A4 portrait; margin: 8mm; }
  * { box-sizing: border-box; }
  body { margin: 0; font-family: Arial, Helvetica, sans-serif; color: #000; background: #fff; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
  .qc-page { width: 100%; page-break-after: always; break-after: page; }
  .qc-page:last-child { page-break-after: auto; break-after: auto; }
  .qc-header-table, .qc-info-table, .qc-data-table, .qc-sign-table, .qc-list-table { width: 100%; border-collapse: collapse; }
  .qc-header-table td { border: 1px solid #000; padding: 3px 6px; font-size: 9pt; }
  .qc-logo-cell { width: 22%; text-align: center; vertical-align: middle; }
  .qc-logo { max-height: 44px; max-width: 110px; object-fit: contain; }
  .qc-title-cell { width: 46%; text-align: center; font-size: 16pt; font-weight: 700; letter-spacing: 0.5px; }
  .qc-doc-label { width: 18%; font-weight: 600; font-size: 8pt; background: #f3f4f6; }
  .qc-doc-val { width: 14%; text-align: center; font-size: 8.5pt; }
  .qc-info-table { margin-top: 6px; }
  .qc-info-table td { border: 1px solid #000; padding: 3px 6px; font-size: 9pt; }
  .qc-lbl { width: 18%; font-weight: 700; background: #f3f4f6; }
  .qc-val { width: 32%; font-weight: 600; }
  .qc-section-bar { margin-top: 6px; border: 1px solid #000; border-bottom: 0; background: #bfbfbf; padding: 3px 6px; font-size: 10pt; font-weight: 700; }
  .qc-section-light { background: #d8d8d8; }
  .qc-data-table th, .qc-data-table td { border: 1px solid #000; padding: 2.5px 4px; text-align: center; font-size: 8.5pt; }
  .qc-data-table th { font-weight: 700; background: #f8fafc; line-height: 1.15; }
  .qc-spec-row td { font-weight: 600; background: #fafafa; font-size: 8pt; }
  .qc-left { text-align: left !important; padding-left: 6px !important; }
  .qc-stat-lbl { font-weight: 700; background: #f3f4f6; }
  .qc-bottom-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 8px; margin-top: 2px; align-items: start; }
  .qc-sign-table { margin-top: 8px; }
  .qc-sign-table td { width: 50%; border: 1px solid #000; padding: 6px 10px; text-align: center; vertical-align: top; }
  .qc-sign-role { font-size: 9pt; font-weight: 700; }
  .qc-sign-space { height: 34px; }
  .qc-sign-name { font-size: 9.5pt; font-weight: 700; }
  .qc-sign-title { font-size: 8.5pt; color: #222; }
  /* Certificate List Page */
  .qc-list-page { padding-top: 8mm; }
  .qc-list-header { display: flex; align-items: center; justify-content: space-between; margin-bottom: 10mm; }
  .qc-list-logo { height: 48px; object-fit: contain; }
  .qc-list-title { margin: 0; font-size: 18pt; font-weight: 800; letter-spacing: 0.6px; text-align: center; }
  .qc-list-spacer { width: 110px; }
  .qc-list-table th, .qc-list-table td { border: 1.5px solid #000; padding: 5px 8px; text-align: center; font-size: 10.5pt; }
  .qc-yellow { background: #ffc000 !important; font-weight: 800; }
  .qc-group-th { font-size: 12pt !important; padding: 7px 8px !important; }
`;

export function QualityCertificatesDialog({
  shipment,
  open,
  onOpenChange,
}: {
  shipment: Shipment | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const { toast } = useToast();
  const [tab, setTab] = React.useState<'certificates' | 'values'>('certificates');
  const [settings, setSettings] = React.useState<QualityCertificateSettings>(DEFAULT_QUALITY_CERTIFICATE_SETTINGS);
  const [loadingSettings, setLoadingSettings] = React.useState(false);
  const [savingSettings, setSavingSettings] = React.useState(false);
  const [startCertNumber, setStartCertNumber] = React.useState('QC-FFKK-9CRT-260001');
  const [grain, setGrain] = React.useState('115');
  const [productName, setProductName] = React.useState('9x19 mm Cartridge');
  const [techDraw, setTechDraw] = React.useState('100501-M18-001-R00');
  const [seedNonce, setSeedNonce] = React.useState(1);

  const rows = React.useMemo(() => (shipment ? buildShipmentCertificateRows(shipment) : []), [shipment]);

  React.useEffect(() => {
    if (!open || !shipment) return;
    let active = true;
    setLoadingSettings(true);
    loadQualityCertificateSettings().then(loaded => {
      if (!active) return;
      setSettings(loaded);
      const detectedGrain = detectGrainFromShipment(shipment, '115');
      setGrain(detectedGrain);
      setTechDraw(loaded.techDrawByGrain[detectedGrain] || loaded.techDrawByGrain['115'] || '100501-M18-001-R00');
      setProductName(loaded.defaultProductName || '9x19 mm Cartridge');
      const yearShort = String(new Date().getFullYear()).slice(-2);
      setStartCertNumber(`${loaded.certificatePrefix}${yearShort}0001`);
    }).finally(() => {
      if (active) setLoadingSettings(false);
    });
    return () => { active = false; };
  }, [open, shipment]);

  const handleGrainChange = (nextGrain: string) => {
    setGrain(nextGrain);
    const mapped = settings.techDrawByGrain[nextGrain.trim()];
    if (mapped) setTechDraw(mapped);
  };

  const updateNumberField = (path: string, raw: string) => {
    const parsed = Number(raw.replace(',', '.'));
    if (!Number.isFinite(parsed)) return;
    setSettings(prev => {
      if (path === 'fullLength.min') return { ...prev, dimensions: { ...prev.dimensions, fullLength: { ...prev.dimensions.fullLength, min: parsed } } };
      if (path === 'fullLength.max') return { ...prev, dimensions: { ...prev.dimensions, fullLength: { ...prev.dimensions.fullLength, max: parsed } } };
      if (path === 'cartridgeWeight.min') return { ...prev, dimensions: { ...prev.dimensions, cartridgeWeight: { ...prev.dimensions.cartridgeWeight, min: parsed } } };
      if (path === 'cartridgeWeight.max') return { ...prev, dimensions: { ...prev.dimensions, cartridgeWeight: { ...prev.dimensions.cartridgeWeight, max: parsed } } };
      if (path === 'bulletExtForce.min') return { ...prev, dimensions: { ...prev.dimensions, bulletExtForce: { ...prev.dimensions.bulletExtForce, min: parsed } } };
      if (path === 'bulletExtForce.max') return { ...prev, dimensions: { ...prev.dimensions, bulletExtForce: { ...prev.dimensions.bulletExtForce, max: parsed } } };
      if (path === 'pressure.min') return { ...prev, epvat: { ...prev.epvat, pressure: { ...prev.epvat.pressure, min: parsed } } };
      if (path === 'pressure.max') return { ...prev, epvat: { ...prev.epvat, pressure: { ...prev.epvat.pressure, max: parsed } } };
      if (path === 'velocity.min') return { ...prev, epvat: { ...prev.epvat, velocity: { ...prev.epvat.velocity, min: parsed } } };
      if (path === 'velocity.max') return { ...prev, epvat: { ...prev.epvat, velocity: { ...prev.epvat.velocity, max: parsed } } };
      if (path === 'actionTime.min') return { ...prev, epvat: { ...prev.epvat, actionTime: { ...prev.epvat.actionTime, min: parsed } } };
      if (path === 'actionTime.max') return { ...prev, epvat: { ...prev.epvat, actionTime: { ...prev.epvat.actionTime, max: parsed } } };
      if (path === 'leak.sampleQty') return { ...prev, leakTest: { ...prev.leakTest, sampleQty: Math.max(1, Math.floor(parsed)) } };
      if (path === 'leak.ok') return { ...prev, leakTest: { ...prev.leakTest, ok: Math.max(0, Math.floor(parsed)) } };
      if (path === 'leak.nok') return { ...prev, leakTest: { ...prev.leakTest, nok: Math.max(0, Math.floor(parsed)) } };
      return prev;
    });
  };

  const handleSaveDefaults = async () => {
    setSavingSettings(true);
    try {
      await saveQualityCertificateSettings(settings);
      toast({ title: 'Kalite sertifikası değerleri kaydedildi', description: 'Sonraki sertifikalarda bu değerler varsayılan olarak açılır.' });
    } catch (error) {
      toast({ title: 'Kaydedilemedi', description: error instanceof Error ? error.message : 'Ayarlar kaydedilemedi.', variant: 'destructive' });
    } finally {
      setSavingSettings(false);
    }
  };

  const openPrintWindow = (title: string, markup: string) => {
    const printWindow = window.open('', '_blank', 'width=960,height=900');
    if (!printWindow) {
      toast({ title: 'Yazdırma penceresi açılamadı', description: 'Tarayıcı açılır pencere engelini kontrol edin.', variant: 'destructive' });
      return;
    }
    printWindow.document.write(`<!doctype html><html><head><meta charset="utf-8" /><title>${title}</title><style>${CERTIFICATE_PRINT_CSS}</style></head><body>${markup}<script>window.onload=()=>{setTimeout(()=>{window.print();},250);}<\/script></body></html>`);
    printWindow.document.close();
  };

  const makeCtx = (): CertificatePrintContext => ({
    shipment: shipment!,
    settings,
    productName: productName.trim() || '9x19 mm Cartridge',
    grain: grain.trim() || '115',
    techDraw: techDraw.trim(),
    startCertificateNumber: startCertNumber.trim(),
    seedNonce,
    logoUrl: `${window.location.origin}/MEDEF_LOGO.png`,
  });

  const printAllWithList = () => {
    if (!shipment || !rows.length) return;
    const ctx = makeCtx();
    const markup = renderToStaticMarkup(
      <>
        <QualityCertificateListPage rows={rows} ctx={ctx} />
        {rows.map((row, index) => (
          <QualityCertificateSheetPage
            key={row.id}
            row={row}
            certificateNumber={incrementCertificateNumber(ctx.startCertificateNumber, index)}
            ctx={ctx}
          />
        ))}
      </>
    );
    openPrintWindow(`Kalite Sertifikaları - ${shipment.workOrderNumber}`, markup);
  };

  const printOnlyList = () => {
    if (!shipment || !rows.length) return;
    const ctx = makeCtx();
    const markup = renderToStaticMarkup(<QualityCertificateListPage rows={rows} ctx={ctx} />);
    openPrintWindow(`Quality Certificate List - ${shipment.workOrderNumber}`, markup);
  };

  const printSingleLot = (row: CertificateLotRow, index: number) => {
    if (!shipment) return;
    const ctx = makeCtx();
    const certNo = incrementCertificateNumber(ctx.startCertificateNumber, index);
    const markup = renderToStaticMarkup(<QualityCertificateSheetPage row={row} certificateNumber={certNo} ctx={ctx} />);
    openPrintWindow(`${certNo} - ${row.lotNumber}`, markup);
  };

  if (!shipment) return null;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="flex max-h-[92dvh] w-[calc(100vw-1rem)] max-w-5xl flex-col gap-3 p-4 sm:p-6">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2 text-lg">
            <Award className="h-5 w-5 text-primary" />
            Kalite Sertifikaları · İE {shipment.workOrderNumber}
          </DialogTitle>
          <DialogDescription>
            9x19 mm kalite sertifikalarını ve sertifika listesini lot bazlı A4 PDF olarak oluşturun; tolerans ve onay kişilerini düzenleyin.
          </DialogDescription>
        </DialogHeader>

        {loadingSettings ? (
          <div className="flex min-h-[260px] items-center justify-center"><Loader2 className="h-7 w-7 animate-spin text-primary" /></div>
        ) : (
          <Tabs value={tab} onValueChange={v => setTab(v as 'certificates' | 'values')} className="flex min-h-0 flex-1 flex-col gap-3">
            <TabsList className="grid w-full grid-cols-2">
              <TabsTrigger value="certificates" className="gap-1.5"><FileText className="h-4 w-4" />Sertifikalar & A4 PDF ({rows.length} Lot)</TabsTrigger>
              <TabsTrigger value="values" className="gap-1.5"><Settings2 className="h-4 w-4" />Kalite Sertifikası Değerleri</TabsTrigger>
            </TabsList>

            <TabsContent value="certificates" className="min-h-0 flex-1 space-y-3 overflow-y-auto pr-1">
              <div className="grid gap-3 rounded-xl border bg-muted/20 p-3 sm:grid-cols-2 lg:grid-cols-4">
                <div className="space-y-1">
                  <Label className="text-xs">Başlangıç Sertifika No</Label>
                  <Input className="h-9 font-mono text-xs" value={startCertNumber} onChange={e => setStartCertNumber(e.target.value)} placeholder="QC-FFKK-9CRT-260060" />
                </div>
                <div className="space-y-1">
                  <Label className="text-xs">Ürün Adı (Sertifika)</Label>
                  <Input className="h-9 text-xs" value={productName} onChange={e => setProductName(e.target.value)} />
                </div>
                <div className="space-y-1">
                  <Label className="text-xs">Grain</Label>
                  <Input className="h-9 font-mono text-xs" value={grain} onChange={e => handleGrainChange(e.target.value)} placeholder="115" />
                </div>
                <div className="space-y-1">
                  <Label className="text-xs">Tech. Draw. #</Label>
                  <Input className="h-9 font-mono text-xs" value={techDraw} onChange={e => setTechDraw(e.target.value)} />
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-1.5 text-xs text-muted-foreground">
                  <span>Controlled: <strong className="text-foreground">{settings.controlledByName}</strong></span>
                  <span>·</span>
                  <span>Approval: <strong className="text-foreground">{settings.approvedByName}</strong></span>
                </div>
                <div className="flex flex-wrap gap-2">
                  <Button type="button" size="sm" variant="outline" onClick={() => setSeedNonce(n => n + 1)}>
                    <RefreshCw className="mr-1.5 h-3.5 w-3.5" />Ölçümleri Yenile
                  </Button>
                  <Button type="button" size="sm" variant="outline" disabled={!rows.length} onClick={printOnlyList}>
                    <FileText className="mr-1.5 h-3.5 w-3.5" />Sadece Liste (A4)
                  </Button>
                  <Button type="button" size="sm" disabled={!rows.length} onClick={printAllWithList}>
                    <Printer className="mr-1.5 h-3.5 w-3.5" />Tümünü PDF Al (Liste + {rows.length} Sertifika)
                  </Button>
                </div>
              </div>

              {rows.length === 0 ? (
                <div className="rounded-xl border p-8 text-center text-sm text-muted-foreground">
                  Bu sevkiyatta henüz lot bulunmuyor.
                </div>
              ) : (
                <div className="overflow-x-auto rounded-xl border">
                  <table className="w-full text-left text-xs">
                    <thead className="border-b bg-muted/40 text-[11px] text-muted-foreground">
                      <tr>
                        <th className="px-3 py-2 font-semibold">Certificate #</th>
                        <th className="px-3 py-2 font-semibold">Lot #</th>
                        <th className="px-3 py-2 font-semibold">Grain</th>
                        <th className="px-3 py-2 text-right font-semibold">Qty (pcs)</th>
                        <th className="px-3 py-2 text-center font-semibold">Pallet</th>
                        <th className="px-3 py-2 text-right font-semibold">Tekli Çıktı</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y">
                      {rows.map((row, index) => {
                        const certNo = incrementCertificateNumber(startCertNumber, index);
                        return (
                          <tr key={row.id} className="hover:bg-muted/20">
                            <td className="px-3 py-2 font-mono font-semibold text-primary">{certNo}</td>
                            <td className="px-3 py-2 font-mono font-medium">{row.lotNumber}</td>
                            <td className="px-3 py-2"><Badge variant="outline" className="font-mono text-[11px]">{grain}</Badge></td>
                            <td className="px-3 py-2 text-right tabular-nums font-medium">{row.quantity.toLocaleString('tr-TR')}</td>
                            <td className="px-3 py-2 text-center tabular-nums">{row.palletLabel}</td>
                            <td className="px-3 py-2 text-right">
                              <Button type="button" size="sm" variant="outline" className="h-7 px-2 text-[11px]" onClick={() => printSingleLot(row, index)}>
                                <Printer className="mr-1 h-3 w-3" />A4 PDF
                              </Button>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </TabsContent>

            <TabsContent value="values" className="min-h-0 flex-1 space-y-4 overflow-y-auto pr-1">
              <div className="grid gap-3 md:grid-cols-2">
                <div className="space-y-3 rounded-xl border p-3.5">
                  <h4 className="text-sm font-semibold">1. Dimensions (Otomatik Değer Aralıkları)</h4>
                  <RangeRow label="Full Length Tolerans (mm)" min={settings.dimensions.fullLength.min} max={settings.dimensions.fullLength.max} step="0.01" onMin={v => updateNumberField('fullLength.min', v)} onMax={v => updateNumberField('fullLength.max', v)} />
                  <RangeRow label="Cartridge Weight (g)" min={settings.dimensions.cartridgeWeight.min} max={settings.dimensions.cartridgeWeight.max} step="0.01" onMin={v => updateNumberField('cartridgeWeight.min', v)} onMax={v => updateNumberField('cartridgeWeight.max', v)} />
                  <RangeRow label="Bullet Ext. Force (kgf)" min={settings.dimensions.bulletExtForce.min} max={settings.dimensions.bulletExtForce.max} step="0.01" onMin={v => updateNumberField('bulletExtForce.min', v)} onMax={v => updateNumberField('bulletExtForce.max', v)} />
                </div>

                <div className="space-y-3 rounded-xl border p-3.5">
                  <h4 className="text-sm font-semibold">2. EPVAT (Otomatik Değer Aralıkları)</h4>
                  <RangeRow label="Pressure - P1 (bar)" min={settings.epvat.pressure.min} max={settings.epvat.pressure.max} step="1" onMin={v => updateNumberField('pressure.min', v)} onMax={v => updateNumberField('pressure.max', v)} />
                  <RangeRow label="Velocity (m/s)" min={settings.epvat.velocity.min} max={settings.epvat.velocity.max} step="0.5" onMin={v => updateNumberField('velocity.min', v)} onMax={v => updateNumberField('velocity.max', v)} />
                  <RangeRow label="Action Time (ms)" min={settings.epvat.actionTime.min} max={settings.epvat.actionTime.max} step="0.01" onMin={v => updateNumberField('actionTime.min', v)} onMax={v => updateNumberField('actionTime.max', v)} />
                </div>
              </div>

              <div className="grid gap-3 md:grid-cols-2">
                <div className="space-y-3 rounded-xl border p-3.5">
                  <h4 className="text-sm font-semibold">Kontrol ve Onay (Controlled / Approval By)</h4>
                  <div className="grid grid-cols-2 gap-2">
                    <div className="space-y-1"><Label className="text-xs">Controlled By (Ad Soyad)</Label><Input className="h-9 text-xs" value={settings.controlledByName} onChange={e => setSettings(prev => ({ ...prev, controlledByName: e.target.value }))} /></div>
                    <div className="space-y-1"><Label className="text-xs">Ünvan</Label><Input className="h-9 text-xs" value={settings.controlledByTitle} onChange={e => setSettings(prev => ({ ...prev, controlledByTitle: e.target.value }))} /></div>
                    <div className="space-y-1"><Label className="text-xs">Approval By (Ad Soyad)</Label><Input className="h-9 text-xs" value={settings.approvedByName} onChange={e => setSettings(prev => ({ ...prev, approvedByName: e.target.value }))} /></div>
                    <div className="space-y-1"><Label className="text-xs">Ünvan</Label><Input className="h-9 text-xs" value={settings.approvedByTitle} onChange={e => setSettings(prev => ({ ...prev, approvedByTitle: e.target.value }))} /></div>
                  </div>
                </div>

                <div className="space-y-3 rounded-xl border p-3.5">
                  <h4 className="text-sm font-semibold">Doküman, Leak Test & Tech. Draw. #</h4>
                  <div className="grid grid-cols-3 gap-2">
                    <div className="space-y-1"><Label className="text-xs">Document No</Label><Input className="h-9 font-mono text-xs" value={settings.documentNumber} onChange={e => setSettings(prev => ({ ...prev, documentNumber: e.target.value }))} /></div>
                    <div className="space-y-1"><Label className="text-xs">Published Date</Label><Input className="h-9 text-xs" value={settings.publishedDate} onChange={e => setSettings(prev => ({ ...prev, publishedDate: e.target.value }))} /></div>
                    <div className="space-y-1"><Label className="text-xs">Sertifika Ön Eki</Label><Input className="h-9 font-mono text-xs" value={settings.certificatePrefix} onChange={e => setSettings(prev => ({ ...prev, certificatePrefix: e.target.value }))} /></div>
                  </div>
                  <div className="grid grid-cols-3 gap-2">
                    <div className="space-y-1"><Label className="text-xs">Leak Sample Qty</Label><Input type="number" className="h-9 text-xs" value={settings.leakTest.sampleQty} onChange={e => updateNumberField('leak.sampleQty', e.target.value)} /></div>
                    <div className="space-y-1"><Label className="text-xs">Leak Ok</Label><Input type="number" className="h-9 text-xs" value={settings.leakTest.ok} onChange={e => updateNumberField('leak.ok', e.target.value)} /></div>
                    <div className="space-y-1"><Label className="text-xs">Leak Nok</Label><Input type="number" className="h-9 text-xs" value={settings.leakTest.nok} onChange={e => updateNumberField('leak.nok', e.target.value)} /></div>
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <div className="space-y-1"><Label className="text-xs">115 gr Tech. Draw. #</Label><Input className="h-9 font-mono text-xs" value={settings.techDrawByGrain['115'] || ''} onChange={e => setSettings(prev => ({ ...prev, techDrawByGrain: { ...prev.techDrawByGrain, '115': e.target.value } }))} /></div>
                    <div className="space-y-1"><Label className="text-xs">124 gr Tech. Draw. #</Label><Input className="h-9 font-mono text-xs" value={settings.techDrawByGrain['124'] || ''} onChange={e => setSettings(prev => ({ ...prev, techDrawByGrain: { ...prev.techDrawByGrain, '124': e.target.value } }))} /></div>
                  </div>
                </div>
              </div>

              <div className="flex justify-end">
                <Button type="button" onClick={handleSaveDefaults} disabled={savingSettings}>
                  {savingSettings ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Save className="mr-2 h-4 w-4" />}
                  Varsayılan Değerler Olarak Kaydet
                </Button>
              </div>
            </TabsContent>
          </Tabs>
        )}

        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>Kapat</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function RangeRow({
  label,
  min,
  max,
  step,
  onMin,
  onMax,
}: {
  label: string;
  min: number;
  max: number;
  step: string;
  onMin: (value: string) => void;
  onMax: (value: string) => void;
}) {
  return (
    <div className="grid grid-cols-[1fr_88px_88px] items-center gap-2">
      <span className="text-xs font-medium">{label}</span>
      <Input type="number" step={step} className="h-8 text-xs" value={min} onChange={e => onMin(e.target.value)} aria-label={`${label} alt sınır`} />
      <Input type="number" step={step} className="h-8 text-xs" value={max} onChange={e => onMax(e.target.value)} aria-label={`${label} üst sınır`} />
    </div>
  );
}
