"use client"

import * as React from 'react';
import { FileCheck2, Loader2, Printer } from 'lucide-react';

import type { Shipment, ShipmentPallet, ShipmentPalletApprovalForm } from '@/lib/store';
import { getPalletBoxCount, getPalletQuantity, groupPalletAllocations } from '@/lib/shipment-planning';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';

const formatWeightInput = (value?: number | null) => value == null ? '' : String(value).replace('.', ',');

const parseWeightInput = (value: string) => {
  const normalized = value.trim().replace(/\s/g, '').replace(',', '.');
  if (!normalized) return null;
  const parsed = Number(normalized);
  return Number.isFinite(parsed) ? parsed : Number.NaN;
};

const formatWeight = (value?: number | null) => value == null
  ? '—'
  : value.toLocaleString('tr-TR', { minimumFractionDigits: 0, maximumFractionDigits: 3 });

export function PalletApprovalFormDialog({ shipment, pallet, open, canEdit, onOpenChange, onSave, onPrint }: {
  shipment: Shipment | null;
  pallet: ShipmentPallet | null;
  open: boolean;
  canEdit: boolean;
  onOpenChange: (open: boolean) => void;
  onSave: (values: ShipmentPalletApprovalForm) => Promise<void>;
  onPrint: (values: ShipmentPalletApprovalForm) => void;
}) {
  const [receiver, setReceiver] = React.useState('');
  const [netWeight, setNetWeight] = React.useState('');
  const [grossWeight, setGrossWeight] = React.useState('');
  const [saving, setSaving] = React.useState(false);

  React.useEffect(() => {
    if (!open || !shipment || !pallet) return;
    setReceiver(pallet.approvalForm?.receiver || shipment.customerName || '');
    setNetWeight(formatWeightInput(pallet.approvalForm?.netWeightKg));
    setGrossWeight(formatWeightInput(pallet.approvalForm?.grossWeightKg));
  }, [open, pallet, shipment]);

  if (!shipment || !pallet) return null;

  const netWeightValue = parseWeightInput(netWeight);
  const grossWeightValue = parseWeightInput(grossWeight);
  const weightInvalid = Number.isNaN(netWeightValue) || Number.isNaN(grossWeightValue)
    || (netWeightValue != null && netWeightValue < 0)
    || (grossWeightValue != null && grossWeightValue < 0)
    || (netWeightValue != null && grossWeightValue != null && grossWeightValue < netWeightValue);
  const values: ShipmentPalletApprovalForm = {
    receiver: receiver.trim(),
    netWeightKg: netWeightValue,
    grossWeightKg: grossWeightValue,
  };

  const submit = async (printAfterSave: boolean) => {
    if (weightInvalid) return;
    if (!canEdit) {
      onPrint(pallet.approvalForm || values);
      return;
    }
    setSaving(true);
    try {
      await onSave(values);
      if (printAfterSave) onPrint(values);
      onOpenChange(false);
    } finally {
      setSaving(false);
    }
  };

  const qualityStatus = pallet.workflowStatus === 'Kalite Reddedildi'
    ? 'Onaylanmadı'
    : ['Kalite Onaylandı', 'Depoya Sevk Edildi', 'Fabrikadan Çıkış Yapıldı'].includes(pallet.workflowStatus || '')
      ? 'Onaylandı'
      : 'Kontrol bekliyor';

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-2xl">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2"><FileCheck2 className="h-5 w-5" />{pallet.name} Sevkiyat Onay Formu</DialogTitle>
          <DialogDescription>Ürün, SKU, lot, koli ve adet bilgileri palet içeriğinden otomatik alınır.</DialogDescription>
        </DialogHeader>
        <div className="grid gap-4 py-2 sm:grid-cols-2">
          <div className="sm:col-span-2 space-y-2"><Label>Receiver / Alıcı</Label><Input value={receiver} onChange={event => setReceiver(event.target.value)} disabled={!canEdit} placeholder="Alıcı firma veya teslim noktası" /></div>
          <div className="space-y-2"><Label>Net Weight (kg)</Label><Input inputMode="decimal" value={netWeight} onChange={event => setNetWeight(event.target.value)} disabled={!canEdit} placeholder="Örn. 850,5" /></div>
          <div className="space-y-2"><Label>Gross Weight (kg)</Label><Input inputMode="decimal" value={grossWeight} onChange={event => setGrossWeight(event.target.value)} disabled={!canEdit} placeholder="Örn. 920" /></div>
          {weightInvalid && <p className="sm:col-span-2 text-sm font-medium text-destructive">Ağırlıkları sayı olarak girin. Brüt ağırlık net ağırlıktan küçük olamaz.</p>}
          <div className="sm:col-span-2 grid grid-cols-2 gap-3 rounded-xl border bg-muted/30 p-3 text-sm sm:grid-cols-4">
            <Summary label="SKU" value={shipment.sku || '—'} />
            <Summary label="Kalite" value={qualityStatus} />
            <Summary label="Toplam Koli" value={getPalletBoxCount(pallet).toLocaleString('tr-TR')} />
            <Summary label="Toplam Adet" value={getPalletQuantity(pallet).toLocaleString('tr-TR')} />
          </div>
        </div>
        <DialogFooter className="gap-2 sm:gap-0">
          <Button variant="outline" onClick={() => onOpenChange(false)}>Kapat</Button>
          {canEdit && <Button variant="outline" disabled={saving || weightInvalid} onClick={() => submit(false)}>{saving && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}Kaydet</Button>}
          <Button disabled={saving || weightInvalid} onClick={() => submit(true)}><Printer className="mr-2 h-4 w-4" />{canEdit ? 'Kaydet ve Yazdır' : 'Yazdır'}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

export function ShipmentApprovalFormPrint({ shipment, pallet, marking }: { shipment: Shipment; pallet: ShipmentPallet; marking: string }) {
  const grouped = groupPalletAllocations(pallet.allocations);
  const rows = grouped.length ? grouped : [null];
  const qualityApproved = ['Kalite Onaylandı', 'Depoya Sevk Edildi', 'Fabrikadan Çıkış Yapıldı'].includes(pallet.workflowStatus || '');
  const qualityRejected = pallet.workflowStatus === 'Kalite Reddedildi';
  const qualityRows = ['Weight Check', 'Dimensional Check', 'Visual Check', 'Ballistic Check'];
  const form = pallet.approvalForm || {};

  return (
    <div className="mx-auto min-h-[277mm] w-[190mm] bg-white p-[4mm] font-sans text-[9pt] text-slate-950">
      <div className="border-2 border-slate-900">
        <div className="border-b-2 border-slate-900 px-4 py-3 text-center text-sm font-black">MEDEF SAVUNMA SANAYİ VE DIŞ TİCARET A.Ş.</div>
        <div className="border-b-2 border-slate-900 bg-slate-200 px-4 py-2 text-center text-base font-black">SHIPMENT APPROVAL FORM</div>
        <table className="w-full table-fixed border-collapse">
          <tbody>
            <ApprovalInfoRow label="SENDER" value="MEDEF SAVUNMA SANAYİ VE DIŞ TİCARET A.Ş. - TÜRKİYE" />
            <ApprovalInfoRow label="RECEIVER" value={form.receiver || '—'} />
            <ApprovalInfoRow label="NET WEIGHT (kg)" value={formatWeight(form.netWeightKg)} />
            <ApprovalInfoRow label="GROSS WEIGHT (kg)" value={formatWeight(form.grossWeightKg)} />
            <ApprovalInfoRow label="PRODUCT (S)" value={shipment.productName || shipment.product || '—'} />
          </tbody>
        </table>
        <table className="w-full table-fixed border-collapse border-t-2 border-slate-900 text-center">
          <thead><tr className="bg-slate-200 font-bold"><th className="w-[46%] border-r border-slate-900 px-2 py-2">QUALITY CHECK</th><th className="w-[16%] border-r border-slate-900 px-2 py-2">APPROVED</th><th className="w-[18%] border-r border-slate-900 px-2 py-2">NOT APPROVED</th><th className="w-[20%] px-2 py-2">SIGNATURE</th></tr></thead>
          <tbody>{qualityRows.map((label, index) => <tr key={label} className="h-10 border-t border-slate-900"><td className="border-r border-slate-900 px-3 text-left">{label}</td><td className="border-r border-slate-900 text-lg font-black">{qualityApproved ? '✓' : ''}</td><td className="border-r border-slate-900 text-lg font-black">{qualityRejected ? '✓' : ''}</td>{index === 0 && <td rowSpan={qualityRows.length} className="px-2 align-middle"><div className="font-bold">{pallet.qualityCheckedBy || '—'}</div><div className="mt-1 text-[7pt] text-slate-500">{formatPrintDate(pallet.qualityCheckedAt)}</div></td>}</tr>)}</tbody>
        </table>
        <table className="w-full table-fixed border-collapse border-t-2 border-slate-900 text-[7.5pt]">
          <thead><tr className="bg-slate-800 text-center font-bold text-white"><th className="w-[9%] border-r border-white/40 px-1 py-2">PALLET</th><th className="w-[18%] border-r border-white/40 px-1 py-2">PRODUCT</th><th className="w-[16%] border-r border-white/40 px-1 py-2">CASE HEADSTAMP / FMJ TYPE</th><th className="w-[11%] border-r border-white/40 px-1 py-2">SKU</th><th className="w-[12%] border-r border-white/40 px-1 py-2">LOT</th><th className="w-[8%] border-r border-white/40 px-1 py-2">BOX</th><th className="w-[10%] border-r border-white/40 px-1 py-2">PCS</th><th className="w-[8%] border-r border-white/40 px-1 py-2">TOTAL BOX</th><th className="w-[8%] px-1 py-2">TOTAL PCS</th></tr></thead>
          <tbody>{rows.map((item, index) => <tr key={item?.lotId || 'empty'} className="min-h-12 border-t border-slate-900 align-middle">{index === 0 && <td rowSpan={rows.length} className="border-r border-slate-900 px-1 py-3 text-center font-bold"><div>{pallet.name}</div><div className="mt-1 font-mono text-[6.5pt]">{pallet.code}</div></td>}<td className="border-r border-slate-900 px-1 py-3">{item?.productName || shipment.productName || shipment.product || '—'}</td><td className="border-r border-slate-900 px-1 py-3 text-center">{marking || '—'}</td><td className="border-r border-slate-900 px-1 py-3 text-center font-mono font-bold">{shipment.sku || '—'}</td><td className="border-r border-slate-900 px-1 py-3 text-center font-mono font-bold">{item?.lotNumber || '—'}</td><td className="border-r border-slate-900 px-1 py-3 text-right font-semibold">{item?.boxCount.toLocaleString('tr-TR') || '0'}</td><td className="border-r border-slate-900 px-1 py-3 text-right font-semibold">{item?.quantity.toLocaleString('tr-TR') || '0'}</td>{index === 0 && <><td rowSpan={rows.length} className="border-r border-slate-900 px-1 py-3 text-center font-black">{getPalletBoxCount(pallet).toLocaleString('tr-TR')}</td><td rowSpan={rows.length} className="px-1 py-3 text-center font-black">{getPalletQuantity(pallet).toLocaleString('tr-TR')}</td></>}</tr>)}</tbody>
        </table>
        {(pallet.qualityNotes || pallet.notes) && <div className="border-t-2 border-slate-900 p-3 text-[8pt]"><div className="font-bold">NOTES</div>{pallet.qualityNotes && <div className="mt-1">Quality: {pallet.qualityNotes}</div>}{pallet.notes && <div className="mt-1">Pallet: {pallet.notes}</div>}</div>}
      </div>
    </div>
  );
}

function ApprovalInfoRow({ label, value }: { label: string; value: string }) {
  return <tr className="h-10 border-t border-slate-900 first:border-t-0"><td className="w-[46%] border-r border-slate-900 px-3 font-bold">{label}</td><td className="px-3 font-semibold">{value}</td></tr>;
}

function Summary({ label, value }: { label: string; value: string }) {
  return <div><div className="text-xs text-muted-foreground">{label}</div><div className="mt-1 truncate font-semibold">{value}</div></div>;
}

const formatPrintDate = (value?: string | null) => value ? new Date(value).toLocaleString('tr-TR') : '—';
