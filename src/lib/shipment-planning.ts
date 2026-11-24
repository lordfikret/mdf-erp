import type { Shipment, ShipmentLot, ShipmentPallet, ShipmentPalletAllocation } from '@/lib/data';

export type PalletLotSummary = {
  lotId: string;
  lotNumber: string;
  productName: string;
  boxCount: number;
  quantity: number;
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
    };
    current.boxCount += allocation.boxCount;
    current.quantity += allocation.totalQuantity;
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
  return {
    totalLotQuantity,
    allocatedQuantity,
    unallocatedQuantity: Math.max(0, totalLotQuantity - allocatedQuantity),
    boxCount,
    lotWitnessSampleCount,
    legacyPalletWitnessSampleCount,
    witnessSampleCount,
    completionRate: totalLotQuantity > 0 ? Math.min(100, (allocatedQuantity / totalLotQuantity) * 100) : 0,
  };
};
