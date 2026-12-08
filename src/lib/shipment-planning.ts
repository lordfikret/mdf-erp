import type { Shipment, ShipmentExitTarget, ShipmentLot, ShipmentPallet, ShipmentPalletAllocation } from '@/lib/data';

export function shipmentStatusFromPallets(pallets: readonly ShipmentPallet[]): Shipment['status'] {
  if (pallets.length && pallets.every(pallet => pallet.workflowStatus === 'Fabrikadan Çıkış Yapıldı')) return 'Sevk Edildi';
  if (pallets.some(pallet => pallet.workflowStatus === 'Kalite Reddedildi')) return 'Reddedildi';
  if (pallets.length && pallets.every(pallet => ['Kalite Onaylandı', 'Depoya Sevk Edildi', 'Fabrikadan Çıkış Yapıldı'].includes(pallet.workflowStatus || ''))) return 'Onaylandı';
  return 'Hazırlanıyor';
}

export function recordBulkPalletExit(pallets: readonly ShipmentPallet[], targets: readonly ShipmentExitTarget[], timestamp: string, actor: string) {
  if (!targets.length) throw new Error('Çıkışı kaydedilecek paletleri seçin.');
  const selected = new Map(targets.map(target => [target.id, target]));
  if (selected.size !== targets.length) throw new Error('Aynı palet birden fazla seçilemez.');
  const current = new Map(pallets.map(pallet => [pallet.id, pallet]));
  for (const target of targets) {
    const pallet = current.get(target.id);
    if (!pallet || pallet.workflowStatus !== 'Depoya Sevk Edildi' || (pallet.warehouseDispatchedAt ?? null) !== (target.warehouseDispatchedAt ?? null)) {
      throw new Error(`${pallet?.name || 'Seçilen palet'} artık seçildiği durumda değil. Listeyi yeniden açıp kontrol edin.`);
    }
  }
  return pallets.map(pallet => selected.has(pallet.id) ? {
    ...pallet, workflowStatus: 'Fabrikadan Çıkış Yapıldı' as const, factoryExitedAt: timestamp, factoryExitedBy: actor,
  } : pallet);
}

export type PalletLotSummary = {
  lotId: string;
  lotNumber: string;
  productName: string;
  boxCount: number;
  quantity: number;
  hasMixedBox?: boolean;
};

export const getPalletBoxCount = (pallet: ShipmentPallet) => pallet.allocations.reduce((sum, item) => sum + item.boxCount, 0);

export const getPalletQuantity = (pallet: ShipmentPallet) => pallet.allocations.reduce((sum, item) => sum + item.totalQuantity, 0);

export const getLotAllocatedQuantity = (shipment: Shipment, lotId: string) => (shipment.pallets || [])
  .flatMap(pallet => pallet.allocations)
  .filter(item => item.lotId === lotId)
  .reduce((sum, item) => sum + item.totalQuantity, 0);

export const getLotAllocatedBoxes = (shipment: Shipment, lotId: string) => (shipment.pallets || [])
  .flatMap(pallet => pallet.allocations)
  .filter(item => item.lotId === lotId)
  .reduce((sum, item) => sum + item.boxCount, 0);

export const getLotRemainingQuantity = (shipment: Shipment, lot: ShipmentLot) => Math.max(0, lot.quantity - getLotAllocatedQuantity(shipment, lot.id));

export const groupPalletAllocations = (allocations: ShipmentPalletAllocation[]): PalletLotSummary[] => {
  const grouped = new Map<string, PalletLotSummary>();
  allocations.forEach(allocation => {
    const current = grouped.get(allocation.lotId) || {
      lotId: allocation.lotId,
      lotNumber: allocation.lotNumber,
      productName: allocation.productName,
      boxCount: 0,
      quantity: 0,
      hasMixedBox: false,
    };
    current.boxCount = Number((current.boxCount + allocation.boxCount).toFixed(4));
    current.quantity += allocation.totalQuantity;
    if (allocation.mixedBoxGroupId || !Number.isInteger(allocation.boxCount)) {
      current.hasMixedBox = true;
    }
    grouped.set(allocation.lotId, current);
  });
  return [...grouped.values()];
};

const witnessCount = (count?: number) => typeof count === 'number' && Number.isFinite(count) ? Math.max(0, Math.floor(count)) : null;

