"use client"

import * as React from 'react';
import { Archive, Loader2 } from 'lucide-react';
import type { GkkItem } from '@/lib/data';
import {
  addMonthsIso,
  buildWitnessPalletGeometry,
  getEffectivePalletLayout,
  getEffectivePalletSettings,
  getSlotQuantity,
  saveWitnessPalletStorage,
  type WitnessCirculationLog,
  type WitnessPalletStorageState,
  type WitnessSlotItem,
} from '@/lib/witness-pallet-storage';
import { useToast } from '@/hooks/use-toast';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';

const toDateInput = (iso?: string | null) => {
  const d = iso ? new Date(iso) : new Date();
  if (Number.isNaN(d.getTime())) return '';
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};

const dateInputToIso = (val: string) => {
  if (!val.trim()) return new Date().toISOString();
  const parsed = new Date(`${val.trim()}T12:00:00`);
  return Number.isNaN(parsed.getTime()) ? new Date().toISOString() : parsed.toISOString();
};

export function GkkPlaceWitnessDialog({
  open,
  onOpenChange,
  item,
  storage,
  userName,
  onPlaced,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  item: GkkItem | null;
  storage: WitnessPalletStorageState;
  userName: string;
  onPlaced?: (quantity: number) => Promise<void> | void;
}) {
  const { toast } = useToast();
  const [palletId, setPalletId] = React.useState('');
  const [layer, setLayer] = React.useState('A');
  const [slotNum, setSlotNum] = React.useState('1');
  const [quantity, setQuantity] = React.useState('');
  const [placedDate, setPlacedDate] = React.useState(() => toDateInput());
  const [retentionMonths, setRetentionMonths] = React.useState('24');
  const [notes, setNotes] = React.useState('');
  const [saving, setSaving] = React.useState(false);

  React.useEffect(() => {
    if (!open || !item) return;
    const firstPallet = storage.pallets[0];
    setPalletId(firstPallet?.id || '');
    setLayer(firstPallet?.layers[0] || 'A');
    setSlotNum('1');
    setQuantity(String(item.witnessSampleQuantity && item.witnessSampleQuantity > 0 ? item.witnessSampleQuantity : 1));
    setPlacedDate(toDateInput());
    const eff = getEffectivePalletSettings(firstPallet, storage.settings);
    setRetentionMonths(String(eff.retentionMonths || 24));
    setNotes('');
  }, [open, item, storage.pallets, storage.settings]);

  const selectedPallet = storage.pallets.find(p => p.id === palletId) || storage.pallets[0] || null;
  const palletSlots = React.useMemo(
    () => (selectedPallet ? buildWitnessPalletGeometry(getEffectivePalletLayout(selectedPallet)).slots : []),
    [selectedPallet]
  );

  const handleSelectPallet = (nextId: string) => {
    setPalletId(nextId);
    const nextPallet = storage.pallets.find(p => p.id === nextId);
    if (nextPallet) {
      setLayer(nextPallet.layers[0] || 'A');
      setSlotNum('1');
      const eff = getEffectivePalletSettings(nextPallet, storage.settings);
      setRetentionMonths(String(eff.retentionMonths || 24));
    }
  };

  const handleConfirm = async () => {
    if (!item || !selectedPallet) return;
    const qty = Math.max(1, Math.floor(Number(quantity) || 0));
    if (qty < 1) return;

    const slotCode = `${layer}${slotNum}`;
    const placedAtIso = dateInputToIso(placedDate);
    const retMonths = Math.max(0, Math.floor(Number(retentionMonths) || 0));
    const expiresAt = retMonths > 0 ? addMonthsIso(placedAtIso, retMonths) : null;
    const lotNo = (item.rawMaterialLot || item.invoiceNumber || item.id).trim();
    const productLabel = [item.product, item.productType].filter(Boolean).join(' · ') || 'GKK Hammadde';
    const workOrderLabel = item.invoiceNumber ? `GKK · ${item.invoiceNumber}` : 'GKK';

    const newItem: WitnessSlotItem = {
      id: `WNI-${Date.now()}-${Math.random().toString(36).slice(2, 7).toUpperCase()}`,
      lotNumber: lotNo,
      productName: productLabel,
      workOrderNumber: workOrderLabel,
      customerName: item.supplier || '',
      quantity: qty,
      placedAt: placedAtIso,
      placedBy: userName,
      expiresAt,
      notes: [notes.trim(), item.description?.trim()].filter(Boolean).join(' · '),
      sourceKey: `gkk:${item.id}`,
    };

    const newLog: WitnessCirculationLog = {
      id: `WLOG-${Date.now()}-${Math.random().toString(36).slice(2, 6).toUpperCase()}`,
      type: 'in',
      timestamp: new Date().toISOString(),
      userName,
      palletName: selectedPallet.name,
      slotCode,
      lotNumber: lotNo,
      workOrderNumber: workOrderLabel,
      productName: productLabel,
      quantity: qty,
      reason: 'GKK şahit numune girişi',
    };

    setSaving(true);
    try {
      const nextPallets = storage.pallets.map(p => {
        if (p.id !== selectedPallet.id) return p;
        const current = p.slots?.[slotCode] || [];
        return {
          ...p,
          slots: {
            ...(p.slots || {}),
            [slotCode]: [...current, newItem],
          },
        };
      });
      await saveWitnessPalletStorage({
        ...storage,
        pallets: nextPallets,
        logs: [newLog, ...(storage.logs || [])],
      });
      if (onPlaced) await onPlaced(qty);
      toast({
        title: 'Şahit Numune Deposuna Yerleştirildi',
        description: `${lotNo} (${qty.toLocaleString('tr-TR')} adet) → ${selectedPallet.name} · ${slotCode}`,
      });
      onOpenChange(false);
    } catch (error) {
      toast({
        title: 'Yerleştirilemedi',
        description: error instanceof Error ? error.message : 'Şahit numune deposuna kaydedilemedi.',
        variant: 'destructive',
      });
    } finally {
      setSaving(false);
    }
  };

  if (!item) return null;

  const slotCode = `${layer}${slotNum}`;
  const currentSlotQty = selectedPallet ? getSlotQuantity(selectedPallet.slots?.[slotCode]) : 0;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Archive className="h-4 w-4 text-primary" />
            Şahit Numune Deposuna Yerleştir
          </DialogTitle>
          <DialogDescription>
            Bu GKK kaydını doğrudan Şahit Numune Deposu paletlerine yerleştirin.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-3 py-1">
          <div className="rounded-lg border bg-muted/25 p-2.5 text-xs">
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="font-mono font-bold text-foreground">{item.rawMaterialLot || 'Lot Yok'}</span>
              <Badge variant="outline" className="h-4 border-purple-300 bg-purple-50 px-1 text-[9px] text-purple-800">GKK</Badge>
              {item.invoiceNumber && <span className="font-mono text-[11px] text-muted-foreground">· {item.invoiceNumber}</span>}
            </div>
            <div className="mt-0.5 font-medium">{[item.product, item.productType].filter(Boolean).join(' · ') || '—'}</div>
            <div className="text-[11px] text-muted-foreground">{item.supplier || '—'}</div>
          </div>

          <div className="space-y-1">
            <Label className="text-xs">Hedef Palet *</Label>
            <Select value={palletId} onValueChange={handleSelectPallet}>
              <SelectTrigger className="h-9 text-xs"><SelectValue placeholder="Palet seçin" /></SelectTrigger>
              <SelectContent>
                {storage.pallets.map(p => (
                  <SelectItem key={p.id} value={p.id}>
                    {p.name}{p.code?.trim() ? ` (${p.code})` : ''}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div className="grid grid-cols-2 gap-2">
            <div className="space-y-1">
              <Label className="text-xs">Kat *</Label>
              <Select value={layer} onValueChange={setLayer}>
                <SelectTrigger className="h-9 text-xs"><SelectValue /></SelectTrigger>
                <SelectContent>
                  {(selectedPallet?.layers || ['A']).map(l => (
                    <SelectItem key={l} value={l}>{l} Katı</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1">
              <Label className="text-xs">Koli No (1–{palletSlots.length || 22}) *</Label>
              <Select value={slotNum} onValueChange={setSlotNum}>
                <SelectTrigger className="h-9 text-xs"><SelectValue /></SelectTrigger>
                <SelectContent>
                  {palletSlots.map(s => {
                    const code = `${layer}${s.slotNumber}`;
                    const occ = selectedPallet?.slots?.[code]?.length || 0;
                    return (
                      <SelectItem key={s.slotNumber} value={String(s.slotNumber)}>
                        {code}{occ > 0 ? ` (${occ} kayıt dolu)` : ' (Boş)'}
                      </SelectItem>
                    );
                  })}
                </SelectContent>
              </Select>
            </div>
          </div>

          <div className="grid grid-cols-3 gap-2">
            <div className="space-y-1">
              <Label className="text-xs">Numune Adedi *</Label>
              <Input type="number" min="1" className="h-8 text-xs" value={quantity} onChange={e => setQuantity(e.target.value)} />
            </div>
            <div className="space-y-1">
              <Label className="text-xs">Giriş Tarihi</Label>
              <Input type="date" className="h-8 text-xs" value={placedDate} onChange={e => setPlacedDate(e.target.value)} />
            </div>
            <div className="space-y-1">
              <Label className="text-xs">Saklama (Ay)</Label>
              <Input type="number" min="0" className="h-8 text-xs" value={retentionMonths} onChange={e => setRetentionMonths(e.target.value)} />
            </div>
          </div>

          <div className="space-y-1">
            <Label className="text-xs">Not (İsteğe Bağlı)</Label>
            <Input className="h-8 text-xs" value={notes} onChange={e => setNotes(e.target.value)} placeholder="Örn. 1. ve 14. sandıklardan karışık alındı" />
          </div>

          <div className="rounded-lg border bg-muted/20 px-3 py-1.5 text-[11px] text-muted-foreground">
            Seçili konum <strong className="font-mono text-foreground">{selectedPallet?.name} · {slotCode}</strong>
            {' · '}Mevcut: <strong className="text-foreground">{currentSlotQty.toLocaleString('tr-TR')}</strong> adet
          </div>
        </div>

        <DialogFooter>
          <Button type="button" variant="outline" disabled={saving} onClick={() => onOpenChange(false)}>İptal</Button>
          <Button type="button" disabled={saving || !selectedPallet || Number(quantity) < 1} onClick={() => void handleConfirm()}>
            {saving && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
            Depoya Yerleştir ({slotCode})
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
