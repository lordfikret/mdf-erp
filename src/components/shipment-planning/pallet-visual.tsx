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
  const visibleLimit = compact ? 0 : Math.min(totalBoxCount, 96);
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
  if (compact) return <IsometricPallet pallet={pallet} className={className} />;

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

type IsometricPalette = { top: string; left: string; right: string; stroke: string };

const isometricColors: IsometricPalette[] = [
  { top: '#60a5fa', left: '#2563eb', right: '#1d4ed8', stroke: '#1e3a8a' },
  { top: '#6ee7b7', left: '#10b981', right: '#047857', stroke: '#065f46' },
  { top: '#c4b5fd', left: '#8b5cf6', right: '#6d28d9', stroke: '#4c1d95' },
  { top: '#fde68a', left: '#f59e0b', right: '#d97706', stroke: '#92400e' },
  { top: '#fda4af', left: '#f43f5e', right: '#be123c', stroke: '#881337' },
  { top: '#67e8f9', left: '#06b6d4', right: '#0e7490', stroke: '#155e75' },
];

const isoPolygon = (points: Array<[number, number]>) => points.map(([x, y]) => `${x},${y}`).join(' ');

function IsometricPallet({ pallet, className }: { pallet: ShipmentPallet; className?: string }) {
  const width = 360;
  const height = 155;
  const originX = 180;
  const baseY = 112;
  const boxWidth = 30;
  const boxDepth = 15;
  const boxHeight = 14;
  const columns = 9;
  const maxLayers = 4;
  const maxBoxes = 360;
  const totalBoxCount = getPalletBoxCount(pallet);
  const visibleCount = Math.min(totalBoxCount, maxBoxes);
  const depthCount = Math.max(1, Math.ceil(Math.max(visibleCount, 1) / (columns * maxLayers)));
  const visibleBoxes = React.useMemo(() => {
    const result: Array<{ id: string; productName: string; lotNumber: string; quantity: number; color: IsometricPalette }> = [];
    for (const allocation of pallet.allocations) {
      const remaining = visibleCount - result.length;
      if (remaining <= 0) break;
      for (let index = 0; index < Math.min(allocation.boxCount, remaining); index += 1) {
        result.push({
          id: `${allocation.id}-${index}`,
          productName: allocation.productName,
          lotNumber: allocation.lotNumber,
          quantity: allocation.quantityPerBox,
          color: isometricColors[colorIndex(allocation.lotId)],
        });
      }
    }
    return result.map((box, index) => {
      const depthLayerSize = columns * maxLayers;
      const depth = Math.floor(index / depthLayerSize);
      const slot = index % depthLayerSize;
      return { ...box, column: slot % columns, depth, layer: Math.floor(slot / columns) };
    }).sort((a, b) => a.layer - b.layer || a.depth - b.depth || a.column - b.column);
  }, [maxLayers, pallet.allocations, visibleCount]);

  const palletWidth = columns * boxWidth + 26;
  const palletDepth = depthCount * boxDepth + 22;
  const palletCenterY = baseY + 9;
  const topPoint: [number, number] = [originX, palletCenterY - palletDepth / 2];
  const rightPoint: [number, number] = [originX + palletWidth / 2, palletCenterY];
  const bottomPoint: [number, number] = [originX, palletCenterY + palletDepth / 2];
  const leftPoint: [number, number] = [originX - palletWidth / 2, palletCenterY];
  const thickness = 8;
  const baseBottomLeft: [number, number] = [leftPoint[0], leftPoint[1] + thickness];
  const baseBottomCenter: [number, number] = [bottomPoint[0], bottomPoint[1] + thickness];
  const baseBottomRight: [number, number] = [rightPoint[0], rightPoint[1] + thickness];

  return (
    <div className={cn('relative overflow-hidden rounded-xl border bg-gradient-to-b from-slate-50 to-slate-100 p-2 dark:from-slate-900 dark:to-slate-950', className)}>
      <svg viewBox={`0 0 ${width} ${height}`} className="block h-[130px] w-full" role="img" aria-label={`${pallet.code} izometrik palet görünümü`}>
        <defs>
          <linearGradient id={`iso-bg-${pallet.id}`} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="#dbeafe" stopOpacity="0.48" />
            <stop offset="1" stopColor="#cbd5e1" stopOpacity="0.08" />
          </linearGradient>
          <filter id={`iso-shadow-${pallet.id}`} x="-30%" y="-30%" width="160%" height="180%">
            <feDropShadow dx="0" dy="4" stdDeviation="4" floodColor="#0f172a" floodOpacity="0.18" />
          </filter>
        </defs>
        <rect width={width} height={height} rx="14" fill={`url(#iso-bg-${pallet.id})`} />
        <ellipse cx={originX} cy={bottomPoint[1] + thickness + 13} rx={palletWidth * 0.46} ry="6" fill="#0f172a" opacity="0.12" />
        <g filter={`url(#iso-shadow-${pallet.id})`}>
          <polygon points={isoPolygon([[originX - palletWidth * 0.34, bottomPoint[1] + thickness - 1], [originX - palletWidth * 0.34, bottomPoint[1] + thickness + 6], [originX - palletWidth * 0.22, bottomPoint[1] + thickness + 6], [originX - palletWidth * 0.22, bottomPoint[1] + thickness - 1]])} fill="#78350f" />
          <polygon points={isoPolygon([[originX + palletWidth * 0.22, bottomPoint[1] + thickness - 1], [originX + palletWidth * 0.22, bottomPoint[1] + thickness + 6], [originX + palletWidth * 0.34, bottomPoint[1] + thickness + 6], [originX + palletWidth * 0.34, bottomPoint[1] + thickness - 1]])} fill="#78350f" />
          <polygon points={isoPolygon([topPoint, rightPoint, bottomPoint, leftPoint])} fill="#b45309" stroke="#78350f" strokeWidth="1.5" />
          <polygon points={isoPolygon([leftPoint, bottomPoint, baseBottomCenter, baseBottomLeft])} fill="#92400e" stroke="#78350f" strokeWidth="1" />
          <polygon points={isoPolygon([bottomPoint, rightPoint, baseBottomRight, baseBottomCenter])} fill="#78350f" stroke="#451a03" strokeWidth="1" />
          <path d={`M ${leftPoint[0] + 10} ${leftPoint[1] + 2} L ${rightPoint[0] - 10} ${rightPoint[1] + 2}`} stroke="#fbbf24" strokeWidth="2" strokeLinecap="round" opacity="0.7" />
        </g>
        {visibleBoxes.map(box => {
          const columnOffset = box.column - (columns - 1) / 2;
          const depthOffset = box.depth - (depthCount - 1) / 2;
          const centerX = originX + (columnOffset - depthOffset) * boxWidth / 2;
          const bottomApexY = baseY + (columnOffset + depthOffset) * boxDepth / 2 - box.layer * boxHeight;
          const topApexY = bottomApexY - boxHeight;
          const halfWidth = boxWidth / 2;
          const halfDepth = boxDepth / 2;
          const top = [[centerX, topApexY], [centerX + halfWidth, topApexY + halfDepth], [centerX, topApexY + boxDepth], [centerX - halfWidth, topApexY + halfDepth]] as Array<[number, number]>;
          const left = [top[3], top[2], [top[2][0], top[2][1] + boxHeight], [top[3][0], top[3][1] + boxHeight]] as Array<[number, number]>;
          const right = [top[2], top[1], [top[1][0], top[1][1] + boxHeight], [top[2][0], top[2][1] + boxHeight]] as Array<[number, number]>;
          const leftSeamTop: [number, number] = [(top[3][0] + top[2][0]) / 2, (top[3][1] + top[2][1]) / 2];
          const rightSeamTop: [number, number] = [(top[2][0] + top[1][0]) / 2, (top[2][1] + top[1][1]) / 2];
          return (
            <g key={box.id}>
              <title>{`${box.productName} · Lot ${box.lotNumber} · ${box.quantity.toLocaleString('tr-TR')} adet`}</title>
              <polygon points={isoPolygon(left)} fill={box.color.left} stroke={box.color.stroke} strokeWidth="0.9" />
              <polygon points={isoPolygon(right)} fill={box.color.right} stroke={box.color.stroke} strokeWidth="0.9" />
              <polygon points={isoPolygon(top)} fill={box.color.top} stroke={box.color.stroke} strokeWidth="0.9" />
              <path d={`M ${top[0][0]} ${top[0][1]} L ${top[2][0]} ${top[2][1]}`} stroke="#ffffff" strokeOpacity="0.3" strokeWidth="1.6" />
              <path d={`M ${leftSeamTop[0]} ${leftSeamTop[1]} L ${leftSeamTop[0]} ${leftSeamTop[1] + boxHeight}`} stroke="#0f172a" strokeOpacity="0.22" strokeWidth="0.8" />
              <path d={`M ${rightSeamTop[0]} ${rightSeamTop[1]} L ${rightSeamTop[0]} ${rightSeamTop[1] + boxHeight}`} stroke="#0f172a" strokeOpacity="0.22" strokeWidth="0.8" />
              <path d={`M ${top[3][0] + 3} ${top[3][1] + boxHeight * 0.55} L ${top[2][0] - 3} ${top[2][1] + boxHeight * 0.55}`} stroke="#0f172a" strokeOpacity="0.16" strokeWidth="0.7" />
            </g>
          );
        })}
        {!visibleBoxes.length && <text x={originX} y={baseY - 20} textAnchor="middle" fill="#64748b" fontSize="10">Henüz koli yerleştirilmedi</text>}
        {totalBoxCount > visibleBoxes.length && <text x={width - 14} y="20" textAnchor="end" fill="#334155" fontSize="9" fontWeight="700">+{totalBoxCount - visibleBoxes.length} koli</text>}
      </svg>
      <div className="relative mt-1 flex items-center justify-between text-xs">
        <span className="font-mono font-semibold text-slate-700 dark:text-slate-200">{pallet.code}</span>
        <span className="rounded-full bg-background/90 px-2 py-1 font-semibold shadow-sm">{totalBoxCount} koli</span>
      </div>
    </div>
  );
}