export const getShipmentWitnessLots = (shipment: Shipment, pallet?: ShipmentPallet) => {
  const allocated = new Map<string, Set<string>>();
  const assigned = new Map<string, number>();
  for (const candidate of shipment.pallets || []) {
    for (const lotId of new Set(candidate.allocations.map(item => item.lotId))) {
      const owners = allocated.get(lotId) || new Set<string>();
      owners.add(candidate.id);
      allocated.set(lotId, owners);
      const count = witnessCount(candidate.witnessSamplesByLot?.[lotId]);
      if (count !== null) assigned.set(lotId, (assigned.get(lotId) || 0) + count);
    }
  }
  const lots = shipment.lots || [];
  if (!pallet) return lots.map(lot => ({
    lotId: lot.id, lotNumber: lot.lotNumber, productName: lot.productName,
    count: assigned.get(lot.id) ?? witnessCount(lot.witnessSampleCount),
  }));

  const byId = new Map(lots.map(lot => [lot.id, lot]));
  return groupPalletAllocations(pallet.allocations).map(row => {
    const lot = byId.get(row.lotId);
    const count = witnessCount(pallet.witnessSamplesByLot?.[row.lotId]);
    const isShared = [...(allocated.get(row.lotId) || [])].some(id => id !== pallet.id);
    return {
      lotId: row.lotId, lotNumber: lot?.lotNumber || row.lotNumber, productName: lot?.productName || row.productName,
      count: count ?? (!isShared ? witnessCount(lot?.witnessSampleCount) : null),
    };
  });
};

export const getPalletWitnessSampleCount = (shipment: Shipment, pallet: ShipmentPallet) => {
  const rows = getShipmentWitnessLots(shipment, pallet);
  return rows.some(row => row.count !== null)
    ? rows.reduce((sum, row) => sum + (row.count || 0), 0)
    : Math.max(0, pallet.witnessSampleCount || 0);
};

export const getShipmentPlanningTotals = (shipment: Shipment) => {
  const lots = shipment.lots || [];
  const pallets = shipment.pallets || [];
  const totalLotQuantity = lots.reduce((sum, lot) => sum + lot.quantity, 0);
  const allocatedQuantity = pallets.reduce((sum, pallet) => sum + getPalletQuantity(pallet), 0);
  const boxCount = pallets.reduce((sum, pallet) => sum + getPalletBoxCount(pallet), 0);
  // Yeni lot değerlerini, başka bir eski lotta alan eksik diye gizlemeyin.
  // Palet bazındaki eski toplam yalnızca hiçbir lotta adet yoksa kullanılır.
  const witnessLots = getShipmentWitnessLots(shipment);
  const hasLotBasedSamples = witnessLots.some(row => row.count !== null);
  const lotWitnessSampleCount = witnessLots.reduce((sum, row) => sum + (row.count || 0), 0);
  // Önceki sürümde numune palet seviyesindeydi; eski sevkiyatlar için bu toplamı koruruz.
  const legacyPalletWitnessSampleCount = pallets.reduce((sum, pallet) => sum + Math.max(0, pallet.witnessSampleCount || 0), 0);
  const witnessSampleCount = hasLotBasedSamples ? lotWitnessSampleCount : legacyPalletWitnessSampleCount;
  const plannedQuantity = typeof shipment.plannedQuantity === 'number' && Number.isFinite(shipment.plannedQuantity) && shipment.plannedQuantity > 0
    ? Math.floor(shipment.plannedQuantity)
    : 0;
  const targetQuantity = plannedQuantity > 0 ? plannedQuantity : totalLotQuantity;
  const remainingQuantity = Math.max(0, targetQuantity - allocatedQuantity);
  const exceededQuantity = Math.max(0, allocatedQuantity - targetQuantity);
  const isOverTarget = targetQuantity > 0 && allocatedQuantity > targetQuantity;
  const rawCompletionRate = targetQuantity > 0 ? (allocatedQuantity / targetQuantity) * 100 : 0;
  return {
    totalLotQuantity,
    plannedQuantity,
    targetQuantity,
    allocatedQuantity,
    unallocatedQuantity: Math.max(0, totalLotQuantity - allocatedQuantity),
    remainingQuantity,
    exceededQuantity,
    isOverTarget,
    boxCount: Number(boxCount.toFixed(4)),
    lotWitnessSampleCount,
    legacyPalletWitnessSampleCount,
    witnessSampleCount,
    completionRate: Math.min(100, rawCompletionRate),
    rawCompletionRate,
  };
};
