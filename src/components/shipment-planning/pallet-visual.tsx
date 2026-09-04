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
  { top: '#e8c894', left: '#c48b4e', right: '#a96e35', stroke: '#6f4524' },
  { top: '#dfbd86', left: '#b97c42', right: '#99602f', stroke: '#633d21' },
  { top: '#edcf9d', left: '#cd9658', right: '#ae7439', stroke: '#744923' },
  { top: '#d8b27a', left: '#b4773d', right: '#92592b', stroke: '#5c371e' },
  { top: '#e4c18c', left: '#c18448', right: '#a06631', stroke: '#69401f' },
  { top: '#efd5aa', left: '#ce9b61', right: '#ae7641', stroke: '#724b28' },
];

const isoPolygon = (points: Array<[number, number]>) => points.map(([x, y]) => `${x},${y}`).join(' ');

function IsometricPallet({ pallet, className }: { pallet: ShipmentPallet; className?: string }) {
  const width = 360;
  const height = 155;
  const originX = 180;
  const baseY = 95;
  const columns = 9;
  const depthCount = 4;
  const layerCapacity = columns * depthCount;
  const maxBoxes = 360;
  const totalBoxCount = getPalletBoxCount(pallet);
  const visibleCount = Math.min(totalBoxCount, maxBoxes);
  const layerCount = Math.max(1, Math.ceil(Math.max(visibleCount, 1) / layerCapacity));
  const halfBoxWidth = 15;
  const halfBoxDepth = 6.2;
  const boxHeight = Math.min(13, Math.max(6.2, 64 / layerCount));
  const project = (x: number, y: number, z = 0): [number, number] => [
    originX + (x - y) * halfBoxWidth,
    baseY + (x + y) * halfBoxDepth - z,
  ];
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
      const layer = Math.floor(index / layerCapacity);
      const slot = index % layerCapacity;
      return { ...box, column: slot % columns, depth: Math.floor(slot / columns), layer };
    }).sort((a, b) => (a.column + a.depth) - (b.column + b.depth) || a.layer - b.layer || a.depth - b.depth);
  }, [layerCapacity, pallet.allocations, visibleCount]);

  const palletPadding = 0.34;
  const palletXMin = -columns / 2 - palletPadding;
  const palletXMax = columns / 2 + palletPadding;
  const palletYMin = -depthCount / 2 - palletPadding;
  const palletYMax = depthCount / 2 + palletPadding;
  const palletThickness = 7;
  const palletTop = [
    project(palletXMin, palletYMin),
    project(palletXMax, palletYMin),
    project(palletXMax, palletYMax),
    project(palletXMin, palletYMax),
  ];
  const palletFront = [palletTop[3], palletTop[2], project(palletXMax, palletYMax, -palletThickness), project(palletXMin, palletYMax, -palletThickness)];
  const palletSide = [palletTop[1], palletTop[2], project(palletXMax, palletYMax, -palletThickness), project(palletXMax, palletYMin, -palletThickness)];
  const frontOpenings = [[-3.25, -1.05], [0.95, 3.15]];
  const sideOpenings = [[-1.38, -0.42], [0.32, 1.28]];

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
        <ellipse cx={originX} cy="149" rx="111" ry="5" fill="#0f172a" opacity="0.13" />
        <g filter={`url(#iso-shadow-${pallet.id})`}>
          <polygon points={isoPolygon(palletFront)} fill="#965b2f" stroke="#5f351c" strokeWidth="1.1" />
          <polygon points={isoPolygon(palletSide)} fill="#7d4828" stroke="#4b2918" strokeWidth="1.1" />
          <polygon points={isoPolygon(palletTop)} fill="#c58a50" stroke="#70401f" strokeWidth="1.2" />
          {Array.from({ length: 5 }).map((_, index) => {
            const y = palletYMin + ((index + 0.5) / 5) * (palletYMax - palletYMin);
            const start = project(palletXMin + 0.08, y, 0.35);
            const end = project(palletXMax - 0.08, y, 0.35);
            return <path key={`slat-${index}`} d={`M ${start[0]} ${start[1]} L ${end[0]} ${end[1]}`} stroke="#754522" strokeWidth="1" strokeOpacity="0.62" />;
          })}
          {frontOpenings.map(([x0, x1], index) => (
            <polygon
              key={`front-opening-${index}`}
              points={isoPolygon([project(x0, palletYMax, -1.6), project(x1, palletYMax, -1.6), project(x1, palletYMax, -6.2), project(x0, palletYMax, -6.2)])}
              fill="#2f1a10"
              opacity="0.9"
            />
          ))}
          {sideOpenings.map(([y0, y1], index) => (
            <polygon
              key={`side-opening-${index}`}
              points={isoPolygon([project(palletXMax, y0, -1.6), project(palletXMax, y1, -1.6), project(palletXMax, y1, -6.2), project(palletXMax, y0, -6.2)])}
              fill="#26150d"
              opacity="0.9"
            />
          ))}
          <polygon points={isoPolygon([project(palletXMin + 0.1, palletYMax, -7.6), project(palletXMax - 0.1, palletYMax, -7.6), project(palletXMax - 0.1, palletYMax, -11.3), project(palletXMin + 0.1, palletYMax, -11.3)])} fill="#7a4527" stroke="#4b2918" strokeWidth="0.9" />
          <polygon points={isoPolygon([project(palletXMax, palletYMin + 0.1, -7.6), project(palletXMax, palletYMax - 0.1, -7.6), project(palletXMax, palletYMax - 0.1, -11.3), project(palletXMax, palletYMin + 0.1, -11.3)])} fill="#64371f" stroke="#3c2115" strokeWidth="0.9" />
        </g>
        {visibleBoxes.map(box => {
          const x0 = box.column - columns / 2;
          const x1 = x0 + 1;
          const y0 = box.depth - depthCount / 2;
          const y1 = y0 + 1;
          const bottomZ = box.layer * boxHeight;
          const topZ = bottomZ + boxHeight;
          const top = [project(x0, y0, topZ), project(x1, y0, topZ), project(x1, y1, topZ), project(x0, y1, topZ)];
          const front = [top[3], top[2], project(x1, y1, bottomZ), project(x0, y1, bottomZ)];
          const side = [top[1], top[2], project(x1, y1, bottomZ), project(x1, y0, bottomZ)];
          const tape = [project((x0 + x1) / 2 - 0.055, y0, topZ + 0.05), project((x0 + x1) / 2 + 0.055, y0, topZ + 0.05), project((x0 + x1) / 2 + 0.055, y1, topZ + 0.05), project((x0 + x1) / 2 - 0.055, y1, topZ + 0.05)];
          const frontSeamTop = project((x0 + x1) / 2, y1, topZ);
          const frontSeamBottom = project((x0 + x1) / 2, y1, bottomZ);
          const sideSeamTop = project(x1, (y0 + y1) / 2, topZ);
          const sideSeamBottom = project(x1, (y0 + y1) / 2, bottomZ);
          const label = [
            project(x0 + 0.6, y1, bottomZ + boxHeight * 0.72),
            project(x0 + 0.9, y1, bottomZ + boxHeight * 0.72),
            project(x0 + 0.9, y1, bottomZ + boxHeight * 0.32),
            project(x0 + 0.6, y1, bottomZ + boxHeight * 0.32),
          ];
          return (
            <g key={box.id}>
              <title>{`${box.productName} · Lot ${box.lotNumber} · ${box.quantity.toLocaleString('tr-TR')} adet`}</title>
              <polygon points={isoPolygon(front)} fill={box.color.left} stroke={box.color.stroke} strokeWidth="0.8" />
              <polygon points={isoPolygon(side)} fill={box.color.right} stroke={box.color.stroke} strokeWidth="0.8" />
              <polygon points={isoPolygon(top)} fill={box.color.top} stroke={box.color.stroke} strokeWidth="0.9" />
              <polygon points={isoPolygon(tape)} fill="#f2ddb8" opacity="0.72" />
              <path d={`M ${frontSeamTop[0]} ${frontSeamTop[1]} L ${frontSeamBottom[0]} ${frontSeamBottom[1]}`} stroke="#5f3a20" strokeOpacity="0.38" strokeWidth="0.65" />
              <path d={`M ${sideSeamTop[0]} ${sideSeamTop[1]} L ${sideSeamBottom[0]} ${sideSeamBottom[1]}`} stroke="#4a2c1a" strokeOpacity="0.32" strokeWidth="0.6" />
              <polygon points={isoPolygon(label)} fill="#fff8e8" stroke="#7c5a35" strokeWidth="0.35" opacity="0.92" />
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
