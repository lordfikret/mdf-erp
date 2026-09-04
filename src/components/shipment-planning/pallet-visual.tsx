"use client"

import * as React from 'react';
import type { ShipmentPallet } from '@/lib/store';
import { cn } from '@/lib/utils';
import { getPalletBoxCount } from '@/lib/shipment-planning';

const boxColors = [
  'from-blue-500 to-blue-700 border-blue-800',
  'from-emerald-500 to-emerald-700 border-emerald-800',
  'from-violet-500 to-violet-700 border-violet-800',
  'from-amber-400 to-amber-600 border-amber-700',
  'from-rose-500 to-rose-700 border-rose-800',
  'from-cyan-500 to-cyan-700 border-cyan-800',
];

const colorIndex = (value: string) => [...value].reduce((sum, char) => sum + char.charCodeAt(0), 0) % boxColors.length;

export function PalletVisual({ pallet, className, compact = false }: { pallet: ShipmentPallet; className?: string; compact?: boolean }) {
  const totalBoxCount = getPalletBoxCount(pallet);
  const visibleLimit = compact ? Math.max(48, totalBoxCount) : 96;
  const visibleBoxes = React.useMemo(() => {
    const result: Array<{ id: string; lotNumber: string; productName: string; quantity: number; color: string }> = [];
    for (const allocation of pallet.allocations) {
      const remainingCapacity = visibleLimit - result.length;
      if (remainingCapacity <= 0) break;
      const visibleCount = Math.min(allocation.boxCount, remainingCapacity);
      for (let index = 0; index < visibleCount; index += 1) {
        result.push({
          id: `${allocation.id}-${index}`,
          lotNumber: allocation.lotNumber,
          productName: allocation.productName,
          quantity: allocation.quantityPerBox,
          color: boxColors[colorIndex(allocation.lotId)],
        });
      }
    }
    return result;
  }, [pallet.allocations, visibleLimit]);
  const columns = compact
    ? Math.min(18, Math.max(4, Math.ceil(Math.sqrt(Math.max(visibleBoxes.length, 1) * 2))))
    : Math.min(9, Math.max(3, Math.ceil(Math.sqrt(Math.max(visibleBoxes.length, 1) * 1.4))));
  const rowCount = Math.max(1, Math.ceil(Math.max(visibleBoxes.length, 1) / columns));
  const emptySlots = Math.max(0, rowCount * columns - visibleBoxes.length);

  return (
    <div className={cn('relative overflow-hidden rounded-xl border bg-gradient-to-b from-slate-50 to-slate-100 dark:from-slate-900 dark:to-slate-950', compact ? 'min-h-24 p-2' : 'min-h-52 p-3', className)}>
      <div className="absolute inset-x-0 top-0 h-16 bg-[radial-gradient(circle_at_top,_rgba(59,130,246,0.12),_transparent_70%)]" />
      <div className={cn('relative flex items-end justify-center [perspective:900px]', compact ? 'min-h-[64px] pb-4' : 'min-h-[128px] pb-6')}>
        {visibleBoxes.length ? (
          <div className="grid max-w-full items-end gap-1 [transform:rotateX(8deg)_rotateY(-12deg)_rotateZ(-1deg)] [transform-style:preserve-3d]" style={{ gridTemplateColumns: `repeat(${columns}, minmax(${compact ? '10px' : '18px'}, ${compact ? '20px' : '32px'}))` }}>
            {Array.from({ length: emptySlots }).map((_, index) => (
              <div key={`empty-${index}`} className="aspect-[1.25/1]" aria-hidden="true" />
            ))}
            {visibleBoxes.map(box => (
              <div
                key={box.id}
                title={`${box.productName} · Lot ${box.lotNumber} · ${box.quantity.toLocaleString('tr-TR')} adet`}
                className={cn('relative aspect-[1.25/1] rounded-[3px] border bg-gradient-to-br shadow-[2px_3px_0_rgba(15,23,42,0.28)] [transform-style:preserve-3d]', box.color)}
              >
                <div className="absolute inset-x-0 -top-1 h-1 origin-bottom -skew-x-[42deg] rounded-t-[2px] bg-white/25" />
                <div className="absolute -right-1 inset-y-0 w-1 origin-left skew-y-[42deg] rounded-r-[2px] bg-black/25" />
                <div className="absolute left-1/2 top-0 h-full w-px -translate-x-1/2 bg-white/30" />
                <div className="absolute inset-x-0 top-1/2 h-px bg-black/15" />
                <div className="absolute -bottom-1 inset-x-0 h-1 rounded-b bg-black/25" />
              </div>
            ))}
          </div>
        ) : (
          <div className="mb-6 text-center text-xs text-muted-foreground"><div className="mx-auto mb-2 h-10 w-10 rounded-lg border-2 border-dashed" />Henüz koli yerleştirilmedi</div>
        )}
        <div className={cn('absolute rounded-sm border border-amber-900/50 bg-amber-700 shadow-[0_4px_0_rgba(120,53,15,0.45)] [transform:rotateX(8deg)_rotateY(-10deg)]', compact ? 'bottom-1 h-3 w-[86%]' : 'bottom-2 h-4 w-[86%]')}>
          <div className="absolute inset-x-2 top-1 h-1 rounded bg-amber-300/60" />
          <div className="absolute -bottom-2 left-3 h-2 w-5 rounded-b bg-amber-900" />
          <div className="absolute -bottom-2 left-1/2 h-2 w-5 -translate-x-1/2 rounded-b bg-amber-900" />
          <div className="absolute -bottom-2 right-3 h-2 w-5 rounded-b bg-amber-900" />
        </div>
      </div>
      <div className="relative mt-1 flex items-center justify-between text-xs">
        <span className="font-mono font-semibold text-slate-700 dark:text-slate-200">{pallet.code}</span>
        <span className="rounded-full bg-background/90 px-2 py-1 font-semibold shadow-sm">{totalBoxCount} koli</span>
      </div>
      {totalBoxCount > visibleBoxes.length && <div className="absolute right-3 top-3 rounded-full bg-slate-950 px-2 py-1 text-[10px] font-bold text-white">+{totalBoxCount - visibleBoxes.length} koli</div>}
    </div>
  );
}
