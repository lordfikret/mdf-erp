"use client"

import * as React from 'react';
import Link from 'next/link';
import {
  AlertTriangle,
  ArrowLeft,
  ArrowLeftRight,
  ArrowUp,
  ArrowDown,
  Boxes,
  History,
  Layers3,
  Loader2,
  LogOut,
  PackagePlus,
  Pencil,
  Plus,
  Printer,
  ScanLine,
  Search,
  Settings2,
  ShieldCheck,
  Trash2,
  X,
} from 'lucide-react';
import {
  collection,
  getDocs,
  limit,
  orderBy,
  query,
  startAfter,
  where,
  type QueryDocumentSnapshot,
} from 'firebase/firestore';
import { db } from '@/lib/firebase/config';
import type { GkkItem, Shipment } from '@/lib/data';
import { useStore } from '@/lib/store';
import { getShipmentWitnessLots, groupPalletAllocations } from '@/lib/shipment-planning';
import { useToast } from '@/hooks/use-toast';
import { cn } from '@/lib/utils';
import {
  DEFAULT_WITNESS_PALLET_LAYOUT,
  DEFAULT_WITNESS_STORAGE_SETTINGS,
  addMonthsIso,
  buildWitnessPalletGeometry,
  createDefaultWitnessStorageState,
  getEffectivePalletLayout,
  getEffectivePalletSettings,
  getNextLayerLetter,
  getPalletSlotsPerLayer,
  getSlotExpiryStatus,
  getSlotQuantity,
  indexWitnessLocations,
  validWitnessSlot,
  witnessItemsStillPresent,
  moveWitnessPallet,
  saveWitnessPalletStorage,
  subscribeWitnessPalletStorage,
  type WitnessCirculationLog,
  type WitnessPalletLayout,
  type WitnessPalletStorageState,
  type WitnessSlotItem,
  type WitnessStoragePallet,
  type WitnessStorageSettings,
} from '@/lib/witness-pallet-storage';
import { IsometricWitnessPallet } from '@/components/witness-storage/isometric-witness-pallet';
import { WitnessBoxLabelDialog, type WitnessBoxLabelTarget } from '@/components/witness-storage/witness-box-label-dialog';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import { Progress } from '@/components/ui/progress';
import { Textarea } from '@/components/ui/textarea';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog';

const createId = (prefix: string) => `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 7).toUpperCase()}`;
const toDateInput = (iso?: string | null) => {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};
const dateInputToIso = (val: string) => {
  if (!val.trim()) return new Date().toISOString();
  const parsed = new Date(`${val.trim()}T12:00:00`);
  return Number.isNaN(parsed.getTime()) ? new Date().toISOString() : parsed.toISOString();
};

