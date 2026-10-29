import type { Machine, ProductionEntry } from './data';
import { calculateProductionEntryTotals } from './production-calculations';

/** Match the existing capsule packaging stock convention; quantities are already converted. */
export function capsulePackagingInventory(entry: ProductionEntry, machine?: Machine) {
  if (!entry.machine.includes('Paketleme')) return null;
  const product = String(entry.metrics.Kalibre || '');
  const packageType = String(entry.metrics['Paket Tipi'] || '');
  const quantity = Number(entry.metrics['Paketlenen Adet']) || Number(entry.metrics['Üretim Adedi']) || calculateProductionEntryTotals(machine, entry).production;
  if (!product || !packageType || !quantity) return null;
  const type = packageType === 'Separatör' ? 'Separatör' : 'Bulk';
  return { inventoryId: `${product}_${type}`, product, type, quantity };
}
export function productionInventoryDeltas(before: ProductionEntry, after: ProductionEntry, oldMachine?: Machine, newMachine?: Machine) {
  const changes = new Map<string, NonNullable<ReturnType<typeof capsulePackagingInventory>>>();
  for (const [entry, machine, direction] of [[before, oldMachine, -1], [after, newMachine, 1]] as const) {
    const movement = capsulePackagingInventory(entry, machine);
    if (!movement) continue;
    const previous = changes.get(movement.inventoryId);
    changes.set(movement.inventoryId, { ...movement, quantity: (previous?.quantity || 0) + direction * movement.quantity });
  }
  return [...changes.values()].filter(change => change.quantity !== 0);
}
