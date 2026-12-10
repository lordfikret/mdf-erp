"use client"

import * as React from 'react';
import {
  WITNESS_PALLET_22_SLOTS,
  getSlotExpiryStatus,
  getSlotQuantity,
  type WitnessStoragePallet,
  type WitnessStorageSettings,
} from '@/lib/witness-pallet-storage';
import { cn } from '@/lib/utils';

type BoxPalette = {
  top: string;
  front: string;
  side: string;
  stroke: string;
  accent: string;
};

const BOX_THEMES: Record<'partial' | 'full' | 'warning' | 'expired' | 'matched', BoxPalette> = {
  partial: { top: '#f5dfb8', front: '#d49a5a', side: '#b07639', stroke: '#784a1e', accent: '#fff7e6' },
  full: { top: '#dbeafe', front: '#3b82f6', side: '#1d4ed8', stroke: '#1e3a8a', accent: '#eff6ff' },
  warning: { top: '#fef08a', front: '#f59e0b', side: '#d97706', stroke: '#92400e', accent: '#fefce8' },
  expired: { top: '#fecaca', front: '#ef4444', side: '#b91c1c', stroke: '#7f1d1d', accent: '#fef2f2' },
  matched: { top: '#a7f3d0', front: '#10b981', side: '#047857', stroke: '#064e3b', accent: '#ecfdf5' },
};

const poly = (points: Array<[number, number]>) => points.map(([x, y]) => `${x.toFixed(1)},${y.toFixed(1)}`).join(' ');