export default function WitnessSamplePalletStoragePage() {
  const { currentUser, shipments, fetchAndSetShipments, hasPermission } = useStore();
  const { toast } = useToast();

  const [storage, setStorage] = React.useState<WitnessPalletStorageState>(() => createDefaultWitnessStorageState());
  const [loaded, setLoaded] = React.useState(false);
  const [loadError, setLoadError] = React.useState(false);
  const [saving, setSaving] = React.useState(false);

  // Her palet için aktif kat (paletId -> 'A' | 'B' | ...)
  const [activeLayerByPallet, setActiveLayerByPallet] = React.useState<Record<string, string>>({});
  const [selectedTarget, setSelectedTarget] = React.useState<{ palletId: string; slotCode: string } | null>(null);
  const [searchQuery, setSearchQuery] = React.useState('');

  // Diyaloglar
  const [settingsPallet, setSettingsPallet] = React.useState<WitnessStoragePallet | null>(null);
  const [addPalletOpen, setAddPalletOpen] = React.useState(false);
  const [labelTargets, setLabelTargets] = React.useState<WitnessBoxLabelTarget[]>([]);
  const [historyOpen, setHistoryOpen] = React.useState(false);
  const [placeTarget, setPlaceTarget] = React.useState<typeof selectedTarget>(null);
  const placeOpen = !!placeTarget;
  const [shipmentsRequested, setShipmentsRequested] = React.useState(false);
  const [editItem, setEditItem] = React.useState<WitnessSlotItem | null>(null);
  const [moveItems, setMoveItems] = React.useState<WitnessSlotItem[]>([]);
  const [checkoutItems, setCheckoutItems] = React.useState<WitnessSlotItem[]>([]);
  const [deleteTarget, setDeleteTarget] = React.useState<{ type: 'pallet' | 'layer'; palletId: string; palletName: string; layer?: string } | null>(null);

  const canView = hasPermission('view_witness_pallet_storage') || hasPermission('manage_witness_pallet_storage') || currentUser?.role === 'Admin';
  const canManage = hasPermission('manage_witness_pallet_storage') || currentUser?.role === 'Admin';

  React.useEffect(() => {
    if (!canView) return;
    const unsubStorage = subscribeWitnessPalletStorage(
      next => {
        setStorage(next);
        setLoaded(true);
        setSelectedTarget(prev => {
          if (prev && next.pallets.some(p => p.id === prev.palletId)) return prev;
          const first = next.pallets[0];
          return first ? { palletId: first.id, slotCode: `${first.layers[0] || 'A'}1` } : null;
        });
      },
      err => {
        setLoadError(true);
        toast({ title: 'Veri yüklenemedi', description: err.message, variant: 'destructive' });
      }
    );
    return unsubStorage;
  }, [canView, toast]);

  React.useEffect(() => {
    if (!shipmentsRequested || !canManage) return;
    let disposed = false;
    let stop: (() => void) | undefined;
    void fetchAndSetShipments(undefined, 100, 'active').then(fn => {
      if (typeof fn !== 'function') return;
      if (disposed) fn();
      else stop = fn;
    });
    return () => { disposed = true; stop?.(); };
  }, [shipmentsRequested, canManage, fetchAndSetShipments]);

  const persist = async (next: WitnessPalletStorageState, successTitle: string) => {
    if (!canManage || saving || !loaded || loadError) return false;
    setSaving(true);
    try {
      await saveWitnessPalletStorage(next);
      toast({ title: successTitle });
      return true;
    } catch (error) {
      toast({ title: 'Kaydedilemedi', description: error instanceof Error ? error.message : 'İşlem başarısız.', variant: 'destructive' });
      return false;
    } finally {
      setSaving(false);
    }
  };

  const reorderPallet = async (index: number, offset: -1 | 1) => {
    const neighbor = storage.pallets[index + offset];
    if (!canManage || saving || !neighbor) return;
    setSaving(true);
    try {
      await moveWitnessPallet(storage.pallets[index].id, offset, neighbor.id);
    } catch (error) {
      toast({ title: 'Sıralama kaydedilemedi', description: error instanceof Error ? error.message : 'Tekrar deneyin.', variant: 'destructive' });
    } finally {
      setSaving(false);
    }
  };

  const getActiveLayer = (pallet: WitnessStoragePallet) => activeLayerByPallet[pallet.id] || pallet.layers[0] || 'A';

  // Arama sonuçları (lot, iş emri, ürün, müşteri, not VEYA doğrudan konum kodu örn. A3 / B14)
  const normalizedQuery = searchQuery.trim().toLocaleLowerCase('tr-TR');
  const searchMatches = React.useMemo(() => {
    if (!normalizedQuery) return [];
    const results: Array<{ pallet: WitnessStoragePallet; layer: string; slotCode: string; items: WitnessSlotItem[] }> = [];
    const seen = new Set<string>();

    for (const pallet of storage.pallets) {
      const code = pallet.code?.trim().toLocaleLowerCase('tr-TR');
      if (code && code === normalizedQuery) {
        const first = Object.keys(pallet.slots || {}).find(k => pallet.slots[k]?.length && validWitnessSlot(pallet, k))
          || pallet.layers[0] + '1';
        results.unshift({ pallet, layer: first.replace(/\d+$/, ''), slotCode: first, items: pallet.slots?.[first] || [] });
        continue;
      }
      for (const [slotCode, items] of Object.entries(pallet.slots || {})) {
        if (!items.length) continue;
        const hitSlot = slotCode.toLocaleLowerCase('tr-TR') === normalizedQuery ||
          (code && (code + ' ' + slotCode.toLocaleLowerCase('tr-TR')).includes(normalizedQuery)) ||
          `${pallet.name} ${slotCode}`.toLocaleLowerCase('tr-TR').includes(normalizedQuery);
        const hitItem = items.some(item =>
          [item.lotNumber, item.workOrderNumber, item.productName, item.customerName, item.notes]
            .some(v => (v || '').toLocaleLowerCase('tr-TR').includes(normalizedQuery))
        );
        if (hitSlot || hitItem) {
          const layer = slotCode.replace(/\d+$/, '') || 'A';
          const key = `${pallet.id}:${slotCode}`;
          seen.add(key);
          results.push({ pallet, layer, slotCode, items });
        }
      }

      // Doğrudan konum kodu yazıldıysa (örn. "A3", "B14") boş olsa bile bul
      if (/^[a-z]\d{1,2}$/i.test(normalizedQuery)) {
        const upperCode = normalizedQuery.toUpperCase();
        const layer = upperCode.replace(/\d+$/, '');
        const num = Number(upperCode.replace(/^[A-Z]+/, ''));
        const key = `${pallet.id}:${upperCode}`;
        const maxSlot = getPalletSlotsPerLayer(pallet);
        if (!seen.has(key) && pallet.layers.includes(layer) && num >= 1 && num <= maxSlot && validWitnessSlot(pallet, upperCode)) {
          seen.add(key);
          results.push({ pallet, layer, slotCode: upperCode, items: pallet.slots?.[upperCode] || [] });
        }
      }
    }
    return results;
  }, [normalizedQuery, storage.pallets]);

  // Depo güncellendiğinde kullanıcının seçtiği hedefi ilk arama sonucuna döndürme.
  const lastSearch = React.useRef('');
  React.useEffect(() => {
    if (!normalizedQuery) { lastSearch.current = ''; return; }
    if (lastSearch.current === normalizedQuery || !searchMatches.length) return;
    lastSearch.current = normalizedQuery;
    setActiveLayerByPallet(prev => {
      const next = { ...prev };
      let changed = false;
      for (const match of searchMatches) {
        if (next[match.pallet.id] !== match.layer) {
          next[match.pallet.id] = match.layer;
          changed = true;
        }
      }
      return changed ? next : prev;
    });
    const first = searchMatches[0];
    setSelectedTarget(prev =>
      prev?.palletId === first.pallet.id && prev?.slotCode === first.slotCode
        ? prev
        : { palletId: first.pallet.id, slotCode: first.slotCode }
    );
  }, [normalizedQuery, searchMatches]);

  // KPI özetleri
  const stats = React.useMemo(() => {
    let totalSlots = 0;
    let occupiedSlots = 0;
    let totalQuantity = 0;
    let expiringSlots = 0;
    for (const pallet of storage.pallets) {
      const pSettings = getEffectivePalletSettings(pallet, storage.settings);
      totalSlots += pallet.layers.length * getPalletSlotsPerLayer(pallet);
      for (const items of Object.values(pallet.slots || {})) {
        if (!items.length) continue;
        occupiedSlots += 1;
        totalQuantity += getSlotQuantity(items);
        const status = getSlotExpiryStatus(items, pSettings.warningDaysBeforeExpiry);
        if (status === 'warning' || status === 'expired') expiringSlots += 1;
      }
    }
    return { totalSlots, occupiedSlots, emptySlots: Math.max(0, totalSlots - occupiedSlots), totalQuantity, expiringSlots };
  }, [storage]);

  const selectedPallet = storage.pallets.find(p => p.id === selectedTarget?.palletId) || null;
  const [lotFilter, setLotFilter] = React.useState('');
  React.useEffect(() => { setLotFilter(''); }, [selectedTarget?.palletId, selectedTarget?.slotCode]);
  const selectedPalletSettings = getEffectivePalletSettings(selectedPallet, storage.settings);
  const selectedSlotCode = selectedTarget && selectedPallet &&
    selectedPallet.layers.includes(selectedTarget.slotCode.replace(/\d+$/, '')) &&
    Number(selectedTarget.slotCode.match(/\d+$/)?.[0]) <= getPalletSlotsPerLayer(selectedPallet)
    ? selectedTarget.slotCode : null;
  const targetCode = selectedPallet?.code?.trim() || selectedPallet?.name;
  const targetLabel = [selectedPallet?.name, selectedPallet?.code?.trim()].filter(Boolean).join(' · ');
  const selectedSlotItems = (selectedPallet && selectedSlotCode ? selectedPallet.slots?.[selectedSlotCode] : []) || [];
  const selectedSlotQty = getSlotQuantity(selectedSlotItems);

  const handleCreatePallet = async (
    name: string,
    code: string,
    layout: WitnessPalletLayout,
    settings: WitnessStorageSettings
  ) => {
    const nextNum = storage.pallets.length + 1;
    const newPallet: WitnessStoragePallet = {
      id: createId('WP'),
      name: name.trim() || `Palet ${nextNum}`,
      code: code.trim(),
      layers: ['A', 'B'],
      slots: {},
      layout,
      settings,
      createdAt: new Date().toISOString(),
    };
    if (!(await persist({ ...storage, pallets: [...storage.pallets, newPallet] }, `${newPallet.name} eklendi`))) return;
    setAddPalletOpen(false);
  };

  const handleAddLayer = async (palletId: string) => {
    const target = storage.pallets.find(p => p.id === palletId);
    if (!target) return;
    const nextLetter = getNextLayerLetter(target.layers);
    const nextPallets = storage.pallets.map(p =>
      p.id === palletId ? { ...p, layers: [...p.layers, nextLetter] } : p
    );
    if (!(await persist({ ...storage, pallets: nextPallets }, `${target.name} için ${nextLetter} Katı eklendi`))) return;
    setActiveLayerByPallet(prev => ({ ...prev, [palletId]: nextLetter }));
    setSelectedTarget({ palletId, slotCode: nextLetter + '1' });
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    if (deleteTarget.type === 'pallet') {
      const target = storage.pallets.find(p => p.id === deleteTarget.palletId);
      if (!target || storage.pallets.length <= 1) return;
      const hasAnyItems = Object.values(target.slots || {}).some(items => items.length > 0);
      if (hasAnyItems) {
        toast({ title: 'Dolu palet silinemez', description: 'Önce bu paletteki şahit numuneleri çıkarın veya taşıyın.', variant: 'destructive' });
        setDeleteTarget(null);
        return;
      }
      const remaining = storage.pallets.filter(p => p.id !== target.id);
      if (!(await persist({ ...storage, pallets: remaining }, `${target.name} silindi`))) return;
      if (selectedTarget?.palletId === target.id && remaining[0]) {
        setSelectedTarget({ palletId: remaining[0].id, slotCode: `${remaining[0].layers[0] || 'A'}1` });
      }
      setDeleteTarget(null);
      return;
    }

    if (deleteTarget.type === 'layer' && deleteTarget.layer) {
      const target = storage.pallets.find(p => p.id === deleteTarget.palletId);
      if (!target || target.layers.length <= 1) return;
      const layerPrefix = deleteTarget.layer;
      const hasLayerItems = Object.entries(target.slots || {}).some(
        ([code, items]) => code.replace(/\d+$/, '') === layerPrefix && items.length > 0
      );
      if (hasLayerItems) {
        toast({ title: 'Dolu kat silinemez', description: 'Önce bu kattaki şahit numuneleri çıkarın veya taşıyın.', variant: 'destructive' });
        setDeleteTarget(null);
        return;
      }
      const nextLayers = target.layers.filter(l => l !== layerPrefix);
      const nextPallets = storage.pallets.map(p => (p.id === target.id ? { ...p, layers: nextLayers } : p));
      if (!(await persist({ ...storage, pallets: nextPallets }, `${target.name} · ${layerPrefix} Katı silindi`))) return;
      const fallbackLayer = nextLayers[nextLayers.length - 1] || 'A';
      setActiveLayerByPallet(prev => ({ ...prev, [target.id]: fallbackLayer }));
      if (selectedTarget?.palletId === target.id && selectedTarget.slotCode.startsWith(layerPrefix)) {
        setSelectedTarget({ palletId: target.id, slotCode: `${fallbackLayer}1` });
      }
      setDeleteTarget(null);
    }
  };

  // Depoda halihazırda yerleştirilmiş sevkiyat lotlarını haritala (mükerrer eklemeyi engelle)
  const placedShipmentLotLocation = React.useMemo(() => indexWitnessLocations(storage.pallets), [storage.pallets]);

  const verifySource = (items: WitnessSlotItem[]) => {
    if (witnessItemsStillPresent(selectedSlotItems, items)) return true;
    toast({ title: 'Numune değişti veya taşındı. Listeyi kontrol edip tekrar seçin.', variant: 'destructive' });
    return false;
  };

  const handlePlaceItems = async (drafts: PlaceDraft[]) => {
    if (placeTarget?.palletId !== selectedPallet?.id || placeTarget?.slotCode !== selectedSlotCode) {
      toast({ title: 'Hedef konum değişti. Pencereyi kapatıp tekrar seçin.', variant: 'destructive' });
      return;
    }
    if (!selectedPallet || !selectedSlotCode || !drafts.length) return;
    // Mükerrer sevkiyat lotu kontrolü
    const validDrafts = drafts.filter(draft => {
      if (draft.sourceKey && placedShipmentLotLocation.has(draft.sourceKey)) return false;
      if (draft.shipmentId && placedShipmentLotLocation.has(`${draft.shipmentId}::${draft.lotNumber.trim().toLocaleLowerCase('tr-TR')}`)) return false;
      return true;
    });
    if (validDrafts.length !== drafts.length) {
      toast({ title: 'Seçilen lotlar zaten depoda mevcut', variant: 'destructive' });
      return;
    }
    const now = new Date().toISOString();
    const newItems: WitnessSlotItem[] = validDrafts.map(draft => {
      const placedIso = draft.placedAt || now;
      return {
        id: createId('WSI'),
        lotNumber: draft.lotNumber.trim(),
        productName: draft.productName.trim(),
        workOrderNumber: draft.workOrderNumber.trim(),
        customerName: draft.customerName.trim(),
        quantity: draft.quantity,
        placedAt: placedIso,
        placedBy: currentUser?.name || 'Kullanıcı',
        expiresAt: draft.retentionMonths > 0 ? addMonthsIso(placedIso, draft.retentionMonths) : null,
        notes: draft.notes.trim(),
        ...(draft.shipmentId ? { shipmentId: draft.shipmentId } : {}),
        ...(draft.sourceKey ? { sourceKey: draft.sourceKey } : {}),
      };
    });
    const nextPallets = storage.pallets.map(p => {
      if (p.id !== selectedPallet.id) return p;
      const existing = p.slots?.[selectedSlotCode] || [];
      return { ...p, slots: { ...(p.slots || {}), [selectedSlotCode]: [...existing, ...newItems] } };
    });
    const newLogs: WitnessCirculationLog[] = newItems.map(newItem => ({
      id: createId('WLOG'),
      type: 'in',
      timestamp: now,
      userName: currentUser?.name || 'Kullanıcı',
      palletName: selectedPallet.name,
      slotCode: selectedSlotCode,
      lotNumber: newItem.lotNumber,
      workOrderNumber: newItem.workOrderNumber,
      productName: newItem.productName,
      quantity: newItem.quantity,
      reason: newItem.notes || 'Şahit numune yerleştirildi',
    }));
    if (!(await persist(
      { ...storage, pallets: nextPallets, logs: [...newLogs, ...storage.logs] },
      `${selectedPallet.name} · ${selectedSlotCode} konumuna ${newItems.length} lot yerleştirildi`
    ))) return;
    setPlaceTarget(null);
  };

  const handleUpdateItem = async (
    item: WitnessSlotItem,
    patch: { placedAt: string; expiresAt: string | null; quantity: number; notes: string }
  ) => {
    if (!selectedPallet || !selectedSlotCode || !verifySource([item])) return;
    const nextPallets = storage.pallets.map(p => {
      if (p.id !== selectedPallet.id) return p;
      const updated = (p.slots?.[selectedSlotCode] || []).map(row =>
        row.id === item.id ? { ...row, ...patch } : row
      );
      return { ...p, slots: { ...(p.slots || {}), [selectedSlotCode]: updated } };
    });
    if (!(await persist({ ...storage, pallets: nextPallets }, `${item.lotNumber} bilgileri güncellendi`))) return;
    setEditItem(null);
  };

  const handleCheckoutItems = async (itemsToRemove: WitnessSlotItem[], reason: string) => {
    if (!selectedPallet || !selectedSlotCode || !itemsToRemove.length) return;
    if (!verifySource(itemsToRemove)) return;
    const removeIds = new Set(itemsToRemove.map(i => i.id));
    const now = new Date().toISOString();
    const nextPallets = storage.pallets.map(p => {
      if (p.id !== selectedPallet.id) return p;
      const remaining = (p.slots?.[selectedSlotCode] || []).filter(i => !removeIds.has(i.id));
      const nextSlots = { ...(p.slots || {}) };
      if (remaining.length > 0) nextSlots[selectedSlotCode] = remaining;
      else delete nextSlots[selectedSlotCode];
      return { ...p, slots: nextSlots };
    });
    const newLogs: WitnessCirculationLog[] = itemsToRemove.map(item => ({
      id: createId('WLOG'),
      type: 'out',
      timestamp: now,
      userName: currentUser?.name || 'Kullanıcı',
      palletName: selectedPallet.name,
      slotCode: selectedSlotCode,
      lotNumber: item.lotNumber,
      workOrderNumber: item.workOrderNumber,
      productName: item.productName,
      quantity: item.quantity,
      reason: reason.trim() || 'Sirkülasyon çıkışı',
    }));
    const title = itemsToRemove.length === 1
      ? `${itemsToRemove[0].lotNumber} çıkışı kaydedildi`
      : `${itemsToRemove.length} numunenin toplu çıkışı kaydedildi`;
    if (!(await persist({ ...storage, pallets: nextPallets, logs: [...newLogs, ...storage.logs] }, title))) return;
    setCheckoutItems([]);
  };

  const handleMoveItems = async (itemsToMove: WitnessSlotItem[], toPalletId: string, toSlotCode: string) => {
    if (!selectedPallet || !selectedSlotCode || !itemsToMove.length) return;
    if (toPalletId === selectedPallet.id && toSlotCode === selectedSlotCode) return;
    const toPallet = storage.pallets.find(p => p.id === toPalletId);
    if (!verifySource(itemsToMove)) return;
    if (!toPallet || !validWitnessSlot(toPallet, toSlotCode)) {
      toast({ title: 'Hedef konum değişti. Tekrar seçin.', variant: 'destructive' });
      return;
    }
    const moveIds = new Set(itemsToMove.map(i => i.id));
    const now = new Date().toISOString();
    const nextPallets = storage.pallets.map(p => {
      const nextSlots = { ...(p.slots || {}) };
      if (p.id === selectedPallet.id) {
        const remaining = (nextSlots[selectedSlotCode] || []).filter(i => !moveIds.has(i.id));
        if (remaining.length > 0) nextSlots[selectedSlotCode] = remaining;
        else delete nextSlots[selectedSlotCode];
      }
      if (p.id === toPalletId) {
        nextSlots[toSlotCode] = [...(nextSlots[toSlotCode] || []), ...itemsToMove];
      }
      return { ...p, slots: nextSlots };
    });
    const newLogs: WitnessCirculationLog[] = itemsToMove.map(item => ({
      id: createId('WLOG'),
      type: 'move',
      timestamp: now,
      userName: currentUser?.name || 'Kullanıcı',
      palletName: selectedPallet.name,
      slotCode: selectedSlotCode,
      toPalletName: toPallet.name,
      toSlotCode,
      lotNumber: item.lotNumber,
      workOrderNumber: item.workOrderNumber,
      productName: item.productName,
      quantity: item.quantity,
      reason: `${selectedPallet.name} ${selectedSlotCode} → ${toPallet.name} ${toSlotCode}`,
    }));
    const title = itemsToMove.length === 1
      ? `${toPallet.name} · ${toSlotCode} konumuna taşındı`
      : `${itemsToMove.length} lot ${toPallet.name} · ${toSlotCode} konumuna toplu taşındı`;
    if (!(await persist({ ...storage, pallets: nextPallets, logs: [...newLogs, ...storage.logs] }, title))) return;
    const targetLayer = toSlotCode.replace(/\d+$/, '') || 'A';
    setActiveLayerByPallet(prev => ({ ...prev, [toPalletId]: targetLayer }));
    setSelectedTarget({ palletId: toPalletId, slotCode: toSlotCode });
    setMoveItems([]);
  };

  if (!canView) {
    return (
      <Card className="mx-auto mt-10 max-w-xl">
        <CardContent className="p-8 text-center">
          <h1 className="text-xl font-bold">Şahit Numune Deposu sayfasına erişim yok</h1>
          <p className="mt-2 text-sm text-muted-foreground">Bu sayfayı görüntülemek için Yetki Yönetimi üzerinden “Şahit Numune Deposunu Görüntüle” yetkisi gerekir.</p>
        </CardContent>
      </Card>
    );
  }

  if (loadError) return <p role="alert" className="p-6">Depo yüklenemedi. Sayfayı yenileyin.</p>;
  if (!loaded) {
    return <div className="flex min-h-[55vh] items-center justify-center"><Loader2 className="h-8 w-8 animate-spin text-primary" /></div>;
  }

  return (
    <div className="space-y-4">
      {/* Üst Başlık, Özet Rozetler ve Kontroller (Kompakt Tek Bar) */}
      <div className="flex flex-col gap-3 rounded-xl border bg-card px-4 py-3 shadow-sm xl:flex-row xl:items-center xl:justify-between">
        <div className="flex flex-wrap items-center gap-3">
          <Button variant="ghost" size="icon" className="h-8 w-8" asChild title="Sevkiyatlara Dön">
            <Link href="/shipments"><ArrowLeft className="h-4 w-4" /></Link>
          </Button>
          <h1 className="text-lg font-bold tracking-tight sm:text-xl">Şahit Numune Deposu</h1>
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-200/80 bg-emerald-50 px-2 py-1 text-xs text-emerald-800 dark:border-emerald-900 dark:bg-emerald-950/40 dark:text-emerald-300">
              <ShieldCheck className="h-3.5 w-3.5" />Numune: <strong className="tabular-nums">{stats.totalQuantity.toLocaleString('tr-TR')}</strong>
            </span>
            {stats.expiringSlots > 0 && (
              <span className="inline-flex items-center gap-1.5 rounded-lg border border-amber-300 bg-amber-50 px-2 py-1 text-xs font-semibold text-amber-900 dark:border-amber-900 dark:bg-amber-950/40 dark:text-amber-300">
                <AlertTriangle className="h-3.5 w-3.5" />Süresi Yaklaşan: <strong className="tabular-nums">{stats.expiringSlots}</strong>
              </span>
            )}
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <div className="relative w-full sm:w-[250px]">
            <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" />
            <Input
              value={searchQuery}
              onChange={e => setSearchQuery(e.target.value)}
              placeholder="Lot, İş Emri veya A3 ara..."
              className="h-8 pl-8 pr-7 font-mono text-xs"
            />
            {searchQuery && (
              <Button type="button" variant="ghost" size="icon" className="absolute right-0.5 top-1/2 h-7 w-7 -translate-y-1/2" onClick={() => setSearchQuery('')}>
                <X className="h-3.5 w-3.5" />
              </Button>
            )}
          </div>
          {(currentUser?.role === 'Admin' || hasPermission('view_witness_qr_scanner')) && (
            <Button size="sm" variant="outline" className="h-8 text-xs" asChild>
              <Link href="/shipments/sahit-numune/tara">
                <ScanLine className="mr-1.5 h-3.5 w-3.5" />QR Tara
              </Link>
            </Button>
          )}
          <Button size="sm" variant="outline" className="h-8 text-xs" onClick={() => setHistoryOpen(true)}>
            <History className="mr-1.5 h-3.5 w-3.5" />Sirkülasyon ({storage.logs.length})
          </Button>
          {canManage && (
            <Button size="sm" className="h-8 text-xs" disabled={saving} onClick={() => setAddPalletOpen(true)}>
              <Plus className="mr-1.5 h-3.5 w-3.5" />Palet Ekle
            </Button>
          )}
        </div>
      </div>

      {/* Arama Sonucu Hızlı Atlama Şeridi */}
      {normalizedQuery && (
        <div className="flex flex-wrap items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50/60 px-3 py-2 text-xs dark:border-emerald-900/50 dark:bg-emerald-950/20">
          <span className="font-semibold text-emerald-900 dark:text-emerald-300">Arama Sonucu ({searchMatches.length}):</span>
          {searchMatches.length === 0 ? (
            <span className="text-muted-foreground">Eşleşen şahit numune bulunamadı.</span>
          ) : (
            searchMatches.slice(0, 10).map(match => (
              <button
                key={`${match.pallet.id}-${match.slotCode}`}
                type="button"
                onClick={() => {
                  setActiveLayerByPallet(prev => ({ ...prev, [match.pallet.id]: match.layer }));
                  setSelectedTarget({ palletId: match.pallet.id, slotCode: match.slotCode });
                }}
                className="inline-flex items-center gap-1.5 rounded-full border border-emerald-400 bg-background px-2.5 py-0.5 font-mono text-[11px] font-semibold text-emerald-800 hover:bg-emerald-100"
              >
                {match.pallet.name} · {match.pallet.code} · {match.slotCode} ({match.items.length ? match.items.map(i => i.lotNumber).join(', ') : 'Boş'})
              </button>
            ))
          )}
        </div>
      )}

      <div className="grid min-w-0 items-start gap-3 lg:grid-cols-[190px_minmax(0,1fr)_246px] 2xl:grid-cols-[230px_minmax(0,1fr)_288px]">
        <aside className="min-w-0 rounded-xl border bg-card p-2 shadow-sm">
          <div className="flex items-center justify-between px-2 py-2 text-sm font-semibold">Paletler <span className="text-muted-foreground">{storage.pallets.length}</span></div>
          <div className="flex gap-2 overflow-auto lg:max-h-[65vh] lg:flex-col">
            {storage.pallets.map((p, index) => {
              const active = selectedPallet?.id === p.id;
              const capacity = buildWitnessPalletGeometry(getEffectivePalletLayout(p)).slots.length * p.layers.length;
              const used = Object.values(p.slots || {}).filter(items => items.length).length;
              return <div key={p.id}
                className={cn('flex w-52 items-center shrink-0 rounded-lg border transition-colors lg:w-full',
                  active ? 'border-slate-500 bg-slate-100 dark:bg-slate-800' : 'border-transparent hover:bg-muted')}>
              <button type="button" aria-pressed={active} className="min-w-0 flex-1 p-2.5 text-left"
                onClick={() => {
                  if (active) return;
                  const layer = getActiveLayer(p);
                  setSelectedTarget({palletId:p.id, slotCode: (p.layers.includes(layer) ? layer : p.layers[0] || 'A') + '1'});
                }}>
                <span className="flex items-center justify-between gap-2 text-xs text-muted-foreground">
                  <span className="break-all">{p.name}</span><span>{used}/{capacity}</span>
                </span>
                <span className="mt-1 block break-all font-mono text-lg font-bold">{p.code?.trim() || p.name}</span>
                <span className="mt-2 block h-1 overflow-hidden rounded bg-slate-200"><span className="block h-full bg-slate-600" style={{width: Math.min(100,100*used/(capacity||1))+'%'}} /></span>
              </button>
              {canManage && storage.pallets.length > 1 && (
                <div className="flex pr-1 lg:flex-col">
                  {([-1, 1] as const).map(offset => {
                    const Icon = offset === -1 ? ArrowUp : ArrowDown;
                    const label = `${p.name}: ${offset === -1 ? 'Önceki sıraya' : 'Sonraki sıraya'} taşı`;
                    return <Button key={offset} type="button" size="icon" variant="ghost"
                      className="h-9 w-9 text-slate-600 disabled:opacity-20 dark:text-slate-300 lg:h-8 lg:w-8"
                      title={label} aria-label={label} disabled={saving || !storage.pallets[index + offset]}
                      onClick={() => reorderPallet(index, offset)}>
                      <Icon className="h-4 w-4 -rotate-90 lg:rotate-0" />
                    </Button>;
                  })}
                </div>
              )}
              </div>;
            })}
          </div>
        </aside>
        {storage.pallets.filter(p => p.id === selectedPallet?.id).map(pallet => {
          const activeLayer = selectedSlotCode?.replace(/\d+$/, '') || pallet.layers[0] || 'A';
          const palletSettings = getEffectivePalletSettings(pallet, storage.settings);
          const palletLayout = getEffectivePalletLayout(pallet);
          const palletSlots = buildWitnessPalletGeometry(palletLayout).slots;
          const layerOccupied = palletSlots.filter(s => (pallet.slots?.[`${activeLayer}${s.slotNumber}`]?.length || 0) > 0).length;
          const isPalletEmpty = !Object.values(pallet.slots || {}).some(items => items.length > 0);
          const canDeletePallet = canManage && storage.pallets.length > 1 && isPalletEmpty;
          const canDeleteLayer = canManage && pallet.layers.length > 1 && layerOccupied === 0;
          const matchedSet = new Set(searchMatches.filter(m => m.pallet.id === pallet.id && m.layer === activeLayer).map(m => m.slotCode));

          return (
            <Card key={pallet.id} className="min-w-0 overflow-hidden shadow-sm">
              <CardHeader className="border-b bg-muted/20 px-4 py-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <CardTitle className="w-full break-words text-xl font-bold tracking-tight">{targetLabel}</CardTitle>
                    <Badge variant="secondary" className="text-[11px] tabular-nums">{layerOccupied}/{palletSlots.length} dolu</Badge>
                    <Badge variant="outline" className="text-[10px] tabular-nums text-muted-foreground" title={`Sol/Sağ: ${palletLayout.sideBoxCount}, Ön/Arka: ${palletLayout.frontBoxCount}`}>
                      Yan {palletLayout.sideBoxCount} · Ön {palletLayout.frontBoxCount}
                    </Badge>
                    <Badge variant="outline" className="text-[10px] tabular-nums text-muted-foreground">{palletSettings.boxCapacity.toLocaleString('tr-TR')} ad/koli</Badge>
                    {layerOccupied > 0 && (
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        className="h-7 px-2 text-[11px]"
                        onClick={() => {
                          const occupiedTargets: WitnessBoxLabelTarget[] = palletSlots
                            .map(s => {
                              const code = `${activeLayer}${s.slotNumber}`;
                              const items = pallet.slots?.[code] || [];
                              return { pallet, slotCode: code, items };
                            })
                            .filter(t => t.items.length > 0);
                          if (occupiedTargets.length) setLabelTargets(occupiedTargets);
                        }}
                        title={`${activeLayer} katındaki tüm dolu kolilerin etiketlerini yazdır`}
                      >
                        <Printer className="mr-1 h-3 w-3" />Etiketler ({layerOccupied})
                      </Button>
                    )}
                    {canManage && (
                      <Button
                        type="button"
                        size="icon"
                        variant="ghost"
                        className="h-7 w-7 text-muted-foreground hover:text-foreground"
                        disabled={saving}
                        onClick={() => setSettingsPallet(pallet)}
                        title="Palet tasarımı ve depo ayarları"
                      >
                        <Settings2 className="h-3.5 w-3.5" />
                      </Button>
                    )}
                    {canDeletePallet && (
                      <Button
                        type="button"
                        size="sm"
                        variant="ghost"
                        className="h-7 px-2 text-xs text-destructive hover:bg-destructive/10 hover:text-destructive"
                        disabled={saving}
                        onClick={() => setDeleteTarget({ type: 'pallet', palletId: pallet.id, palletName: pallet.name })}
                        title="Boş paleti sil"
                      >
                        <Trash2 className="mr-1 h-3.5 w-3.5" />Sil
                      </Button>
                    )}
                  </div>
                  <div className="flex flex-wrap items-center gap-1">
                    {pallet.layers.map(layer => (
                      <Button
                        key={layer}
                        type="button"
                        size="sm"
                        variant={activeLayer === layer ? 'default' : 'outline'}
                        className="h-7 px-2.5 text-xs"
                        onClick={() => {
                          if (layer === activeLayer) return;
                          setActiveLayerByPallet(prev => ({ ...prev, [pallet.id]: layer }));
                          setSelectedTarget({ palletId:pallet.id, slotCode:layer+'1' });
                        }}
                      >
                        {layer} Katı
                      </Button>
                    ))}
                    {canManage && (
                      <Button
                        type="button"
                        size="sm"
                        variant="ghost"
                        className="h-7 px-2 text-xs"
                        disabled={saving}
                        onClick={() => handleAddLayer(pallet.id)}
                        title="Yeni kat ekle"
                      >
                        <Plus className="mr-1 h-3 w-3" />Kat
                      </Button>
                    )}
                    {canDeleteLayer && (
                      <Button
                        type="button"
                        size="sm"
                        variant="ghost"
                        className="h-7 px-2 text-xs text-destructive hover:text-destructive"
                        disabled={saving}
                        onClick={() => setDeleteTarget({ type: 'layer', palletId: pallet.id, palletName: pallet.name, layer: activeLayer })}
                        title={`${activeLayer} Katını sil`}
                      >
                        <Trash2 className="mr-1 h-3 w-3" />{activeLayer} Sil
                      </Button>
                    )}
                  </div>
                </div>
              </CardHeader>
              <CardContent className="space-y-3 p-3">
                <IsometricWitnessPallet
                  pallet={pallet}
                  layer={activeLayer}
                  settings={palletSettings}
                  selectedSlotCode={selectedTarget?.palletId === pallet.id ? selectedTarget.slotCode : null}
                  matchedSlotCodes={matchedSet}
                  onSelectSlot={slotCode => setSelectedTarget({ palletId: pallet.id, slotCode })}
                />

                {/* Hızlı Konum Seçici */}
                <div className="grid grid-cols-[repeat(auto-fill,minmax(36px,1fr))] gap-1">
                  {palletSlots.map(slot => {
                    const code = `${activeLayer}${slot.slotNumber}`;
                    const items = pallet.slots?.[code] || [];
                    const isOccupied = items.length > 0;
                    const isSelected = selectedTarget?.palletId === pallet.id && selectedTarget.slotCode === code;
                    const isMatched = matchedSet.has(code);
                    const expiry = getSlotExpiryStatus(items, palletSettings.warningDaysBeforeExpiry);
                    return (
                      <button
                        key={code}
                        type="button"
                        onClick={() => setSelectedTarget({ palletId: pallet.id, slotCode: code })}
                        className={cn(
                          'h-7 rounded border font-mono text-[10px] font-semibold transition touch-manipulation',
                          isMatched
                            ? 'border-emerald-500 bg-emerald-500 text-white ring-2 ring-emerald-400/50'
                            : isSelected
                              ? 'border-primary bg-primary text-primary-foreground ring-2 ring-primary/30'
                              : expiry === 'expired'
                                ? 'border-red-400 bg-red-100 text-red-900'
                                : expiry === 'warning'
                                  ? 'border-amber-400 bg-amber-100 text-amber-900'
                                  : isOccupied
                                    ? 'border-blue-300 bg-blue-50 text-blue-900 hover:bg-blue-100'
                                    : 'border-dashed bg-muted/30 text-muted-foreground hover:bg-muted'
                        )}
                      >
                        {code}
                      </button>
                    );
                  })}
                </div>
              </CardContent>
            </Card>
          );
        })}
        {selectedPallet && selectedSlotCode && (
        <Card className="min-w-0 overflow-hidden shadow-sm">
          <CardHeader className="space-y-3 p-4">
            <div className="border-b pb-3">
              <div className="text-xs font-medium text-muted-foreground">Hedef palet · {selectedPallet.name}</div>
              <div className="mt-1 break-words font-mono text-xl font-bold">{targetCode} → {selectedSlotCode}</div>
            </div>
            <div className="flex items-center justify-between text-sm"><span>Lot</span><strong>{selectedSlotItems.length}</strong></div>
            <div className="flex items-start justify-between gap-2 text-sm"><span className="shrink-0">İş emri</span><strong className="break-all text-right">{Array.from(new Set(selectedSlotItems.map(i => i.workOrderNumber).filter(Boolean))).join(', ') || '—'}</strong></div>
            <div className="flex flex-col gap-3">
              <div className="flex flex-wrap items-center gap-2">
                <span className="rounded-md bg-background px-2 py-0.5 font-mono text-xs tabular-nums ring-1 ring-border">
                  {selectedSlotQty.toLocaleString('tr-TR')} / {selectedPalletSettings.boxCapacity.toLocaleString('tr-TR')} adet
                </span>
                {selectedSlotQty > selectedPalletSettings.boxCapacity && (
                  <Badge variant="destructive" className="text-[11px]">Koli kapasitesi aşıldı</Badge>
                )}
              </div>
              <div className="flex flex-col gap-2">
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() => setLabelTargets([{ pallet: selectedPallet, slotCode: selectedSlotCode, items: selectedSlotItems }])}
                >
                  <Printer className="mr-1.5 h-4 w-4" />Koli Etiketi Yazdır
                </Button>
                {canManage && selectedSlotItems.length > 0 && (
                  <>
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      onClick={() => setMoveItems(selectedSlotItems)}
                    >
                      <ArrowLeftRight className="mr-1.5 h-4 w-4" />Koliyi Taşı ({selectedSlotItems.length})
                    </Button>
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      className="text-destructive hover:text-destructive"
                      onClick={() => setCheckoutItems(selectedSlotItems)}
                    >
                      <LogOut className="mr-1.5 h-4 w-4" />Toplu Çıkış ({selectedSlotItems.length})
                    </Button>
                  </>
                )}
                {canManage && (
                  <Button className="order-first h-auto whitespace-normal break-all py-2" size="sm" onClick={() => {
                    setPlaceTarget(selectedTarget);
                    setShipmentsRequested(true);
                  }}>
                    <PackagePlus className="mr-1.5 h-4 w-4" /><span>Numune Yerleştir<br />{targetCode} → {selectedSlotCode}</span>
                  </Button>
                )}
              </div>
            </div>
            <div className="mt-2.5 flex items-center gap-2">
              <Progress
                value={Math.min(100, selectedPalletSettings.boxCapacity > 0 ? (selectedSlotQty / selectedPalletSettings.boxCapacity) * 100 : 0)}
                className="h-2 flex-1"
              />
              <span className="shrink-0 font-mono text-[11px] font-semibold tabular-nums text-muted-foreground">
                %{selectedPalletSettings.boxCapacity > 0 ? Math.round((selectedSlotQty / selectedPalletSettings.boxCapacity) * 100) : 0}
              </span>
            </div>
          </CardHeader>
        </Card>)}
      </div>
      {selectedPallet && selectedSlotCode && (
        <Card className="min-w-0 overflow-hidden shadow-sm">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b px-4 py-3">
            <h2 className="font-semibold">Koli İçeriği <span className="ml-2 font-mono text-sm text-muted-foreground">{targetCode} · {selectedSlotCode}</span></h2>
            <Input aria-label="Koli içinde lot ara" placeholder="Lot no ara…" className="h-8 w-full sm:w-44" value={lotFilter} onChange={e=>setLotFilter(e.target.value)} />
          </div>
          <CardContent className="p-3">
            {selectedSlotItems.length === 0 ? (
              <div className="rounded-xl border border-dashed bg-muted/20 p-6 text-center text-sm text-muted-foreground">
                <strong>{selectedPallet.name} · {selectedSlotCode}</strong> konumu şu an boş. Numune eklemek için yukarıdaki <strong>Numune Yerleştir</strong> butonuna tıklayın.
              </div>
            ) : (
              <div className="overflow-x-auto rounded-xl border">
                <table className="w-full text-left text-xs">
                  <thead className="border-b bg-muted/40 text-[11px] text-muted-foreground">
                    <tr>
                      <th className="px-3 py-2 font-semibold">Lot No</th>
                      <th className="px-3 py-2 font-semibold">İş Emri</th>
                      <th className="px-3 py-2 font-semibold">Ürün / Müşteri</th>
                      <th className="px-3 py-2 text-right font-semibold">Adet</th>
                      <th className="px-3 py-2 font-semibold">Giriş Tarihi</th>
                      <th className="px-3 py-2 font-semibold">Saklama Bitiş</th>
                      <th className="px-3 py-2 text-right font-semibold">Sirkülasyon</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y">
                    {selectedSlotItems.filter(item => (item.lotNumber || '').toLowerCase().includes(lotFilter.trim().toLowerCase())).map(item => {
                      const expiry = getSlotExpiryStatus([item], selectedPalletSettings.warningDaysBeforeExpiry);
                      const isRowMatched = Boolean(normalizedQuery) && [item.lotNumber, item.workOrderNumber, item.productName, item.customerName, item.notes]
                        .some(v => (v || '').toLocaleLowerCase('tr-TR').includes(normalizedQuery));
                      return (
                        <tr key={item.id} className={cn('hover:bg-muted/20', isRowMatched && 'bg-emerald-50/80 dark:bg-emerald-950/30')}>
                          <td className="px-3 py-2 font-mono font-semibold text-primary">
                            <div className="flex items-center gap-1.5">
                              <span>{item.lotNumber}</span>
                              {item.sourceKey?.startsWith('gkk:') && (
                                <Badge variant="outline" className="h-4 border-purple-300 bg-purple-50 px-1 text-[9px] font-semibold text-purple-800">GKK</Badge>
                              )}
                            </div>
                          </td>
                          <td className="px-3 py-2 font-mono">{item.workOrderNumber || '—'}</td>
                          <td className="px-3 py-2">
                            <div className="font-medium">{item.productName}</div>
                            <div className="text-[11px] text-muted-foreground">{item.customerName || '—'}{item.notes ? ` · ${item.notes}` : ''}</div>
                          </td>
                          <td className="px-3 py-2 text-right font-semibold tabular-nums">{item.quantity.toLocaleString('tr-TR')}</td>
                          <td className="px-3 py-2 tabular-nums text-muted-foreground">{new Date(item.placedAt).toLocaleDateString('tr-TR')}</td>
                          <td className="px-3 py-2 tabular-nums">
                            {item.expiresAt ? (
                              <Badge className={cn('text-[10px]', expiry === 'expired' ? 'bg-red-100 text-red-800 hover:bg-red-100' : expiry === 'warning' ? 'bg-amber-100 text-amber-900 hover:bg-amber-100' : 'bg-emerald-100 text-emerald-800 hover:bg-emerald-100')}>
                                {new Date(item.expiresAt).toLocaleDateString('tr-TR')}
                              </Badge>
                            ) : '—'}
                          </td>
                          <td className="px-3 py-2 text-right">
                            {canManage && (
                              <div className="inline-flex gap-1">
                                <Button size="icon" variant="ghost" className="h-7 w-7" title="Tarih ve bilgileri düzenle" onClick={() => setEditItem(item)}>
                                  <Pencil className="h-3.5 w-3.5" />
                                </Button>
                                <Button size="sm" variant="outline" className="h-7 px-2 text-[11px]" onClick={() => setMoveItems([item])}>
                                  <ArrowLeftRight className="mr-1 h-3 w-3" />Taşı
                                </Button>
                                <Button size="sm" variant="destructive" className="h-7 px-2 text-[11px]" onClick={() => setCheckoutItems([item])}>
                                  <LogOut className="mr-1 h-3 w-3" />Çıkış
                                </Button>
                              </div>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </CardContent>
        </Card>
      )}

      {/* Palet Tasarımı ve Ayarları Modalı (Düzenle) */}
      <PalletSettingsDialog
        mode="edit"
        pallet={settingsPallet}
        fallbackSettings={storage.settings}
        open={!!settingsPallet}
        onOpenChange={open => !open && setSettingsPallet(null)}
        saving={saving}
        onSave={async (name, code, nextLayout, nextSettings) => {
          if (!settingsPallet) return;
          const current = storage.pallets.find(p => p.id === settingsPallet.id);
          if (!current || JSON.stringify(current) !== JSON.stringify(settingsPallet)) {
            toast({ title: 'Palet değişti. Ayarları tekrar açın.', variant: 'destructive' });
            return;
          }
          const nextPallets = storage.pallets.map(p =>
            p.id === settingsPallet.id
              ? { ...p, name: name.trim() || p.name, code: code.trim(), layout: nextLayout, settings: nextSettings }
              : p
          );
          if (!(await persist({ ...storage, pallets: nextPallets }, `${name.trim() || settingsPallet.name} tasarımı ve ayarları kaydedildi`))) return;
          setSettingsPallet(null);
        }}
      />

      {/* Yeni Palet Tasarla Modalı */}
      <PalletSettingsDialog
        mode="create"
        pallet={null}
        nextPalletNumber={storage.pallets.length + 1}
        fallbackSettings={storage.settings}
        open={addPalletOpen}
        onOpenChange={setAddPalletOpen}
        saving={saving}
        onSave={handleCreatePallet}
      />

      {/* Numune Yerleştir Modalı */}
      <PlaceSampleDialog
        open={placeOpen}
        onOpenChange={open => { if (!open && !saving) setPlaceTarget(null); }}
        palletName={targetLabel}
        slotCode={selectedSlotCode || ''}
        currentSlotQty={selectedSlotQty}
        settings={selectedPalletSettings}
        shipments={shipments}
        placedShipmentLotLocation={placedShipmentLotLocation}
        saving={saving}
        onSave={handlePlaceItems}
      />

      {/* Numune Tarih & Bilgi Düzenle Modalı */}
      <EditSampleDialog
        open={!!editItem}
        onOpenChange={open => !open && setEditItem(null)}
        item={editItem}
        defaultRetentionMonths={selectedPalletSettings.retentionMonths}
        saving={saving}
        onSave={async patch => {
          if (editItem) await handleUpdateItem(editItem, patch);
        }}
      />

      {/* Başka Göze Taşı Modalı (Tekli veya Toplu Koli) */}
      <MoveSampleDialog
        open={moveItems.length > 0}
        onOpenChange={open => !open && setMoveItems([])}
        items={moveItems}
        pallets={storage.pallets}
        currentPalletId={selectedPallet?.id || ''}
        currentSlotCode={selectedSlotCode || ''}
        saving={saving}
        onConfirm={async (toPalletId, toSlotCode) => {
          if (moveItems.length > 0) await handleMoveItems(moveItems, toPalletId, toSlotCode);
        }}
      />

      {/* Koli Tanıtım Etiketi Önizleme ve Yazdırma Modalı */}
      <WitnessBoxLabelDialog
        open={labelTargets.length > 0}
        onOpenChange={open => !open && setLabelTargets([])}
        targets={labelTargets}
      />

      {/* Sirkülasyon Çıkış Modalı (Tekli veya Toplu) */}
      <CheckoutSampleDialog
        open={checkoutItems.length > 0}
        onOpenChange={open => !open && setCheckoutItems([])}
        items={checkoutItems}
        saving={saving}
        onConfirm={async reason => {
          if (checkoutItems.length > 0) await handleCheckoutItems(checkoutItems, reason);
        }}
      />

      {/* Sirkülasyon Geçmişi Modalı */}
      <Dialog open={historyOpen} onOpenChange={setHistoryOpen}>
        <DialogContent className="flex max-h-[85dvh] max-w-3xl flex-col">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2"><History className="h-5 w-5" />Şahit Numune Sirkülasyon Geçmişi</DialogTitle>
            <DialogDescription>Tüm giriş, taşıma ve çıkış hareketleri kronolojik olarak kaydedilir.</DialogDescription>
          </DialogHeader>
          <div className="min-h-0 flex-1 overflow-y-auto rounded-lg border">
            {storage.logs.length === 0 ? (
              <p className="p-8 text-center text-sm text-muted-foreground">Henüz sirkülasyon hareketi bulunmuyor.</p>
            ) : (
              <div className="divide-y text-xs">
                {storage.logs.map(log => (
                  <div key={log.id} className="flex flex-col gap-1 px-3.5 py-2.5 sm:flex-row sm:items-center sm:justify-between">
                    <div className="space-y-0.5">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <Badge className={cn('h-5 px-1.5 text-[10px]', log.type === 'in' ? 'bg-emerald-100 text-emerald-800' : log.type === 'out' ? 'bg-red-100 text-red-800' : 'bg-blue-100 text-blue-800')}>
                          {log.type === 'in' ? 'Giriş' : log.type === 'out' ? 'Çıkış' : 'Taşıma'}
                        </Badge>
                        <span className="font-mono font-semibold">{log.lotNumber}</span>
                        <span>· {log.quantity.toLocaleString('tr-TR')} adet</span>
                        <span className="text-muted-foreground">· {log.palletName} {log.slotCode}{log.toSlotCode ? ` → ${log.toPalletName} ${log.toSlotCode}` : ''}</span>
                      </div>
                      <div className="text-[11px] text-muted-foreground">{log.productName}{log.reason ? ` — ${log.reason}` : ''}</div>
                    </div>
                    <div className="shrink-0 text-right text-[11px] text-muted-foreground">
                      <div>{log.userName}</div>
                      <div>{new Date(log.timestamp).toLocaleString('tr-TR')}</div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
          <DialogFooter><Button variant="outline" onClick={() => setHistoryOpen(false)}>Kapat</Button></DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Boş Palet / Kat Silme Onayı */}
      <Dialog open={!!deleteTarget} onOpenChange={open => { if (!open && !saving) setDeleteTarget(null); }}>
        <DialogContent className="max-w-sm">
          <DialogHeader>
            <DialogTitle>
              {deleteTarget?.type === 'pallet'
                ? `${deleteTarget.palletName} silinsin mi?`
                : `${deleteTarget?.palletName} · ${deleteTarget?.layer} Katı silinsin mi?`}
            </DialogTitle>
            <DialogDescription>
              {deleteTarget?.type === 'pallet'
                ? 'Bu boş palet depodan kaldırılacaktır.'
                : 'Bu boş kat paletten kaldırılacaktır.'}
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" disabled={saving} onClick={() => setDeleteTarget(null)}>Vazgeç</Button>
            <Button variant="destructive" disabled={saving} onClick={() => void handleConfirmDelete()}>
              {saving && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}Sil
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

function KpiBox({ icon, label, value, tone }: { icon: React.ReactNode; label: string; value: string; tone: 'slate' | 'blue' | 'emerald' | 'amber' }) {
  const styles = {
    slate: 'bg-slate-100 text-slate-700',
    blue: 'bg-blue-50 text-blue-700',
    emerald: 'bg-emerald-50 text-emerald-700',
    amber: 'bg-amber-50 text-amber-700',
  };
  return (
    <Card className="shadow-sm">
      <CardContent className="flex items-center gap-3 p-3">
        <div className={cn('flex h-9 w-9 shrink-0 items-center justify-center rounded-lg [&>svg]:h-4 [&>svg]:w-4', styles[tone])}>{icon}</div>
        <div className="min-w-0">
          <div className="truncate text-[11px] text-muted-foreground">{label}</div>
          <div className="truncate text-base font-bold tabular-nums">{value}</div>
        </div>
      </CardContent>
    </Card>
  );
}

function PalletSettingsDialog({
  mode = 'edit',
  pallet,
  nextPalletNumber = 1,
  fallbackSettings,
  open,
  onOpenChange,
  saving,
  onSave,
}: {
  mode?: 'create' | 'edit';
  pallet: WitnessStoragePallet | null;
  nextPalletNumber?: number;
  fallbackSettings: WitnessStorageSettings;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  saving: boolean;
  onSave: (name: string, code: string, layout: WitnessPalletLayout, next: WitnessStorageSettings) => Promise<void>;
}) {
  const effective = getEffectivePalletSettings(pallet, fallbackSettings);
  const [name, setName] = React.useState('');
  const [code, setCode] = React.useState('');
  const [sideBoxCount, setSideBoxCount] = React.useState(String(DEFAULT_WITNESS_PALLET_LAYOUT.sideBoxCount));
  const [frontBoxCount, setFrontBoxCount] = React.useState(String(DEFAULT_WITNESS_PALLET_LAYOUT.frontBoxCount));
  const [boxCapacity, setBoxCapacity] = React.useState(String(effective.boxCapacity));
  const [retentionMonths, setRetentionMonths] = React.useState(String(effective.retentionMonths));
  const [warningDays, setWarningDays] = React.useState(String(effective.warningDaysBeforeExpiry));

  React.useEffect(() => {
    if (!open) return;
    if (mode === 'create') {
      setName(`Palet ${nextPalletNumber}`);
      setCode('');
      setSideBoxCount(String(DEFAULT_WITNESS_PALLET_LAYOUT.sideBoxCount));
      setFrontBoxCount(String(DEFAULT_WITNESS_PALLET_LAYOUT.frontBoxCount));
      setBoxCapacity(String(fallbackSettings.boxCapacity || DEFAULT_WITNESS_STORAGE_SETTINGS.boxCapacity));
      setRetentionMonths(String(fallbackSettings.retentionMonths || DEFAULT_WITNESS_STORAGE_SETTINGS.retentionMonths));
      setWarningDays(String(fallbackSettings.warningDaysBeforeExpiry || DEFAULT_WITNESS_STORAGE_SETTINGS.warningDaysBeforeExpiry));
      return;
    }
    if (!pallet) return;
    const eff = getEffectivePalletSettings(pallet, fallbackSettings);
    const lay = getEffectivePalletLayout(pallet);
    setName(pallet.name);
    setCode(pallet.code || '');
    setSideBoxCount(String(lay.sideBoxCount));
    setFrontBoxCount(String(lay.frontBoxCount));
    setBoxCapacity(String(eff.boxCapacity || DEFAULT_WITNESS_STORAGE_SETTINGS.boxCapacity));
    setRetentionMonths(String(eff.retentionMonths || DEFAULT_WITNESS_STORAGE_SETTINGS.retentionMonths));
    setWarningDays(String(eff.warningDaysBeforeExpiry || DEFAULT_WITNESS_STORAGE_SETTINGS.warningDaysBeforeExpiry));
  }, [open, mode, pallet, nextPalletNumber, fallbackSettings]);

  const parsedSide = Math.max(2, Math.min(20, Math.floor(Number(sideBoxCount) || 2)));
  const parsedFront = Math.max(0, Math.min(10, Math.floor(Number(frontBoxCount) || 0)));
  const totalPerLayer = parsedSide * 2 + parsedFront * 2;

  const hiddenOccupiedCount = React.useMemo(() => {
    if (mode !== 'edit' || !pallet) return 0;
    let count = 0;
    for (const [slotCode, items] of Object.entries(pallet.slots || {})) {
      if (!items.length) continue;
      const num = Number(slotCode.replace(/^[A-Z]+/i, ''));
      if (Number.isFinite(num) && num > totalPerLayer) count += 1;
    }
    return count;
  }, [mode, pallet, totalPerLayer]);

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>{mode === 'create' ? 'Yeni Palet Tasarla' : `${pallet?.name} — Palet Tasarımı & Ayarları`}</DialogTitle>
          <DialogDescription>Palet adını, kodunu, ön/yan koli dizilimini ve saklama ayarlarını belirleyin.</DialogDescription>
        </DialogHeader>
        <div className="space-y-3 py-1">
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1">
              <Label className="text-xs">Palet Adı *</Label>
              <Input value={name} onChange={e => setName(e.target.value)} placeholder="Örn. 9x19 Palet 1" />
            </div>
            <div className="space-y-1">
              <Label className="text-xs">Palet Kodu / Etiketi</Label>
              <Input className="font-mono" value={code} onChange={e => setCode(e.target.value)} placeholder="İsteğe bağlı (örn. P-01)" />
            </div>
          </div>

          <div className="space-y-2.5 rounded-xl border bg-muted/20 p-3">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-semibold">Palet Koli Dizilimi (1 Kat)</span>
              <Badge variant="secondary" className="font-mono text-[11px]">{totalPerLayer} koli / kat</Badge>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1">
                <Label className="text-xs">Yan Taraflar (Sol &amp; Sağ)</Label>
                <Input
                  type="number"
                  min="2"
                  max="20"
                  value={sideBoxCount}
                  onChange={e => setSideBoxCount(e.target.value)}
                />
                <p className="text-[10px] text-muted-foreground">Her iki yanda {parsedSide}&apos;er koli</p>
              </div>
              <div className="space-y-1">
                <Label className="text-xs">Ön &amp; Arka Taraflar</Label>
                <Input
                  type="number"
                  min="0"
                  max="10"
                  value={frontBoxCount}
                  onChange={e => setFrontBoxCount(e.target.value)}
                />
                <p className="text-[10px] text-muted-foreground">Önde {parsedFront}, arkada {parsedFront} koli</p>
              </div>
            </div>
            <div className="flex items-center justify-between rounded-lg border bg-background px-3 py-1.5 text-[11px] text-muted-foreground">
              <span>Sol: <strong className="text-foreground">{parsedSide}</strong></span>
              <span>Ön: <strong className="text-foreground">{parsedFront}</strong></span>
              <span>Sağ: <strong className="text-foreground">{parsedSide}</strong></span>
              <span>Arka: <strong className="text-foreground">{parsedFront}</strong></span>
            </div>
            {hiddenOccupiedCount > 0 && (
              <p className="text-[11px] font-medium text-amber-600">
                Bu düzen {hiddenOccupiedCount} dolu konumu gizler. Önce bu konumlardaki numuneleri taşıyın.
              </p>
            )}
          </div>

          <div className="space-y-1">
            <Label className="text-xs">1 Koliye Girecek Ürün Adedi *</Label>
            <Input type="number" min="1" value={boxCapacity} onChange={e => setBoxCapacity(e.target.value)} />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1">
              <Label className="text-xs">Varsayılan Saklama Süresi (Ay)</Label>
              <Input type="number" min="1" value={retentionMonths} onChange={e => setRetentionMonths(e.target.value)} />
            </div>
            <div className="space-y-1">
              <Label className="text-xs">Süre Uyarı Eşiği (Gün)</Label>
              <Input type="number" min="1" value={warningDays} onChange={e => setWarningDays(e.target.value)} />
            </div>
          </div>
        </div>
        <DialogFooter>
          <Button variant="outline" disabled={saving} onClick={() => onOpenChange(false)}>İptal</Button>
          <Button
            disabled={saving || hiddenOccupiedCount > 0 || !name.trim() || Number(boxCapacity) < 1}
            onClick={() => onSave(
              name,
              code,
              { sideBoxCount: parsedSide, frontBoxCount: parsedFront },
              {
                ...effective,
                boxCapacity: Math.max(1, Math.floor(Number(boxCapacity) || 1000)),
                retentionMonths: Math.max(1, Math.floor(Number(retentionMonths) || 24)),
                warningDaysBeforeExpiry: Math.max(1, Math.floor(Number(warningDays) || 30)),
              }
            )}
          >
            {saving && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
            {mode === 'create' ? 'Paleti Oluştur' : 'Kaydet'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

type PlaceDraft = {
  lotNumber: string;
  productName: string;
  workOrderNumber: string;
  customerName: string;
  quantity: number;
  placedAt: string;
  retentionMonths: number;
  notes: string;
  shipmentId?: string;
  sourceKey?: string;
};

type ManualLotRow = {
  key: string;
  lotNumber: string;
  quantity: string;
};

type ShipmentPalletLotOption = {
  key: string;
  sourceKey: string;
  palletName: string;
  lotId: string;
  lotNumber: string;
  productName: string;
  defaultSampleQty: number;
  alreadyPlacedAt?: string;
};

function PlaceSampleDialog({
  open,
  onOpenChange,
  palletName,
  slotCode,
  currentSlotQty,
  settings,
  shipments,
  placedShipmentLotLocation,
  saving,
  onSave,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  palletName: string;
  slotCode: string;
  currentSlotQty: number;
  settings: WitnessStorageSettings;
  shipments: ReturnType<typeof useStore>['shipments'];
  placedShipmentLotLocation: Map<string, string>;
  saving: boolean;
  onSave: (drafts: PlaceDraft[]) => Promise<void>;
}) {
  const [mode, setMode] = React.useState<'shipment' | 'gkk' | 'manual'>('shipment');
  const [shipmentSourceTab, setShipmentSourceTab] = React.useState<'active' | 'completed'>('active');
  const [completedShipments, setCompletedShipments] = React.useState<Shipment[]>([]);
  const [completedLoaded, setCompletedLoaded] = React.useState(false);
  const [completedLoading, setCompletedLoading] = React.useState(false);
  const [completedError, setCompletedError] = React.useState(false);
  const [completedSearch, setCompletedSearch] = React.useState('');
  const [shipmentId, setShipmentId] = React.useState('');
  const [selectedKeys, setSelectedKeys] = React.useState<Set<string>>(() => new Set());
  const [qtyByKey, setQtyByKey] = React.useState<Record<string, string>>({});
  const [gkkItems, setGkkItems] = React.useState<GkkItem[]>([]);
  const [gkkLoaded, setGkkLoaded] = React.useState(false);
  const [gkkError, setGkkError] = React.useState(false);
  const [gkkLoading, setGkkLoading] = React.useState(false);
  const [gkkHasMore, setGkkHasMore] = React.useState(false);
  const gkkLastDocRef = React.useRef<QueryDocumentSnapshot | null>(null);
  const [gkkSearch, setGkkSearch] = React.useState('');
  const [onlyWithWitnessQty, setOnlyWithWitnessQty] = React.useState(false);
  const [selectedGkkIds, setSelectedGkkIds] = React.useState<Set<string>>(() => new Set());
  const [gkkQtyById, setGkkQtyById] = React.useState<Record<string, string>>({});
  const [manualRows, setManualRows] = React.useState<ManualLotRow[]>([{ key: 'm-1', lotNumber: '', quantity: '50' }]);
  const [workOrderNumber, setWorkOrderNumber] = React.useState('');
  const [productName, setProductName] = React.useState('');
  const [customerName, setCustomerName] = React.useState('');
  const [placedDate, setPlacedDate] = React.useState(() => toDateInput(new Date().toISOString()));
  const [retentionMonths, setRetentionMonths] = React.useState(String(settings.retentionMonths || 24));
  const [notes, setNotes] = React.useState('');

  const loadGkkPage = React.useCallback(async (append: boolean) => {
    setGkkLoading(true);
    try {
      const pageSize = 25;
      const q = append && gkkLastDocRef.current
        ? query(collection(db, 'gkkItems'), orderBy('acceptanceDate', 'desc'), startAfter(gkkLastDocRef.current), limit(pageSize))
        : query(collection(db, 'gkkItems'), orderBy('acceptanceDate', 'desc'), limit(pageSize));
      const snap = await getDocs(q);
      const batch = snap.docs.map(d => ({ id: d.id, ...d.data() } as GkkItem));
      gkkLastDocRef.current = snap.docs[snap.docs.length - 1] || gkkLastDocRef.current;
      setGkkHasMore(snap.docs.length === pageSize);
      setGkkItems(prev => (append ? [...prev, ...batch] : batch));
      setGkkLoaded(true);
      setGkkError(false);
    } catch {
      setGkkError(true);
    } finally {
      setGkkLoading(false);
    }
  }, []);

  const loadCompletedShipments = React.useCallback(async () => {
    setCompletedLoading(true);
    try {
      const q = query(
        collection(db, 'shipments'),
        where('status', 'in', ['Tamamlandı', 'Sevk Edildi']),
        limit(150)
      );
      const snap = await getDocs(q);
      const list = snap.docs
        .map(d => ({ id: d.id, ...d.data() } as Shipment))
        .sort((a, b) => String(b.submissionTimestamp || '').localeCompare(String(a.submissionTimestamp || '')));
      setCompletedShipments(list);
      setCompletedLoaded(true);
      setCompletedError(false);
    } catch {
      setCompletedError(true);
    } finally {
      setCompletedLoading(false);
    }
  }, []);

  React.useEffect(() => {
    if (open && mode === 'shipment' && shipmentSourceTab === 'completed' && !completedLoaded && !completedLoading && !completedError) {
      void loadCompletedShipments();
    }
  }, [open, mode, shipmentSourceTab, completedLoaded, completedLoading, completedError, loadCompletedShipments]);

  // Yalnızca kullanıcı "GKK'dan Seç" sekmesine tıkladığında ilk 25 kaydı tek seferlik (getDocs) çeker
  React.useEffect(() => {
    if (open && mode === 'gkk' && !gkkLoaded && !gkkLoading && !gkkError) {
      void loadGkkPage(false);
    }
  }, [open, mode, gkkLoaded, gkkLoading, gkkError, loadGkkPage]);

  React.useEffect(() => {
    if (!open) return;
    setMode('shipment');
    setShipmentSourceTab('active');
    setCompletedSearch('');
    setShipmentId('');
    setSelectedKeys(new Set());
    setQtyByKey({});
    setGkkSearch('');
    setSelectedGkkIds(new Set());
    setGkkQtyById({});
    setManualRows([{ key: `m-${Date.now()}`, lotNumber: '', quantity: '50' }]);
    setWorkOrderNumber('');
    setProductName('');
    setCustomerName('');
    setPlacedDate(toDateInput(new Date().toISOString()));
    setRetentionMonths(String(settings.retentionMonths || 24));
    setNotes('');
  }, [open, settings.retentionMonths]);

  const filteredCompletedShipments = React.useMemo(() => {
    const q = completedSearch.trim().toLocaleLowerCase('tr-TR');
    if (!q) return completedShipments;
    return completedShipments.filter(s => {
      const haystack = [
        s.workOrderNumber,
        s.customerName,
        s.shipmentName,
        s.productName,
        s.product,
        ...(s.lots || []).map(l => l.lotNumber),
        ...(s.pallets || []).flatMap(p => (p.allocations || []).map(a => a.lotNumber)),
      ]
        .filter(Boolean)
        .join(' ')
        .toLocaleLowerCase('tr-TR');
      return haystack.includes(q);
    });
  }, [completedShipments, completedSearch]);

  const displayedShipments = shipmentSourceTab === 'completed' ? filteredCompletedShipments : shipments;
  const selectedShipment = (shipmentSourceTab === 'completed' ? completedShipments : shipments).find(s => s.id === shipmentId);

  const palletGroups = React.useMemo(() => {
    if (!selectedShipment) return [] as Array<{ palletName: string; items: ShipmentPalletLotOption[] }>;
    const groups: Array<{ palletName: string; items: ShipmentPalletLotOption[] }> = [];
    const seenLotIds = new Set<string>();

    (selectedShipment.pallets || []).forEach((pal, pIndex) => {
      const grouped = groupPalletAllocations(pal.allocations);
      if (!grouped.length) return;
      const witnessRows = getShipmentWitnessLots(selectedShipment, pal);
      const witnessMap = new Map(witnessRows.map(w => [w.lotId, w.count]));
      const items: ShipmentPalletLotOption[] = grouped.map(item => {
        seenLotIds.add(item.lotId);
        const wCount = witnessMap.get(item.lotId);
        const sourceKey = `${selectedShipment.id}:${pal.id}:${item.lotId}`;
        const normLot = item.lotNumber.trim().toLocaleLowerCase('tr-TR');
        const normWo = (selectedShipment.workOrderNumber || '').trim().toLocaleLowerCase('tr-TR');
        const alreadyPlacedAt =
          placedShipmentLotLocation.get(sourceKey) ||
          placedShipmentLotLocation.get(`${selectedShipment.id}::${normLot}`) ||
          (normWo ? placedShipmentLotLocation.get(`wo::${normWo}::${normLot}`) : undefined);
        return {
          key: `${pal.id}:${item.lotId}`,
          sourceKey,
          palletName: pal.name || `Palet ${pIndex + 1}`,
          lotId: item.lotId,
          lotNumber: item.lotNumber,
          productName: item.productName || selectedShipment.productName || selectedShipment.product || '',
          defaultSampleQty: wCount && wCount > 0 ? wCount : 50,
          alreadyPlacedAt,
        };
      });
      groups.push({ palletName: pal.name || `Palet ${pIndex + 1}`, items });
    });

    const unallocated = (selectedShipment.lots || []).filter(lot => !seenLotIds.has(lot.id));
    if (unallocated.length > 0) {
      groups.push({
        palletName: 'Henüz Palete Yerleştirilmemiş Lotlar',
        items: unallocated.map(lot => {
          const sourceKey = `${selectedShipment.id}:pool:${lot.id}`;
          const alreadyPlacedAt =
            placedShipmentLotLocation.get(sourceKey) ||
            placedShipmentLotLocation.get(`${selectedShipment.id}::${lot.lotNumber.trim().toLocaleLowerCase('tr-TR')}`);
          return {
            key: `pool:${lot.id}`,
            sourceKey,
            palletName: 'Lot Havuzu',
            lotId: lot.id,
            lotNumber: lot.lotNumber,
            productName: lot.productName || selectedShipment.productName || selectedShipment.product || '',
            defaultSampleQty: lot.witnessSampleCount && lot.witnessSampleCount > 0 ? lot.witnessSampleCount : 50,
            alreadyPlacedAt,
          };
        }),
      });
    }
    return groups;
  }, [selectedShipment, placedShipmentLotLocation]);

  const allOptions = React.useMemo(() => palletGroups.flatMap(g => g.items), [palletGroups]);
  const selectableOptions = React.useMemo(() => allOptions.filter(o => !o.alreadyPlacedAt), [allOptions]);

  const handleSelectShipment = (id: string) => {
    setShipmentId(id);
    setSelectedKeys(new Set());
    setQtyByKey({});
  };

  const toggleOption = (option: ShipmentPalletLotOption) => {
    if (option.alreadyPlacedAt) return;
    setSelectedKeys(prev => {
      const next = new Set(prev);
      if (next.has(option.key)) next.delete(option.key);
      else next.add(option.key);
      return next;
    });
    setQtyByKey(prev => (prev[option.key] !== undefined ? prev : { ...prev, [option.key]: String(option.defaultSampleQty) }));
  };

  const toggleGroup = (items: ShipmentPalletLotOption[]) => {
    const eligible = items.filter(i => !i.alreadyPlacedAt);
    if (!eligible.length) return;
    const allChecked = eligible.every(i => selectedKeys.has(i.key));
    setSelectedKeys(prev => {
      const next = new Set(prev);
      eligible.forEach(i => {
        if (allChecked) next.delete(i.key);
        else next.add(i.key);
      });
      return next;
    });
    if (!allChecked) {
      setQtyByKey(prev => {
        const next = { ...prev };
        eligible.forEach(i => {
          if (next[i.key] === undefined) next[i.key] = String(i.defaultSampleQty);
        });
        return next;
      });
    }
  };

  const getOptionQty = (opt: ShipmentPalletLotOption) => Math.max(0, Math.floor(Number(qtyByKey[opt.key] ?? opt.defaultSampleQty) || 0));

  const selectedOptions = selectableOptions.filter(opt => selectedKeys.has(opt.key));
  const shipmentAddingQty = selectedOptions.reduce((sum, opt) => sum + getOptionQty(opt), 0);

  const validManualRows = manualRows.filter(r => r.lotNumber.trim() && Math.floor(Number(r.quantity) || 0) > 0);
  const manualAddingQty = validManualRows.reduce((sum, r) => sum + Math.floor(Number(r.quantity) || 0), 0);

  const normalizedGkkSearch = gkkSearch.trim().toLocaleLowerCase('tr-TR');
  const filteredGkkItems = React.useMemo(() => {
    return gkkItems.filter(g => {
      if (onlyWithWitnessQty && !(Number(g.witnessSampleQuantity || 0) > 0)) return false;
      if (!normalizedGkkSearch) return true;
      return [g.rawMaterialLot, g.product, g.productType, g.supplier, g.invoiceNumber, g.description]
        .some(v => (v || '').toLocaleLowerCase('tr-TR').includes(normalizedGkkSearch));
    });
  }, [gkkItems, onlyWithWitnessQty, normalizedGkkSearch]);

  const getGkkQty = (g: (typeof gkkItems)[number]) =>
    Math.max(0, Math.floor(Number(gkkQtyById[g.id] ?? (g.witnessSampleQuantity || 1)) || 0));

  const selectedGkkList = gkkItems.filter(
    g => selectedGkkIds.has(g.id) && !placedShipmentLotLocation.has(`gkk:${g.id}`)
  );
  const gkkAddingQty = selectedGkkList.reduce((sum, g) => sum + getGkkQty(g), 0);

  const toggleGkkItem = (g: (typeof gkkItems)[number]) => {
    if (placedShipmentLotLocation.has(`gkk:${g.id}`)) return;
    setSelectedGkkIds(prev => {
      const next = new Set(prev);
      if (next.has(g.id)) next.delete(g.id);
      else next.add(g.id);
      return next;
    });
    setGkkQtyById(prev => (prev[g.id] !== undefined ? prev : { ...prev, [g.id]: String(g.witnessSampleQuantity || 1) }));
  };

  const addingQty = mode === 'shipment' ? shipmentAddingQty : mode === 'gkk' ? gkkAddingQty : manualAddingQty;
  const nextTotal = currentSlotQty + addingQty;

  const canSubmit = mode === 'shipment'
    ? Boolean(selectedShipment) && selectedOptions.length > 0 && selectedOptions.every(opt => getOptionQty(opt) > 0)
    : mode === 'gkk'
      ? selectedGkkList.length > 0 && selectedGkkList.every(g => getGkkQty(g) > 0)
      : Boolean(productName.trim() && validManualRows.length > 0);

  const handleSubmit = async () => {
    const retMonths = Math.max(0, Math.floor(Number(retentionMonths) || 0));
    const placedIso = dateInputToIso(placedDate);
    if (mode === 'shipment' && selectedShipment) {
      const drafts: PlaceDraft[] = selectedOptions.map(opt => ({
        lotNumber: opt.lotNumber,
        productName: opt.productName,
        workOrderNumber: selectedShipment.workOrderNumber || '',
        customerName: selectedShipment.customerName || '',
        quantity: getOptionQty(opt),
        placedAt: placedIso,
        retentionMonths: retMonths,
        notes: notes.trim() ? `${opt.palletName} · ${notes.trim()}` : opt.palletName,
        shipmentId: selectedShipment.id,
        sourceKey: opt.sourceKey,
      }));
      await onSave(drafts);
      return;
    }
    if (mode === 'gkk') {
      const drafts: PlaceDraft[] = selectedGkkList.map(g => ({
        lotNumber: (g.rawMaterialLot || g.invoiceNumber || g.id).trim(),
        productName: [g.product, g.productType].filter(Boolean).join(' · ') || 'GKK Hammadde',
        workOrderNumber: g.invoiceNumber ? `GKK · ${g.invoiceNumber}` : 'GKK',
        customerName: g.supplier || '',
        quantity: getGkkQty(g),
        placedAt: placedIso,
        retentionMonths: retMonths,
        notes: [notes.trim(), g.description?.trim()].filter(Boolean).join(' · '),
        sourceKey: `gkk:${g.id}`,
      }));
      await onSave(drafts);
      return;
    }
    await onSave(
      validManualRows.map(row => ({
        lotNumber: row.lotNumber.trim(),
        productName,
        workOrderNumber,
        customerName,
        quantity: Math.floor(Number(row.quantity) || 0),
        placedAt: placedIso,
        retentionMonths: retMonths,
        notes,
      }))
    );
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="flex max-h-[90dvh] w-[calc(100vw-1rem)] max-w-2xl flex-col">
        <DialogHeader>
          <DialogTitle>{palletName} · {slotCode} — Numune Yerleştir</DialogTitle>
        </DialogHeader>

        <div className="grid grid-cols-3 gap-2">
          <Button type="button" size="sm" variant={mode === 'shipment' ? 'default' : 'outline'} onClick={() => setMode('shipment')}>
            Sevkiyattan Seç
          </Button>
          <Button type="button" size="sm" variant={mode === 'gkk' ? 'default' : 'outline'} onClick={() => setMode('gkk')}>
            GKK&apos;dan Seç
          </Button>
          <Button type="button" size="sm" variant={mode === 'manual' ? 'default' : 'outline'} onClick={() => setMode('manual')}>
            Elle Giriş
          </Button>
        </div>

        <div className="min-h-0 flex-1 space-y-3 overflow-y-auto pr-1">
          {mode === 'gkk' ? (
            <div className="space-y-2.5">
              <div className="flex flex-wrap items-center gap-2">
                <div className="relative min-w-[200px] flex-1">
                  <Search className="pointer-events-none absolute left-2.5 top-2.5 h-3.5 w-3.5 text-muted-foreground" />
                  <Input
                    value={gkkSearch}
                    onChange={e => setGkkSearch(e.target.value)}
                    placeholder="Hammadde lot, ürün, firma veya fatura ara..."
                    className="h-8 pl-8 text-xs"
                  />
                </div>
                <label className="flex cursor-pointer items-center gap-1.5 text-xs text-muted-foreground">
                  <input
                    type="checkbox"
                    className="h-3.5 w-3.5 accent-primary"
                    checked={onlyWithWitnessQty}
                    onChange={e => setOnlyWithWitnessQty(e.target.checked)}
                  />
                  Sadece şahit adedi girilenler
                </label>
              </div>

              <div className="flex items-center justify-between text-xs text-muted-foreground">
                <span className="font-semibold">GKK Kayıtları ({selectedGkkList.length} seçili)</span>
                <span>{filteredGkkItems.length} / {gkkItems.length} kayıt</span>
              </div>

              {gkkError && <Button variant="outline" disabled={gkkLoading} onClick={() => void loadGkkPage(gkkItems.length > 0)}>GKK kayıtları yüklenemedi · Tekrar dene</Button>}
              {gkkLoading && gkkItems.length === 0 ? (
                <div className="flex items-center justify-center gap-2 rounded-lg border py-8 text-xs text-muted-foreground">
                  <Loader2 className="h-4 w-4 animate-spin" />Son GKK kayıtları yükleniyor...
                </div>
              ) : filteredGkkItems.length === 0 ? (
                <div className="rounded-lg border border-dashed p-5 text-center text-xs text-muted-foreground">
                  {onlyWithWitnessQty
                    ? 'Şahit numune adedi girilmiş GKK kaydı bulunamadı. Tüm GKK kayıtlarını görmek için yukarıdaki filtreyi kaldırabilirsiniz.'
                    : 'Eşleşen GKK kaydı bulunamadı.'}
                </div>
              ) : (
                <div className="max-h-[260px] divide-y overflow-y-auto rounded-lg border">
                  {filteredGkkItems.map(g => {
                    const placedAtLoc = placedShipmentLotLocation.get(`gkk:${g.id}`);
                    const checked = !placedAtLoc && selectedGkkIds.has(g.id);
                    return (
                      <div
                        key={g.id}
                        className={cn(
                          'flex items-center justify-between gap-2 px-3 py-2 text-xs',
                          placedAtLoc ? 'bg-muted/30 opacity-65' : checked && 'bg-primary/5'
                        )}
                      >
                        <label className={cn('flex min-w-0 flex-1 items-start gap-2.5', placedAtLoc ? 'cursor-not-allowed' : 'cursor-pointer')}>
                          <input
                            type="checkbox"
                            className="mt-0.5 h-4 w-4 shrink-0 accent-primary"
                            checked={checked}
                            disabled={Boolean(placedAtLoc)}
                            onChange={() => toggleGkkItem(g)}
                          />
                          <div className="min-w-0">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <span className="font-mono font-semibold text-foreground">{g.rawMaterialLot || 'Lot Yok'}</span>
                              <Badge variant="outline" className="h-4 border-purple-300 bg-purple-50 px-1 text-[9px] text-purple-800">GKK</Badge>
                              {Number(g.witnessSampleQuantity || 0) > 0 && (
                                <Badge variant="outline" className="h-4 border-emerald-300 bg-emerald-50 px-1 text-[9px] text-emerald-800">
                                  Şahit: {g.witnessSampleQuantity} ad
                                </Badge>
                              )}
                              {placedAtLoc && (
                                <Badge variant="outline" className="h-4 border-amber-300 bg-amber-50 px-1 text-[9px] text-amber-800">
                                  Depoda ({placedAtLoc})
                                </Badge>
                              )}
                            </div>
                            <div className="truncate text-[11px] font-medium">
                              {[g.product, g.productType].filter(Boolean).join(' · ') || '—'}
                            </div>
                            <div className="truncate text-[10px] text-muted-foreground">
                              {g.supplier || '—'}
                              {g.invoiceNumber ? ` · Fatura: ${g.invoiceNumber}` : ''}
                              {g.acceptanceDate ? ` · ${new Date(g.acceptanceDate).toLocaleDateString('tr-TR')}` : ''}
                            </div>
                          </div>
                        </label>
                        <div className="flex shrink-0 items-center gap-1">
                          <Input
                            type="number"
                            min="1"
                            disabled={!checked}
                            className="h-7 w-20 text-right text-xs tabular-nums"
                            value={gkkQtyById[g.id] ?? String(g.witnessSampleQuantity || 1)}
                            onChange={e => setGkkQtyById(prev => ({ ...prev, [g.id]: e.target.value }))}
                          />
                          <span className="text-[10px] text-muted-foreground">ad</span>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}

              {gkkHasMore && (
                <div className="flex justify-center">
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    className="h-7 text-xs"
                    disabled={gkkLoading}
                    onClick={() => void loadGkkPage(true)}
                  >
                    {gkkLoading && <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" />}
                    Daha Eski 25 Kayıt Yükle
                  </Button>
                </div>
              )}
            </div>
          ) : mode === 'shipment' ? (
            <>
              <div className="space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <Label className="text-xs">Sevkiyat Planı Seçin *</Label>
                  <div className="inline-flex rounded-lg border bg-muted/40 p-0.5">
                    <button
                      type="button"
                      onClick={() => {
                        setShipmentSourceTab('active');
                        setShipmentId('');
                        setSelectedKeys(new Set());
                        setQtyByKey({});
                      }}
                      className={cn(
                        'rounded-md px-2.5 py-1 text-[11px] font-medium transition-colors',
                        shipmentSourceTab === 'active'
                          ? 'bg-background text-foreground shadow-sm'
                          : 'text-muted-foreground hover:text-foreground'
                      )}
                    >
                      Aktif Sevkiyatlar ({shipments.length})
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setShipmentSourceTab('completed');
                        setShipmentId('');
                        setSelectedKeys(new Set());
                        setQtyByKey({});
                      }}
                      className={cn(
                        'rounded-md px-2.5 py-1 text-[11px] font-medium transition-colors',
                        shipmentSourceTab === 'completed'
                          ? 'bg-background text-foreground shadow-sm'
                          : 'text-muted-foreground hover:text-foreground'
                      )}
                    >
                      Tamamlanan Sevkiyatlar{completedLoaded ? ` (${completedShipments.length})` : ''}
                    </button>
                  </div>
                </div>

                {shipmentSourceTab === 'completed' && (
                  <div className="relative">
                    <Search className="pointer-events-none absolute left-2.5 top-2 h-3.5 w-3.5 text-muted-foreground" />
                    <Input
                      value={completedSearch}
                      onChange={e => setCompletedSearch(e.target.value)}
                      placeholder="Tamamlanan sevkiyatlarda ara (İE, müşteri, ürün, lot)..."
                      className="h-8 pl-8 text-xs"
                    />
                  </div>
                )}

                {shipmentSourceTab === 'completed' && completedError && (
                  <Button type="button" variant="outline" size="sm" className="h-8 text-xs" onClick={() => void loadCompletedShipments()}>
                    Tamamlanan sevkiyatlar yüklenemedi · Tekrar dene
                  </Button>
                )}

                {shipmentSourceTab === 'completed' && completedLoading ? (
                  <div className="flex h-9 items-center gap-2 rounded-md border px-3 text-xs text-muted-foreground">
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    Tamamlanan sevkiyatlar yükleniyor...
                  </div>
                ) : (
                  <Select value={shipmentId} onValueChange={handleSelectShipment}>
                    <SelectTrigger className="h-9 text-xs">
                      <SelectValue
                        placeholder={
                          shipmentSourceTab === 'completed'
                            ? displayedShipments.length > 0
                              ? 'Tamamlanan sevkiyat planı seçin...'
                              : 'Eşleşen tamamlanmış sevkiyat bulunamadı'
                            : 'Aktif sevkiyat planı seçin...'
                        }
                      />
                    </SelectTrigger>
                    <SelectContent>
                      {displayedShipments.map(s => {
                        const normWo = (s.workOrderNumber || '').trim().toLocaleLowerCase('tr-TR');
                        const uniqueLots = new Set<string>();
                        let placedCount = 0;
                        (s.pallets || []).forEach(pal => {
                          groupPalletAllocations(pal.allocations).forEach(it => {
                            const normLot = it.lotNumber.trim().toLocaleLowerCase('tr-TR');
                            const key = pal.id + ':' + it.lotId;
                            if (uniqueLots.has(key)) return;
                            uniqueLots.add(key);
                            const isPlaced = Boolean(
                              placedShipmentLotLocation.get(`${s.id}:${pal.id}:${it.lotId}`) ||
                              placedShipmentLotLocation.get(`${s.id}::${normLot}`) ||
                              (normWo ? placedShipmentLotLocation.get(`wo::${normWo}::${normLot}`) : undefined)
                            );
                            if (isPlaced) placedCount += 1;
                          });
                        });
                        const totalCount = uniqueLots.size;
                        const statusTag = totalCount > 0 && placedCount === totalCount
                          ? ' · ✓ Tümü eklendi'
                          : placedCount > 0
                            ? ` · (${placedCount}/${totalCount} eklendi)`
                            : '';
                        return (
                          <SelectItem key={s.id} value={s.id}>
                            İE {s.workOrderNumber} · {s.customerName} · {s.shipmentName || s.productName || s.product || ''}{statusTag}
                          </SelectItem>
                        );
                      })}
                    </SelectContent>
                  </Select>
                )}
              </div>

              {selectedShipment && (
                <div className="space-y-2.5">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-semibold text-muted-foreground">Palet Sırasına Göre Lotlar ({selectedOptions.length} seçili)</span>
                    {selectableOptions.length > 0 && (
                      <Button
                        type="button"
                        size="sm"
                        variant="ghost"
                        className="h-7 px-2 text-xs"
                        onClick={() => toggleGroup(selectableOptions)}
                      >
                        {selectedOptions.length === selectableOptions.length ? 'Seçimi Temizle' : 'Tümünü Seç'}
                      </Button>
                    )}
                  </div>

                  {palletGroups.length === 0 ? (
                    <div className="rounded-lg border p-4 text-center text-xs text-muted-foreground">Bu sevkiyatta lot bulunmuyor.</div>
                  ) : (
                    <div className="space-y-2">
                      {palletGroups.map(group => {
                        const eligible = group.items.filter(i => !i.alreadyPlacedAt);
                        const allInGroup = eligible.length > 0 && eligible.every(i => selectedKeys.has(i.key));
                        return (
                          <div key={group.palletName} className="overflow-hidden rounded-lg border">
                            <div className="flex items-center justify-between border-b bg-muted/30 px-3 py-1.5 text-xs">
                              <div className="flex items-center gap-1.5">
                                <span className="font-semibold">{group.palletName}</span>
                                {eligible.length === 0 && group.items.length > 0 && (
                                  <Badge variant="outline" className="h-4 border-emerald-300 bg-emerald-50 px-1.5 text-[9px] font-semibold text-emerald-800">
                                    ✓ Tümü Eklendi
                                  </Badge>
                                )}
                              </div>
                              {eligible.length > 0 && (
                                <button
                                  type="button"
                                  onClick={() => toggleGroup(group.items)}
                                  className="text-[11px] font-medium text-primary hover:underline"
                                >
                                  {allInGroup ? 'Paleti Bırak' : 'Tüm Paleti Seç'}
                                </button>
                              )}
                            </div>
                            <div className="divide-y">
                              {group.items.map(opt => {
                                const disabled = Boolean(opt.alreadyPlacedAt);
                                const checked = !disabled && selectedKeys.has(opt.key);
                                return (
                                  <div key={opt.key} className={cn('flex items-center justify-between gap-2 px-3 py-1.5 text-xs', checked && 'bg-primary/5', disabled && 'bg-emerald-50/50 dark:bg-emerald-950/20')}>
                                    <label className={cn('flex min-w-0 flex-1 items-center gap-2', disabled ? 'cursor-not-allowed' : 'cursor-pointer')}>
                                      <input
                                        type="checkbox"
                                        className="h-4 w-4 accent-primary"
                                        disabled={disabled}
                                        checked={checked}
                                        onChange={() => toggleOption(opt)}
                                      />
                                      <span className={cn('font-mono font-semibold', disabled && 'text-muted-foreground line-through')}>{opt.lotNumber}</span>
                                      <span className="truncate text-[11px] text-muted-foreground">{opt.productName}</span>
                                      {disabled && (
                                        <Badge variant="outline" className="shrink-0 border-emerald-300 bg-emerald-50 text-[10px] font-semibold text-emerald-800">
                                          ✓ Eklendi ({opt.alreadyPlacedAt})
                                        </Badge>
                                      )}
                                    </label>
                                    <div className="flex shrink-0 items-center gap-1">
                                      <Input
                                        type="number"
                                        min="1"
                                        disabled={!checked || disabled}
                                        className="h-7 w-20 text-right text-xs"
                                        value={qtyByKey[opt.key] ?? String(opt.defaultSampleQty)}
                                        onChange={e => setQtyByKey(prev => ({ ...prev, [opt.key]: e.target.value }))}
                                      />
                                      <span className="text-[11px] text-muted-foreground">adet</span>
                                    </div>
                                  </div>
                                );
                              })}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              )}
            </>
          ) : (
            <div className="space-y-3">
              <div className="grid gap-3 sm:grid-cols-3">
                <div className="space-y-1"><Label className="text-xs">Ürün Adı *</Label><Input className="h-9 text-xs" value={productName} onChange={e => setProductName(e.target.value)} placeholder="Örn. 9x19mm 115 gr" /></div>
                <div className="space-y-1"><Label className="text-xs">İş Emri No</Label><Input className="h-9 font-mono text-xs" value={workOrderNumber} onChange={e => setWorkOrderNumber(e.target.value)} placeholder="Örn. 260201" /></div>
                <div className="space-y-1"><Label className="text-xs">Müşteri</Label><Input className="h-9 text-xs" value={customerName} onChange={e => setCustomerName(e.target.value)} /></div>
              </div>

              <div className="space-y-2 rounded-lg border p-3">
                <div className="flex items-center justify-between">
                  <Label className="text-xs font-semibold">Lot Listesi ({manualRows.length} satır)</Label>
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    className="h-7 px-2 text-xs"
                    onClick={() => setManualRows(prev => [...prev, { key: `m-${Date.now()}-${prev.length}`, lotNumber: '', quantity: '50' }])}
                  >
                    <Plus className="mr-1 h-3 w-3" />Lot Satırı Ekle
                  </Button>
                </div>
                <div className="space-y-1.5">
                  {manualRows.map((row, idx) => (
                    <div key={row.key} className="grid grid-cols-[1fr_100px_32px] items-center gap-2">
                      <Input
                        className="h-8 font-mono text-xs"
                        value={row.lotNumber}
                        placeholder={`${idx + 1}. Lot Numarası *`}
                        onChange={e => setManualRows(prev => prev.map(r => r.key === row.key ? { ...r, lotNumber: e.target.value } : r))}
                      />
                      <Input
                        type="number"
                        min="1"
                        className="h-8 text-right text-xs"
                        value={row.quantity}
                        placeholder="Adet"
                        onChange={e => setManualRows(prev => prev.map(r => r.key === row.key ? { ...r, quantity: e.target.value } : r))}
                      />
                      <Button
                        type="button"
                        size="icon"
                        variant="ghost"
                        className="h-8 w-8 text-muted-foreground hover:text-destructive"
                        disabled={manualRows.length <= 1}
                        onClick={() => setManualRows(prev => prev.filter(r => r.key !== row.key))}
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </Button>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}

          <div className="grid gap-3 sm:grid-cols-3">
            <div className="space-y-1"><Label className="text-xs">Giriş Tarihi</Label><Input type="date" className="h-9 text-xs" value={placedDate} onChange={e => setPlacedDate(e.target.value)} /></div>
            <div className="space-y-1"><Label className="text-xs">Saklama Süresi (Ay)</Label><Input type="number" min="0" className="h-9 text-xs" value={retentionMonths} onChange={e => setRetentionMonths(e.target.value)} /></div>
            <div className="space-y-1"><Label className="text-xs">Not (İsteğe Bağlı)</Label><Input className="h-9 text-xs" value={notes} onChange={e => setNotes(e.target.value)} placeholder="Açıklama" /></div>
          </div>
        </div>

        <div className={cn('shrink-0 rounded-lg border px-3 py-2 text-xs', nextTotal > settings.boxCapacity ? 'border-amber-300 bg-amber-50 text-amber-900' : 'bg-muted/30 text-muted-foreground')}>
          Koli doluluk: <strong>{nextTotal.toLocaleString('tr-TR')} / {settings.boxCapacity.toLocaleString('tr-TR')} adet</strong>
          {addingQty > 0 && ` (+${addingQty.toLocaleString('tr-TR')} adet)`}
          {nextTotal > settings.boxCapacity && ' — Belirlenen koli kapasitesi aşılıyor'}
        </div>

        <DialogFooter>
          <Button variant="outline" disabled={saving} onClick={() => onOpenChange(false)}>İptal</Button>
          <Button disabled={saving || !canSubmit} onClick={() => void handleSubmit()}>
            {saving && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
            {mode === 'shipment'
              ? `Seçili Lotları Yerleştir (${selectedOptions.length})`
              : mode === 'gkk'
                ? `Seçili GKK Numunelerini Yerleştir (${selectedGkkList.length})`
                : `Lotları Yerleştir (${validManualRows.length})`}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function EditSampleDialog({
  open,
  onOpenChange,
  item,
  defaultRetentionMonths,
  saving,
  onSave,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  item: WitnessSlotItem | null;
  defaultRetentionMonths: number;
  saving: boolean;
  onSave: (patch: { placedAt: string; expiresAt: string | null; quantity: number; notes: string }) => Promise<void>;
}) {
  const [placedDate, setPlacedDate] = React.useState('');
  const [expiresDate, setExpiresDate] = React.useState('');
  const [quantity, setQuantity] = React.useState('');
  const [notes, setNotes] = React.useState('');

  React.useEffect(() => {
    if (!open || !item) return;
    setPlacedDate(toDateInput(item.placedAt));
    setExpiresDate(toDateInput(item.expiresAt));
    setQuantity(String(item.quantity));
    setNotes(item.notes || '');
  }, [open, item]);

  const handlePlacedChange = (nextDate: string) => {
    setPlacedDate(nextDate);
    if (nextDate && defaultRetentionMonths > 0) {
      setExpiresDate(toDateInput(addMonthsIso(dateInputToIso(nextDate), defaultRetentionMonths)));
    }
  };

  const qtyNum = Math.floor(Number(quantity) || 0);

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>Numune Tarih & Bilgilerini Düzenle</DialogTitle>
          <DialogDescription>{item?.lotNumber} · {item?.productName}</DialogDescription>
        </DialogHeader>
        <div className="space-y-3 py-2">
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1">
              <Label className="text-xs">Giriş Tarihi *</Label>
              <Input type="date" value={placedDate} onChange={e => handlePlacedChange(e.target.value)} />
            </div>
            <div className="space-y-1">
              <Label className="text-xs">Saklama Bitiş Tarihi</Label>
              <Input type="date" value={expiresDate} onChange={e => setExpiresDate(e.target.value)} />
            </div>
          </div>
          <div className="space-y-1">
            <Label className="text-xs">Adet *</Label>
            <Input type="number" min="1" value={quantity} onChange={e => setQuantity(e.target.value)} />
          </div>
          <div className="space-y-1">
            <Label className="text-xs">Not</Label>
            <Textarea rows={2} value={notes} onChange={e => setNotes(e.target.value)} />
          </div>
        </div>
        <DialogFooter>
          <Button variant="outline" disabled={saving} onClick={() => onOpenChange(false)}>İptal</Button>
          <Button
            disabled={saving || qtyNum <= 0}
            onClick={() => onSave({
              placedAt: dateInputToIso(placedDate),
              expiresAt: expiresDate.trim() ? dateInputToIso(expiresDate) : null,
              quantity: qtyNum,
              notes: notes.trim(),
            })}
          >
            {saving && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}Kaydet
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function MoveSampleDialog({
  open,
  onOpenChange,
  items,
  pallets,
  currentPalletId,
  currentSlotCode,
  saving,
  onConfirm,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  items: WitnessSlotItem[];
  pallets: WitnessStoragePallet[];
  currentPalletId: string;
  currentSlotCode: string;
  saving: boolean;
  onConfirm: (toPalletId: string, toSlotCode: string) => Promise<void>;
}) {
  const [palletId, setPalletId] = React.useState(currentPalletId);
  const [layer, setLayer] = React.useState('A');
  const [slotNum, setSlotNum] = React.useState('1');

  const wasOpen = React.useRef(false);
  React.useEffect(() => {
    const opening = open && !wasOpen.current;
    wasOpen.current = open;
    if (!opening) return;
    setPalletId(currentPalletId);
    const pal = pallets.find(p => p.id === currentPalletId);
    setLayer(pal?.layers[0] || 'A');
    setSlotNum('1');
  }, [open, currentPalletId, pallets]);

  const targetPallet = pallets.find(p => p.id === palletId);
  const targetSlots = React.useMemo(
    () => buildWitnessPalletGeometry(getEffectivePalletLayout(targetPallet)).slots,
    [targetPallet]
  );
  const targetCode = `${layer}${slotNum}`;
  const isSame = palletId === currentPalletId && targetCode === currentSlotCode;
  const totalQty = items.reduce((sum, i) => sum + (i.quantity || 0), 0);
  const isBulk = items.length > 1;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-sm">
        <DialogHeader>
          <DialogTitle>{isBulk ? `Koliyi Taşı (${items.length} Lot)` : 'Numuneyi Başka Koliye Taşı'}</DialogTitle>
          <DialogDescription>
            {isBulk
              ? `Bu kolideki tüm ${items.length} kayıt (toplam ${totalQty.toLocaleString('tr-TR')} adet) hedef konuma taşınacak.`
              : `${items[0]?.lotNumber || ''} (${(items[0]?.quantity || 0).toLocaleString('tr-TR')} adet)`}
          </DialogDescription>
        </DialogHeader>
        <div className="space-y-3 py-2">
          <div className="space-y-1">
            <Label className="text-xs">Hedef Palet</Label>
            <Select
              value={palletId}
              onValueChange={id => {
                setPalletId(id);
                const p = pallets.find(x => x.id === id);
                if (p) {
                  setLayer(p.layers[0] || 'A');
                  const maxSlot = getPalletSlotsPerLayer(p);
                  if (Number(slotNum) > maxSlot) setSlotNum('1');
                }
              }}
            >
              <SelectTrigger><SelectValue /></SelectTrigger>
              <SelectContent>{pallets.map(p => <SelectItem key={p.id} value={p.id}>{p.name}{p.code?.trim() ? ` (${p.code})` : ''}</SelectItem>)}</SelectContent>
            </Select>
          </div>
          <div className="grid grid-cols-2 gap-2">
            <div className="space-y-1">
              <Label className="text-xs">Kat</Label>
              <Select value={layer} onValueChange={setLayer}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>{(targetPallet?.layers || ['A']).map(l => <SelectItem key={l} value={l}>{l} Katı</SelectItem>)}</SelectContent>
              </Select>
            </div>
            <div className="space-y-1">
              <Label className="text-xs">Koli No (1–{targetSlots.length})</Label>
              <Select value={slotNum} onValueChange={setSlotNum}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  {targetSlots.map(s => {
                    const code = `${layer}${s.slotNumber}`;
                    const occ = targetPallet?.slots?.[code]?.length || 0;
                    return (
                      <SelectItem key={s.slotNumber} value={String(s.slotNumber)}>
                        {code}{occ > 0 ? ` (${occ} dolu)` : ' (Boş)'}
                      </SelectItem>
                    );
                  })}
                </SelectContent>
              </Select>
            </div>
          </div>
        </div>
        <DialogFooter>
          <Button variant="outline" disabled={saving} onClick={() => onOpenChange(false)}>İptal</Button>
          <Button disabled={saving || isSame || !targetPallet || !validWitnessSlot(targetPallet, targetCode) || items.length === 0} onClick={() => onConfirm(palletId, targetCode)}>
            {saving && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
            {isBulk ? `Tümünü Taşı (${targetCode})` : `Taşı (${targetCode})`}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function CheckoutSampleDialog({
  open,
  onOpenChange,
  items,
  saving,
  onConfirm,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  items: WitnessSlotItem[];
  saving: boolean;
  onConfirm: (reason: string) => Promise<void>;
}) {
  const [selectedPreset, setSelectedPreset] = React.useState('Test için alındı');
  const [extraNote, setExtraNote] = React.useState('');
  React.useEffect(() => {
    if (open) {
      setSelectedPreset('Test için alındı');
      setExtraNote('');
    }
  }, [open]);

  const finalReason = extraNote.trim() ? `${selectedPreset} — ${extraNote.trim()}` : selectedPreset;
  const totalQty = items.reduce((sum, i) => sum + (i.quantity || 0), 0);
  const isBulk = items.length > 1;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-sm">
        <DialogHeader>
          <DialogTitle>{isBulk ? `Toplu Sirkülasyon Çıkışı (${items.length} Lot)` : 'Sirkülasyon Çıkışı'}</DialogTitle>
          <DialogDescription>
            {isBulk
              ? `Bu kolideki tüm ${items.length} numune kaydı (toplam ${totalQty.toLocaleString('tr-TR')} adet) çıkarılacak.`
              : `${items[0]?.lotNumber || ''} (${(items[0]?.quantity || 0).toLocaleString('tr-TR')} adet) bu koliden çıkarılacak.`}
          </DialogDescription>
        </DialogHeader>
        <div className="space-y-2.5 py-2">
          <Label className="text-xs">Çıkış Nedeni *</Label>
          <div className="flex flex-wrap gap-1.5">
            {['Test için alındı', 'Saklama süresi doldu', 'Müşteri talebi'].map(preset => (
              <Button key={preset} type="button" size="sm" variant={selectedPreset === preset ? 'default' : 'outline'} className="h-7 text-[11px]" onClick={() => setSelectedPreset(preset)}>
                {preset}
              </Button>
            ))}
          </div>
          <div className="space-y-1">
            <Label className="text-xs text-muted-foreground">Açıklama (İsteğe Bağlı)</Label>
            <Textarea rows={2} value={extraNote} onChange={e => setExtraNote(e.target.value)} placeholder="Ek açıklama yazabilirsiniz..." />
          </div>
        </div>
        <DialogFooter>
          <Button variant="outline" disabled={saving} onClick={() => onOpenChange(false)}>İptal</Button>
          <Button variant="destructive" disabled={saving || !selectedPreset || items.length === 0} onClick={() => onConfirm(finalReason)}>
            {saving && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
            {isBulk ? `Tümünü Çıkar (${items.length})` : 'Çıkışı Kaydet'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
