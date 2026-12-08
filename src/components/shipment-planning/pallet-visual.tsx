"use client"

import * as React from 'react';
import type { ShipmentPallet } from '@/lib/store';
import { cn } from '@/lib/utils';
import { getPalletBoxCount } from '@/lib/shipment-planning';

const colorIndex = (value: string) => [...value].reduce((sum, char) => sum + char.charCodeAt(0), 0) % 6;

export function PalletVisual({ pallet, className, compact = false }: { pallet: ShipmentPallet; className?: string; compact?: boolean }) {
  return <IsometricPallet pallet={pallet} className={className} compact={compact} />;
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

function IsometricPallet({ pallet, className, compact }: { pallet: ShipmentPallet; className?: string; compact: boolean }) {
  const width = 400;
  const height = 185;
  const originX = 200;
  const baseY = 118;
  // Gerçek dizilim: ön yüzde 4 uzun koli, derinlikte 9 kısa koli.
  // Böylece kat başına mevcut 9 × 4 = 36 koli kapasitesi korunur.
  const columns = 4;
  const depthCount = 9;
  const cartonWidth = 2.15;
  const cartonDepth = 1;
  const layerCapacity = columns * depthCount;
  const loadWidth = columns * cartonWidth;
  const loadDepth = depthCount * cartonDepth;
  // Her sırada 1 yatay + 2 yan çevrilmiş + 1 yatay koli bulunur.
  // Farklı yönlerdeki koli genişlikleri paletin toplam genişliğine ölçeklenir.
  const rowPatternScale = loadWidth / (cartonWidth * 2 + cartonDepth * 2);
  const maxBoxes = 360;
  const totalBoxCount = Number(getPalletBoxCount(pallet).toFixed(4));
  const visibleCount = Math.min(Math.ceil(totalBoxCount), maxBoxes);
  const layerCount = Math.max(1, Math.ceil(Math.max(visibleCount, 1) / layerCapacity));
  const halfBoxWidth = 15;
  const halfBoxDepth = 6.2;
  const boxHeight = Math.min(16, Math.max(8, 64 / layerCount));
  const project = (x: number, y: number, z = 0): [number, number] => [
    originX + (x - y) * halfBoxWidth,
    baseY + (x + y) * halfBoxDepth - z,
  ];
  const visibleBoxes = React.useMemo(() => {
    const result: Array<{ id: string; productName: string; lotNumber: string; quantity: number; color: IsometricPalette }> = [];
    const seenMixedGroups = new Set<string>();
    for (const allocation of pallet.allocations) {
      const remaining = visibleCount - result.length;
      if (remaining <= 0) break;
      if (allocation.mixedBoxGroupId) {
        if (seenMixedGroups.has(allocation.mixedBoxGroupId)) continue;
        seenMixedGroups.add(allocation.mixedBoxGroupId);
        const siblings = pallet.allocations.filter(item => item.mixedBoxGroupId === allocation.mixedBoxGroupId);
        result.push({
          id: `mixed-${allocation.mixedBoxGroupId}`,
          productName: siblings.map(item => item.productName).filter((v, i, a) => a.indexOf(v) === i).join(' / '),
          lotNumber: siblings.map(item => item.lotNumber).join(' + '),
          quantity: siblings.reduce((sum, item) => sum + item.totalQuantity, 0),
          color: isometricColors[colorIndex(allocation.mixedBoxGroupId)],
        });
        continue;
      }
      const boxLoops = Math.min(Math.ceil(allocation.boxCount), remaining);
      for (let index = 0; index < boxLoops; index += 1) {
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
      const row = Math.floor(slot / columns);
      const positionInRow = slot % columns;
      const isSideways = positionInRow === 1 || positionInRow === 2;
      const boxWidth = (isSideways ? cartonDepth : cartonWidth) * rowPatternScale;
      const patternOffset = positionInRow === 0
        ? 0
        : positionInRow === 1
          ? cartonWidth
          : positionInRow === 2
            ? cartonWidth + cartonDepth
            : cartonWidth + cartonDepth * 2;
      const x0 = -loadWidth / 2 + patternOffset * rowPatternScale;
      return {
        ...box,
        depth: depthCount - 1 - row,
        layer,
        isSideways,
        x0,
        x1: x0 + boxWidth,
      };
    }).sort((a, b) => a.layer - b.layer || a.depth - b.depth || a.x0 - b.x0);
  }, [layerCapacity, loadWidth, pallet.allocations, rowPatternScale, visibleCount]);

  const palletPadding = 0.34;
  const palletXMin = -loadWidth / 2 - palletPadding;
  const palletXMax = loadWidth / 2 + palletPadding;
  const palletYMin = -loadDepth / 2 - palletPadding;
  const palletYMax = loadDepth / 2 + palletPadding;
  const palletThickness = 7;
  const palletTop = [
    project(palletXMin, palletYMin),
    project(palletXMax, palletYMin),
    project(palletXMax, palletYMax),
    project(palletXMin, palletYMax),
  ];
  const palletFront = [palletTop[3], palletTop[2], project(palletXMax, palletYMax, -palletThickness), project(palletXMin, palletYMax, -palletThickness)];
  const palletSide = [palletTop[1], palletTop[2], project(palletXMax, palletYMax, -palletThickness), project(palletXMax, palletYMin, -palletThickness)];
  const frontOpenings = [[-3.25, -1.05], [1.05, 3.25]];
  const sideOpenings = [[-3.25, -1.05], [1.05, 3.25]];
  const occupiedLayers = Array.from(
    new Set(visibleBoxes.map(box => box.layer)),
  ).sort((a, b) => a - b);

  return (
    <div className={cn('relative overflow-hidden rounded-xl border bg-gradient-to-b from-slate-50 to-slate-100 p-2 dark:from-slate-900 dark:to-slate-950', className)}>
      <svg viewBox={`0 0 ${width} ${height}`} className={cn('block w-full', compact ? 'h-[130px]' : 'h-[220px]')} role="img" aria-label={`${pallet.code} izometrik palet görünümü`}>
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
        <ellipse cx={originX} cy="179" rx="136" ry="5" fill="#0f172a" opacity="0.13" />
        <g filter={`url(#iso-shadow-${pallet.id})`}>
          <polygon points={isoPolygon(palletFront)} fill="#965b2f" stroke="#5f351c" strokeWidth="1.1" />
          <polygon points={isoPolygon(palletSide)} fill="#7d4828" stroke="#4b2918" strokeWidth="1.1" />
          <polygon points={isoPolygon(palletTop)} fill="#c58a50" stroke="#70401f" strokeWidth="1.2" />
          {Array.from({ length: 7 }).map((_, index) => {
            const y = palletYMin + ((index + 0.5) / 7) * (palletYMax - palletYMin);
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
        {occupiedLayers.map(layer => {
          const sheetZ = layer * boxHeight + 0.18;
          const sheetInset = 0.12;
          const sheetThickness = 0.9;
          const sheetFront = layer > 0 ? [
            project(-loadWidth / 2 - sheetInset, loadDepth / 2 + sheetInset, sheetZ),
            project(loadWidth / 2 + sheetInset, loadDepth / 2 + sheetInset, sheetZ),
            project(loadWidth / 2 + sheetInset, loadDepth / 2 + sheetInset, sheetZ - sheetThickness),
            project(-loadWidth / 2 - sheetInset, loadDepth / 2 + sheetInset, sheetZ - sheetThickness),
          ] : null;
          const sheetSide = layer > 0 ? [
            project(loadWidth / 2 + sheetInset, -loadDepth / 2 - sheetInset, sheetZ),
            project(loadWidth / 2 + sheetInset, loadDepth / 2 + sheetInset, sheetZ),
            project(loadWidth / 2 + sheetInset, loadDepth / 2 + sheetInset, sheetZ - sheetThickness),
            project(loadWidth / 2 + sheetInset, -loadDepth / 2 - sheetInset, sheetZ - sheetThickness),
          ] : null;
          const layerBoxes = visibleBoxes.filter(box => box.layer === layer);
          return (
            <React.Fragment key={`layer-${layer}`}>
              {sheetFront && <polygon points={isoPolygon(sheetFront)} fill="#c58b4f" stroke="#704522" strokeWidth="0.55" />}
              {sheetSide && <polygon points={isoPolygon(sheetSide)} fill="#a96f39" stroke="#643b20" strokeWidth="0.55" />}
              {layerBoxes.map(box => {
          const { x0, x1 } = box;
          const boxWidth = x1 - x0;
          const y0 = (box.depth - depthCount / 2) * cartonDepth;
          const y1 = y0 + cartonDepth;
          const bottomZ = box.layer * boxHeight;
          const topZ = bottomZ + boxHeight;
          const top = [project(x0, y0, topZ), project(x1, y0, topZ), project(x1, y1, topZ), project(x0, y1, topZ)];
          const front = [top[3], top[2], project(x1, y1, bottomZ), project(x0, y1, bottomZ)];
          const side = [top[1], top[2], project(x1, y1, bottomZ), project(x1, y0, bottomZ)];
          const tape = box.isSideways
            ? [project(x0, (y0 + y1) / 2 - 0.055, topZ + 0.05), project(x1, (y0 + y1) / 2 - 0.055, topZ + 0.05), project(x1, (y0 + y1) / 2 + 0.055, topZ + 0.05), project(x0, (y0 + y1) / 2 + 0.055, topZ + 0.05)]
            : [project((x0 + x1) / 2 - 0.055, y0, topZ + 0.05), project((x0 + x1) / 2 + 0.055, y0, topZ + 0.05), project((x0 + x1) / 2 + 0.055, y1, topZ + 0.05), project((x0 + x1) / 2 - 0.055, y1, topZ + 0.05)];
          const frontSeamTop = project((x0 + x1) / 2, y1, topZ);
          const frontSeamBottom = project((x0 + x1) / 2, y1, bottomZ);
          const sideSeamTop = project(x1, (y0 + y1) / 2, topZ);
          const sideSeamBottom = project(x1, (y0 + y1) / 2, bottomZ);
          const frontTape = [
            project(x0 + boxWidth * 0.78, y1, topZ),
            project(x0 + boxWidth * 0.88, y1, topZ),
            project(x0 + boxWidth * 0.88, y1, bottomZ),
            project(x0 + boxWidth * 0.78, y1, bottomZ),
          ];
          const label = [
            project(x0 + boxWidth * 0.12, y1, bottomZ + boxHeight * 0.76),
            project(x0 + boxWidth * 0.46, y1, bottomZ + boxHeight * 0.76),
            project(x0 + boxWidth * 0.46, y1, bottomZ + boxHeight * 0.25),
            project(x0 + boxWidth * 0.12, y1, bottomZ + boxHeight * 0.25),
          ];
          return (
            <g key={box.id}>
              <title>{`${box.productName} · Lot ${box.lotNumber} · ${box.quantity.toLocaleString('tr-TR')} adet`}</title>
              <polygon points={isoPolygon(front)} fill={box.color.left} stroke={box.color.stroke} strokeWidth="0.8" />
              <polygon points={isoPolygon(side)} fill={box.color.right} stroke={box.color.stroke} strokeWidth="0.8" />
              <polygon points={isoPolygon(top)} fill={box.color.top} stroke={box.color.stroke} strokeWidth="0.9" />
              <polygon points={isoPolygon(tape)} fill="#f2ddb8" opacity="0.72" />
              <polygon points={isoPolygon(frontTape)} fill="#fff7e6" opacity="0.38" />
              <path d={`M ${frontSeamTop[0]} ${frontSeamTop[1]} L ${frontSeamBottom[0]} ${frontSeamBottom[1]}`} stroke="#5f3a20" strokeOpacity="0.38" strokeWidth="0.65" />
              <path d={`M ${sideSeamTop[0]} ${sideSeamTop[1]} L ${sideSeamBottom[0]} ${sideSeamBottom[1]}`} stroke="#4a2c1a" strokeOpacity="0.32" strokeWidth="0.6" />
              <polygon points={isoPolygon(label)} fill="#fff8e8" stroke="#7c5a35" strokeWidth="0.35" opacity="0.92" />
            </g>
          );
              })}
            </React.Fragment>
          );
        })}
        {!visibleBoxes.length && <text x={originX} y={baseY - 20} textAnchor="middle" fill="#64748b" fontSize="10">Henüz koli yerleştirilmedi</text>}
        {totalBoxCount > visibleBoxes.length && <text x={width - 14} y="20" textAnchor="end" fill="#334155" fontSize="9" fontWeight="700">+{totalBoxCount - visibleBoxes.length} koli</text>}
      </svg>
      <div className="relative mt-1 flex items-center justify-between text-xs">
        <span className="font-mono font-semibold text-slate-700 dark:text-slate-200">{pallet.code}</span>
        <span className="rounded-full bg-background/90 px-2 py-1 font-semibold shadow-sm">{totalBoxCount.toLocaleString('tr-TR', { maximumFractionDigits: 2 })} koli</span>
      </div>
    </div>
  );
}