export function IsometricWitnessPallet({
  pallet,
  layer,
  settings,
  selectedSlotCode,
  matchedSlotCodes,
  onSelectSlot,
}: {
  pallet: WitnessStoragePallet;
  layer: string;
  settings: WitnessStorageSettings;
  selectedSlotCode: string | null;
  matchedSlotCodes?: Set<string>;
  onSelectSlot: (slotCode: string) => void;
}) {
  const activeLayerIndex = Math.max(0, pallet.layers.indexOf(layer));
  // Her kolinin yüksekliği (20px) satır adımından (30px) küçük tutulduğu için hiçbir koli arkasındakini örtmez!
  const layerStepZ = 23;
  const boxHeight = 20;
  const extraTopSpace = activeLayerIndex * layerStepZ;
  const width = 600;
  const height = 395 + extraTopSpace;
  const originX = 300;
  const baseY = 200 + extraTopSpace;
  const scaleX = 50;
  const scaleY = 27;

  const project = (x: number, y: number, z = 0): [number, number] => {
    const depthFactor = 1 - (5.45 - y) * 0.02;
    return [
      originX + x * scaleX * depthFactor,
      baseY + y * scaleY - z,
    ];
  };

  const pxMin = -5.2;
  const pxMax = 5.2;
  const pyMin = -5.45;
  const pyMax = 5.45;
  const pThick = 15;

  const palletTop = [
    project(pxMin, pyMin),
    project(pxMax, pyMin),
    project(pxMax, pyMax),
    project(pxMin, pyMax),
  ];
  const palletFront = [
    palletTop[3],
    palletTop[2],
    project(pxMax, pyMax, -pThick),
    project(pxMin, pyMax, -pThick),
  ];

  const orderedSlots = React.useMemo(
    () =>
      [...WITNESS_PALLET_22_SLOTS].sort((a, b) => {
        const yDiff = a.y1 - b.y1;
        if (Math.abs(yDiff) > 0.05) return yDiff;
        return Math.abs((b.x0 + b.x1) / 2) - Math.abs((a.x0 + a.x1) / 2);
      }),
    []
  );

  const visibleLayers = pallet.layers.slice(0, activeLayerIndex + 1);
  const capacity = Math.max(1, settings.boxCapacity || 1000);

  return (
    <div className="relative overflow-hidden rounded-xl border bg-gradient-to-b from-slate-50 via-white to-slate-100/80 p-2.5 dark:from-slate-900 dark:via-slate-900/95 dark:to-slate-950">
      <svg
        viewBox={`0 0 ${width} ${height}`}
        className="mx-auto block w-full max-w-[490px] select-none"
        role="img"
        aria-label={`${pallet.name} ${layer} katı önden 3D şahit numune paleti`}
      >
        <defs>
          <radialGradient id={`wp-bg-${pallet.id}`} cx="50%" cy="45%" r="60%">
            <stop offset="0%" stopColor="#eff6ff" stopOpacity="0.85" />
            <stop offset="100%" stopColor="#e2e8f0" stopOpacity="0.18" />
          </radialGradient>
          <filter id={`wp-shadow-${pallet.id}`} x="-15%" y="-15%" width="130%" height="140%">
            <feDropShadow dx="0" dy="6" stdDeviation="5" floodColor="#0f172a" floodOpacity="0.16" />
          </filter>
          <filter id={`wp-glow-${pallet.id}`} x="-20%" y="-20%" width="140%" height="140%">
            <feDropShadow dx="0" dy="2" stdDeviation="2.5" floodColor="#2563eb" floodOpacity="0.45" />
          </filter>
        </defs>

        <rect width={width} height={height} rx="14" fill={`url(#wp-bg-${pallet.id})`} />
        <ellipse cx={originX} cy={height - 14} rx="252" ry="8" fill="#0f172a" opacity="0.1" />

        {/* Ahşap Euro Palet Tabanı */}
        <g filter={`url(#wp-shadow-${pallet.id})`}>
          <polygon points={poly(palletTop)} fill="#cfa06a" stroke="#7c4a21" strokeWidth="1.2" />
          {Array.from({ length: 9 }).map((_, idx) => {
            const y = pyMin + ((idx + 0.5) / 9) * (pyMax - pyMin);
            const start = project(pxMin + 0.08, y, 0.2);
            const end = project(pxMax - 0.08, y, 0.2);
            return <path key={`slat-${idx}`} d={`M ${start[0]} ${start[1]} L ${end[0]} ${end[1]}`} stroke="#855127" strokeWidth="0.9" strokeOpacity="0.4" />;
          })}
          <polygon points={poly(palletFront)} fill="#9b6032" stroke="#5f351c" strokeWidth="1.2" />
          {[[-3.65, -0.95], [0.95, 3.65]].map(([x0, x1], idx) => (
            <polygon
              key={`f-open-${idx}`}
              points={poly([project(x0, pyMax, -2.5), project(x1, pyMax, -2.5), project(x1, pyMax, -12), project(x0, pyMax, -12)])}
              fill="#26140c"
              opacity="0.9"
            />
          ))}
          <polygon
            points={poly([project(pxMin + 0.04, pyMax, -12.5), project(pxMax - 0.04, pyMax, -12.5), project(pxMax - 0.04, pyMax, -16.5), project(pxMin + 0.04, pyMax, -16.5)])}
            fill="#7a4525"
            stroke="#4b2918"
            strokeWidth="0.9"
          />
        </g>

        {/* Katlar: Alttan Üste */}
        {visibleLayers.map((layerLetter, layerIdx) => {
          const isCurrentLayer = layerIdx === activeLayerIndex;
          const layerBaseZ = layerIdx * layerStepZ;
          const inset = 0.08;
          const sepTop = layerIdx > 0 ? [
            project(pxMin + inset, pyMin + inset, layerBaseZ),
            project(pxMax - inset, pyMin + inset, layerBaseZ),
            project(pxMax - inset, pyMax - inset, layerBaseZ),
            project(pxMin + inset, pyMax - inset, layerBaseZ),
          ] : null;
          const sepFront = layerIdx > 0 ? [
            project(pxMin + inset, pyMax - inset, layerBaseZ),
            project(pxMax - inset, pyMax - inset, layerBaseZ),
            project(pxMax - inset, pyMax - inset, layerBaseZ - 2),
            project(pxMin + inset, pyMax - inset, layerBaseZ - 2),
          ] : null;

          return (
            <React.Fragment key={`layer-${layerLetter}`}>
              {sepTop && (
                <g opacity={isCurrentLayer ? 0.55 : 0.8}>
                  <polygon points={poly(sepTop)} fill="#d9ad74" stroke="#8a5a2b" strokeWidth="0.7" />
                  {sepFront && <polygon points={poly(sepFront)} fill="#b37f44" stroke="#704522" strokeWidth="0.6" />}
                </g>
              )}

              {orderedSlots.map(slot => {
                const slotCode = `${layerLetter}${slot.slotNumber}`;
                const items = pallet.slots?.[slotCode] || [];
                const qty = getSlotQuantity(items);
                const isOccupied = items.length > 0;

                if (!isCurrentLayer && !isOccupied) return null;

                const isSelected = isCurrentLayer && selectedSlotCode === slotCode;
                const isMatched = Boolean(matchedSlotCodes?.has(slotCode));
                const expiry = getSlotExpiryStatus(items, settings.warningDaysBeforeExpiry);
                const isFull = qty >= capacity;

                const cx = (slot.x0 + slot.x1) / 2;
                const cy = (slot.y0 + slot.y1) / 2;
                const showRightSide = cx < -0.05;
                const showLeftSide = cx > 0.05;

                // BOŞ KONUM: Zarif yarı saydam hayalet konum + net etiket
                if (!isOccupied) {
                  const ghostH = 6;
                  const bZ = layerBaseZ + (isSelected ? 3 : 0);
                  const tZ = bZ + ghostH;
                  const top = [
                    project(slot.x0, slot.y0, tZ),
                    project(slot.x1, slot.y0, tZ),
                    project(slot.x1, slot.y1, tZ),
                    project(slot.x0, slot.y1, tZ),
                  ];
                  const front = [top[3], top[2], project(slot.x1, slot.y1, bZ), project(slot.x0, slot.y1, bZ)];
                  const center = project(cx, cy, tZ);

                  return (
                    <g
                      key={slotCode}
                      onClick={() => onSelectSlot(slotCode)}
                      className="cursor-pointer"
                      filter={isSelected ? `url(#wp-glow-${pallet.id})` : undefined}
                    >
                      <title>{`${slotCode} · Boş konum (numune yerleştirmek için tıklayın)`}</title>
                      <polygon
                        points={poly(front)}
                        fill={isSelected ? '#93c5fd' : '#e2e8f0'}
                        fillOpacity={isSelected ? 0.55 : 0.2}
                        stroke={isSelected ? '#2563eb' : '#64748b'}
                        strokeOpacity={isSelected ? 1 : 0.45}
                        strokeWidth={isSelected ? 1.5 : 0.75}
                        strokeDasharray="3 2.5"
                      />
                      <polygon
                        points={poly(top)}
                        fill={isSelected ? '#dbeafe' : '#ffffff'}
                        fillOpacity={isSelected ? 0.85 : 0.35}
                        stroke={isSelected ? '#2563eb' : '#64748b'}
                        strokeOpacity={isSelected ? 1 : 0.55}
                        strokeWidth={isSelected ? 1.8 : 0.85}
                        strokeDasharray="3 2.5"
                      />
                      <text
                        x={center[0]}
                        y={center[1] + 3.5}
                        textAnchor="middle"
                        fill={isSelected ? '#1d4ed8' : '#1e293b'}
                        stroke="#ffffff"
                        strokeWidth="2.8"
                        paintOrder="stroke"
                        fontSize="10.5"
                        fontWeight="800"
                        style={{ pointerEvents: 'none' }}
                      >
                        {slotCode}
                      </text>
                    </g>
                  );
                }

                // DOLU KONUM: Temiz, örtüşmeyen 3D karton koli
                const themeKey = isMatched
                  ? 'matched'
                  : expiry === 'expired'
                    ? 'expired'
                    : expiry === 'warning'
                      ? 'warning'
                      : isFull
                        ? 'full'
                        : 'partial';
                const theme = BOX_THEMES[themeKey];

                const lift = isSelected ? 4 : 0;
                const bZ = layerBaseZ + lift;
                const tZ = bZ + boxHeight;

                const top = [
                  project(slot.x0, slot.y0, tZ),
                  project(slot.x1, slot.y0, tZ),
                  project(slot.x1, slot.y1, tZ),
                  project(slot.x0, slot.y1, tZ),
                ];
                const front = [top[3], top[2], project(slot.x1, slot.y1, bZ), project(slot.x0, slot.y1, bZ)];
                const sidePoly = showRightSide
                  ? [top[1], top[2], project(slot.x1, slot.y1, bZ), project(slot.x1, slot.y0, bZ)]
                  : showLeftSide
                    ? [top[0], top[3], project(slot.x0, slot.y1, bZ), project(slot.x0, slot.y0, bZ)]
                    : null;
                const center = project(cx, cy, tZ);

                const isVertical = slot.zone === 'middle' || slot.zone === 'front';
                const tape = isVertical
                  ? [
                      project(slot.x0 + 0.08, cy - 0.14, tZ + 0.2),
                      project(slot.x1 - 0.08, cy - 0.14, tZ + 0.2),
                      project(slot.x1 - 0.08, cy + 0.14, tZ + 0.2),
                      project(slot.x0 + 0.08, cy + 0.14, tZ + 0.2),
                    ]
                  : [
                      project(cx - 0.14, slot.y0 + 0.06, tZ + 0.2),
                      project(cx + 0.14, slot.y0 + 0.06, tZ + 0.2),
                      project(cx + 0.14, slot.y1 - 0.06, tZ + 0.2),
                      project(cx - 0.14, slot.y1 - 0.06, tZ + 0.2),
                    ];

                const boxW = slot.x1 - slot.x0;
                const frontLabel = [
                  project(slot.x0 + boxW * 0.15, slot.y1, bZ + boxHeight * 0.74),
                  project(slot.x0 + boxW * 0.52, slot.y1, bZ + boxHeight * 0.74),
                  project(slot.x0 + boxW * 0.52, slot.y1, bZ + boxHeight * 0.26),
                  project(slot.x0 + boxW * 0.15, slot.y1, bZ + boxHeight * 0.26),
                ];

                const tooltipText = `${slotCode} · ${items.length} lot · ${qty.toLocaleString('tr-TR')}/${capacity.toLocaleString('tr-TR')} adet (${items.map(i => i.lotNumber).join(', ')})`;

                return (
                  <g
                    key={slotCode}
                    onClick={() => isCurrentLayer && onSelectSlot(slotCode)}
                    className={isCurrentLayer ? 'cursor-pointer' : ''}
                    opacity={isCurrentLayer ? 1 : 0.82}
                    filter={isSelected ? `url(#wp-glow-${pallet.id})` : undefined}
                  >
                    <title>{tooltipText}</title>
                    {sidePoly && (
                      <polygon points={poly(sidePoly)} fill={theme.side} stroke={isSelected ? '#2563eb' : theme.stroke} strokeWidth={isSelected ? 1.6 : 0.85} />
                    )}
                    <polygon points={poly(front)} fill={theme.front} stroke={isSelected ? '#2563eb' : theme.stroke} strokeWidth={isSelected ? 1.8 : 0.95} />
                    <polygon points={poly(top)} fill={theme.top} stroke={isSelected ? '#2563eb' : theme.stroke} strokeWidth={isSelected ? 2 : 1} />
                    <polygon points={poly(tape)} fill={theme.accent} opacity="0.55" />
                    <polygon points={poly(frontLabel)} fill="#ffffff" stroke="#7c5a35" strokeWidth="0.4" opacity="0.88" />
                    {isCurrentLayer && (
                      <>
                        <text
                          x={center[0]}
                          y={center[1] + 3.5}
                          textAnchor="middle"
                          fill={isSelected ? '#1d4ed8' : '#0f172a'}
                          stroke="#ffffff"
                          strokeWidth="3"
                          paintOrder="stroke"
                          fontSize="11"
                          fontWeight="900"
                          style={{ pointerEvents: 'none' }}
                        >
                          {slotCode}
                        </text>
                        {isVertical && (
                          <text
                            x={center[0]}
                            y={center[1] + 15.5}
                            textAnchor="middle"
                            fill="#0f172a"
                            stroke="#ffffff"
                            strokeWidth="2.4"
                            paintOrder="stroke"
                            fontSize="8.5"
                            fontWeight="800"
                            style={{ pointerEvents: 'none' }}
                          >
                            {qty.toLocaleString('tr-TR')} ad
                          </text>
                        )}
                      </>
                    )}
                  </g>
                );
              })}
            </React.Fragment>
          );
        })}
      </svg>

      {/* Alt Bilgi & Renk Açıklaması */}
      <div className="mt-2 flex flex-wrap items-center justify-between gap-2 border-t pt-2 px-1 text-[11px] text-muted-foreground">
        <span className="font-mono font-semibold text-foreground">{pallet.code} · {layer} Katı ({activeLayerIndex + 1}. Kat)</span>
        <div className="flex flex-wrap items-center gap-3">
          <LegendDot color="bg-white border-slate-400 border-dashed" label="Boş" />
          <LegendDot color="bg-amber-300 border-amber-700" label="Kısmi" />
          <LegendDot color="bg-blue-400 border-blue-800" label="Dolu" />
          <LegendDot color="bg-emerald-400 border-emerald-700" label="Arama" />
          <LegendDot color="bg-red-400 border-red-800" label="Süre Doldu" />
        </div>
      </div>
    </div>
  );
}

function LegendDot({ color, label }: { color: string; label: string }) {
  return (
    <span className="inline-flex items-center gap-1">
      <span className={cn('h-2.5 w-2.5 rounded-sm border', color)} />
      {label}
    </span>
  );
}
