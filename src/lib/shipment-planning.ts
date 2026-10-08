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

export const getShipmentWitnessLots = (shipment: Shipment, pallet?: ShipmentPallet) => {
  const palletLotIds = pallet ? new Set(pallet.allocations.map(item => item.lotId)) : null;
  return (shipment.lots || []).filter(lot => !palletLotIds || palletLotIds.has(lot.id)).map(lot => ({
    lotId: lot.id, lotNumber: lot.lotNumber, productName: lot.productName,
    count: pallet ? (pallet.witnessSamplesByLot ? pallet.witnessSamplesByLot[lot.id] || 0 : null)
      : typeof lot.witnessSampleCount === 'number' && Number.isFinite(lot.witnessSampleCount) ? Math.max(0, Math.floor(lot.witnessSampleCount)) : null,
  }));
};

/** Physical distribution is entered explicitly; legacy totals remain readable. */
export const getPalletWitnessSampleCount = (shipment: Shipment, pallet: ShipmentPallet) => {
  return pallet.witnessSamplesByLot
    ? Object.values(pallet.witnessSamplesByLot).reduce((sum, count) => sum + count, 0)
    : Math.max(0, pallet.witnessSampleCount || 0);
};

export const getLotAllocatedWitnessSamples = (shipment: Shipment, lotId: string, excludePalletId?: string) =>
  (shipment.pallets || []).filter(pallet => pallet.id !== excludePalletId).reduce((sum, pallet) => sum + (pallet.witnessSamplesByLot?.[lotId] || 0), 0);

export function validatePalletWitnessSamples(shipment: Shipment, pallet: ShipmentPallet, samples: Record<string, number>) {
  const allowed = new Set(pallet.allocations.map(item => item.lotId));
  for (const [lotId, count] of Object.entries(samples)) {
    if (!Number.isSafeInteger(count) || count < 0) throw new Error('Numune adedi sıfır veya daha büyük tam sayı olmalıdır.');
    const lot = shipment.lots?.find(item => item.id === lotId);
    if (!lot || !allowed.has(lotId)) throw new Error('Numune lotu palet içeriğinde bulunmuyor.');
    const available = Math.max(0, (lot.witnessSampleCount || 0) - getLotAllocatedWitnessSamples(shipment, lotId, pallet.id));
    if (count > available) throw new Error(`${lot.lotNumber}: bu palete en fazla ${available.toLocaleString('tr-TR')} numune ayrılabilir.`);
  }
  return { ...samples };
}

export const getShipmentPlanningTotals = (shipment: Shipment) => {
  const lots = shipment.lots || [];
  const pallets = shipment.pallets || [];
  const totalLotQuantity = lots.reduce((sum, lot) => sum + lot.quantity, 0);
  const allocatedQuantity = pallets.reduce((sum, pallet) => sum + getPalletQuantity(pallet), 0);
  const boxCount = pallets.reduce((sum, pallet) => sum + getPalletBoxCount(pallet), 0);
  // Yeni lot değerlerini, başka bir eski lotta alan eksik diye gizlemeyin.
  // Palet bazındaki eski toplam yalnızca hiçbir lotta adet yoksa kullanılır.
  const hasLotBasedSamples = lots.some(lot => typeof lot.witnessSampleCount === 'number' && Number.isFinite(lot.witnessSampleCount));
  const lotWitnessSampleCount = lots.reduce((sum, lot) => sum + Math.max(0, lot.witnessSampleCount || 0), 0);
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
