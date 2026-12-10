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
  text: string;
};

const BOX_THEMES: Record<'partial' | 'full' | 'warning' | 'expired' | 'matched', BoxPalette> = {
  partial: { top: '#f3d9b1', front: '#c98e4e', side: '#a66d33', stroke: '#6f4524', text: '#3b200c' },
  full: { top: '#bfdbfe', front: '#3b82f6', side: '#1d4ed8', stroke: '#1e3a8a', text: '#0f172a' },
  warning: { top: '#fde68a', front: '#f59e0b', side: '#d97706', stroke: '#92400e', text: '#451a03' },
  expired: { top: '#fecaca', front: '#ef4444', side: '#b91c1c', stroke: '#7f1d1d', text: '#450a0a' },
  matched: { top: '#a7f3d0', front: '#10b981', side: '#047857', stroke: '#064e3b', text: '#022c22' },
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
  // Katlar doğrudan yukarı doğru (Z ekseninde) yükselir
  const layerStepZ = 34;
  const boxHeight = 31;
  const extraTopSpace = activeLayerIndex * layerStepZ;
  const width = 580;
  const height = 390 + extraTopSpace;
  const originX = 290;
  const baseY = 205 + extraTopSpace;
  const scaleX = 48;
  const scaleY = 24.5;

  /**
   * Önden 3D perspektif projeksiyonu (tam önden hafif yukarıdan bakış):
   * - Paletin ön yüzü ekrana yatay paraleldir.
   * - Arkaya doğru (y azaldıkça) hafif perspektif daralması ile gerçekçi 3D derinlik verir.
   */
  const project = (x: number, y: number, z = 0): [number, number] => {
    const depthFactor = 1 - (5.45 - y) * 0.022;
    return [
      originX + x * scaleX * depthFactor,
      baseY + y * scaleY - z,
    ];
  };

  // Ahşap Euro palet sınırları
  const pxMin = -5.2;
  const pxMax = 5.2;
  const pyMin = -5.45;
  const pyMax = 5.45;
  const pThick = 16;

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

  // Arkadan öne (y küçükten büyüğe), sonra dıştan merkeze (|x| büyükten küçüğe) 3D çizim sırası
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
    <div className="relative overflow-hidden rounded-xl border bg-gradient-to-b from-slate-50 to-slate-100/90 p-2 dark:from-slate-900 dark:to-slate-950">
      <svg
        viewBox={`0 0 ${width} ${height}`}
        className="block h-auto w-full select-none"
        role="img"
        aria-label={`${pallet.name} ${layer} katı önden 3D şahit numune paleti`}
      >
        <defs>
          <linearGradient id={`wp-bg-${pallet.id}`} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="#dbeafe" stopOpacity="0.45" />
            <stop offset="1" stopColor="#cbd5e1" stopOpacity="0.06" />
          </linearGradient>
          <filter id={`wp-shadow-${pallet.id}`} x="-15%" y="-15%" width="130%" height="140%">
            <feDropShadow dx="0" dy="6" stdDeviation="5" floodColor="#0f172a" floodOpacity="0.18" />
          </filter>
        </defs>

        <rect width={width} height={height} rx="14" fill={`url(#wp-bg-${pallet.id})`} />
        <ellipse cx={originX} cy={height - 16} rx="245" ry="9" fill="#0f172a" opacity="0.13" />

        {/* Ahşap Euro Palet Tabanı (Önden 3D) */}
        <g filter={`url(#wp-shadow-${pallet.id})`}>
          <polygon points={poly(palletTop)} fill="#c58a50" stroke="#70401f" strokeWidth="1.3" />
          {Array.from({ length: 8 }).map((_, idx) => {
            const y = pyMin + ((idx + 0.5) / 8) * (pyMax - pyMin);
            const start = project(pxMin + 0.1, y, 0.2);
            const end = project(pxMax - 0.1, y, 0.2);
            return <path key={`slat-${idx}`} d={`M ${start[0]} ${start[1]} L ${end[0]} ${end[1]}`} stroke="#754522" strokeWidth="1" strokeOpacity="0.5" />;
          })}
          {/* Palet ön ahşap yüzü */}
          <polygon points={poly(palletFront)} fill="#94592e" stroke="#5f351c" strokeWidth="1.3" />
          {/* 2 Forklift açıklığı */}
          {[[-3.6, -1.0], [1.0, 3.6]].map(([x0, x1], idx) => (
            <polygon
              key={`f-open-${idx}`}
              points={poly([project(x0, pyMax, -3), project(x1, pyMax, -3), project(x1, pyMax, -12.5), project(x0, pyMax, -12.5)])}
              fill="#2b170e"
              opacity="0.92"
            />
          ))}
          {/* Alt tahta şeridi */}
          <polygon
            points={poly([project(pxMin + 0.05, pyMax, -13), project(pxMax - 0.05, pyMax, -13), project(pxMax - 0.05, pyMax, -17.5), project(pxMin + 0.05, pyMax, -17.5)])}
            fill="#764324"
            stroke="#4b2918"
            strokeWidth="1"
          />
        </g>

        {/* Katlar: Alttan Üste (A -> B -> C ...) */}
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
            project(pxMax - inset, pyMax - inset, layerBaseZ - 2.2),
            project(pxMin + inset, pyMax - inset, layerBaseZ - 2.2),
          ] : null;

          return (
            <React.Fragment key={`layer-${layerLetter}`}>
              {sepTop && (
                <g opacity={isCurrentLayer ? 0.52 : 0.78}>
                  <polygon points={poly(sepTop)} fill="#d6a76c" stroke="#8a5a2b" strokeWidth="0.7" />
                  {sepFront && <polygon points={poly(sepFront)} fill="#b37f44" stroke="#704522" strokeWidth="0.6" />}
                </g>
              )}

              {/* Paletin ortasındaki boş alan göstergesi */}
              {isCurrentLayer && (
                <g>
                  <polygon
                    points={poly([
                      project(-1.72, -1.9, layerBaseZ + 0.4),
                      project(1.72, -1.9, layerBaseZ + 0.4),
                      project(1.72, 1.9, layerBaseZ + 0.4),
                      project(-1.72, 1.9, layerBaseZ + 0.4),
                    ])}
                    fill="#0f172a"
                    fillOpacity="0.04"
                    stroke="#94a3b8"
                    strokeOpacity="0.45"
                    strokeWidth="0.9"
                    strokeDasharray="4 3"
                  />
                  <text
                    x={project(0, 0, layerBaseZ + 0.5)[0]}
                    y={project(0, 0, layerBaseZ + 0.5)[1] + 3}
                    textAnchor="middle"
                    fill="#64748b"
                    fontSize="8.5"
                    fontWeight="600"
                    opacity="0.65"
                  >
                    ORTA BOŞ
                  </text>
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

                // İç yan yüz (perspektifte soldaki kolilerin sağ yüzü, sağdaki kolilerin sol yüzü görünür)
                const cx = (slot.x0 + slot.x1) / 2;
                const showRightSide = cx < -0.05;
                const showLeftSide = cx > 0.05;

                // BOŞ KONUM: Hayalet (yarı saydam ince 3D çerçeve)
                if (!isOccupied) {
                  const ghostH = 13;
                  const bZ = layerBaseZ + (isSelected ? 4 : 0);
                  const tZ = bZ + ghostH;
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
                  const center = project(cx, (slot.y0 + slot.y1) / 2, tZ);

                  return (
                    <g
                      key={slotCode}
                      onClick={() => onSelectSlot(slotCode)}
                      className="cursor-pointer transition-opacity hover:opacity-100"
                      opacity={isSelected ? 0.96 : 0.45}
                    >
                      <title>{`${slotCode} · Boş konum (numune yerleştirmek için tıklayın)`}</title>
                      {sidePoly && (
                        <polygon
                          points={poly(sidePoly)}
                          fill={isSelected ? '#93c5fd' : '#cbd5e1'}
                          fillOpacity={isSelected ? 0.45 : 0.14}
                          stroke={isSelected ? '#2563eb' : '#64748b'}
                          strokeWidth={isSelected ? 1.5 : 0.75}
                          strokeDasharray="3 2.5"
                        />
                      )}
                      <polygon
                        points={poly(front)}
                        fill={isSelected ? '#bfdbfe' : '#e2e8f0'}
                        fillOpacity={isSelected ? 0.45 : 0.16}
                        stroke={isSelected ? '#2563eb' : '#64748b'}
                        strokeWidth={isSelected ? 1.6 : 0.8}
                        strokeDasharray="3 2.5"
                      />
                      <polygon
                        points={poly(top)}
                        fill={isSelected ? '#dbeafe' : '#ffffff'}
                        fillOpacity={isSelected ? 0.65 : 0.25}
                        stroke={isSelected ? '#2563eb' : '#64748b'}
                        strokeWidth={isSelected ? 1.8 : 0.9}
                        strokeDasharray="3 2.5"
                      />
                      <text
                        x={center[0]}
                        y={center[1] + 3}
                        textAnchor="middle"
                        fill={isSelected ? '#1d4ed8' : '#334155'}
                        fontSize="9"
                        fontWeight="700"
                        style={{ pointerEvents: 'none' }}
                      >
                        {slotCode}
                      </text>
                    </g>
                  );
                }

                // DOLU KONUM: İri 3D Karton Koli (Önden 3D)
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

                const lift = isSelected ? 6 : 0;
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
                const center = project(cx, (slot.y0 + slot.y1) / 2, tZ);

                const isVertical = slot.zone === 'middle' || slot.zone === 'front';
                const tape = isVertical
                  ? [
                      project(slot.x0 + 0.06, (slot.y0 + slot.y1) / 2 - 0.16, tZ + 0.2),
                      project(slot.x1 - 0.06, (slot.y0 + slot.y1) / 2 - 0.16, tZ + 0.2),
                      project(slot.x1 - 0.06, (slot.y0 + slot.y1) / 2 + 0.16, tZ + 0.2),
                      project(slot.x0 + 0.06, (slot.y0 + slot.y1) / 2 + 0.16, tZ + 0.2),
                    ]
                  : [
                      project(cx - 0.16, slot.y0 + 0.05, tZ + 0.2),
                      project(cx + 0.16, slot.y0 + 0.05, tZ + 0.2),
                      project(cx + 0.16, slot.y1 - 0.05, tZ + 0.2),
                      project(cx - 0.16, slot.y1 - 0.05, tZ + 0.2),
                    ];

                const boxW = slot.x1 - slot.x0;
                const frontLabel = [
                  project(slot.x0 + boxW * 0.14, slot.y1, bZ + boxHeight * 0.74),
                  project(slot.x0 + boxW * 0.54, slot.y1, bZ + boxHeight * 0.74),
                  project(slot.x0 + boxW * 0.54, slot.y1, bZ + boxHeight * 0.26),
                  project(slot.x0 + boxW * 0.14, slot.y1, bZ + boxHeight * 0.26),
                ];

                const tooltipText = `${slotCode} · ${items.length} lot · ${qty.toLocaleString('tr-TR')}/${capacity.toLocaleString('tr-TR')} adet (${items.map(i => i.lotNumber).join(', ')})`;

                return (
                  <g
                    key={slotCode}
                    onClick={() => isCurrentLayer && onSelectSlot(slotCode)}
                    className={isCurrentLayer ? 'cursor-pointer transition-opacity hover:opacity-95' : ''}
                    opacity={isCurrentLayer ? 1 : 0.85}
                  >
                    <title>{tooltipText}</title>
                    {sidePoly && (
                      <polygon points={poly(sidePoly)} fill={theme.side} stroke={isSelected ? '#2563eb' : theme.stroke} strokeWidth={isSelected ? 1.8 : 0.9} />
                    )}
                    <polygon points={poly(front)} fill={theme.front} stroke={isSelected ? '#2563eb' : theme.stroke} strokeWidth={isSelected ? 2 : 1} />
                    <polygon points={poly(top)} fill={theme.top} stroke={isSelected ? '#2563eb' : theme.stroke} strokeWidth={isSelected ? 2.2 : 1.1} />
                    <polygon points={poly(tape)} fill="#fff8eb" opacity="0.58" />
                    <polygon points={poly(frontLabel)} fill="#fffaf0" stroke="#7c5a35" strokeWidth="0.45" opacity="0.92" />
                    {isCurrentLayer && (
                      <>
                        <text
                          x={center[0]}
                          y={center[1] + 3}
                          textAnchor="middle"
                          fill={isSelected ? '#1d4ed8' : theme.text}
                          fontSize="9.5"
                          fontWeight="800"
                          style={{ pointerEvents: 'none' }}
                        >
                          {slotCode}
                        </text>
                        {isVertical && (
                          <text
                            x={center[0]}
                            y={center[1] + 14}
                            textAnchor="middle"
                            fill={theme.text}
                            fontSize="7.8"
                            fontWeight="700"
                            opacity="0.88"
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

      {/* Renk Açıklaması */}
      <div className="mt-1.5 flex flex-wrap items-center justify-between gap-2 px-1 text-[11px] text-muted-foreground">
        <span className="font-mono font-semibold text-foreground">{pallet.code} · {layer} Katı ({activeLayerIndex + 1}. Kat · 22 Koli)</span>
        <div className="flex flex-wrap items-center gap-2.5">
          <LegendDot color="bg-slate-100 border-slate-400 border-dashed" label="Boş (Hayalet)" />
          <LegendDot color="bg-amber-300 border-amber-700" label="Kısmi Koli" />
          <LegendDot color="bg-blue-400 border-blue-800" label="Dolu Koli" />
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
