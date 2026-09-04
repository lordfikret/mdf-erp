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

export const getShipmentPlanningTotals = (shipment: Shipment) => {
  const lots = shipment.lots || [];
  const pallets = shipment.pallets || [];
  const totalLotQuantity = lots.reduce((sum, lot) => sum + lot.quantity, 0);
  const allocatedQuantity = pallets.reduce((sum, pallet) => sum + getPalletQuantity(pallet), 0);
  const boxCount = pallets.reduce((sum, pallet) => sum + getPalletBoxCount(pallet), 0);
  // Eski sevkiyatlarda bazı lotlarda alan bulunmayabilir; tüm lotlar yeni alanı
  // taşıyana kadar palet seviyesindeki eski toplamı göstermeye devam ederiz.
  const hasCompleteLotBasedSamples = lots.length > 0 && lots.every(lot => typeof lot.witnessSampleCount === 'number');
  const lotWitnessSampleCount = lots.reduce((sum, lot) => sum + Math.max(0, lot.witnessSampleCount || 0), 0);
  // Önceki sürümde numune palet seviyesindeydi; eski sevkiyatlar için bu toplamı koruruz.
  const legacyPalletWitnessSampleCount = pallets.reduce((sum, pallet) => sum + Math.max(0, pallet.witnessSampleCount || 0), 0);
  const witnessSampleCount = hasCompleteLotBasedSamples ? lotWitnessSampleCount : legacyPalletWitnessSampleCount;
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
