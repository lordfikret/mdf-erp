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
  left: string;
  right: string;
  stroke: string;
  text: string;
};

const BOX_THEMES: Record<'partial' | 'full' | 'warning' | 'expired' | 'matched', BoxPalette> = {
  partial: { top: '#efd5aa', left: '#cd9658', right: '#ae7439', stroke: '#6f4524', text: '#3b200c' },
  full: { top: '#bfdbfe', left: '#3b82f6', right: '#1d4ed8', stroke: '#1e3a8a', text: '#0f172a' },
  warning: { top: '#fde68a', left: '#f59e0b', right: '#d97706', stroke: '#92400e', text: '#451a03' },
  expired: { top: '#fecaca', left: '#ef4444', right: '#b91c1c', stroke: '#7f1d1d', text: '#450a0a' },
  matched: { top: '#a7f3d0', left: '#10b981', right: '#047857', stroke: '#064e3b', text: '#022c22' },
};

const isoPolygon = (points: Array<[number, number]>) => points.map(([x, y]) => `${x.toFixed(1)},${y.toFixed(1)}`).join(' ');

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
  // Katlar üste çıktıkça görünüm yüksekliği dinamik artar
  const layerStepZ = 34;
  const boxHeight = 32;
  const extraTopSpace = activeLayerIndex * layerStepZ;
  const width = 580;
  const height = 385 + extraTopSpace;
  const originX = 290;
  const baseY = 205 + extraTopSpace;
  const scaleX = 25.5;
  const scaleY = 12.6;

  const project = (x: number, y: number, z = 0): [number, number] => [
    originX + (x - y) * scaleX,
    baseY + (x + y) * scaleY - z,
  ];

  // Ahşap Euro palet sınırları
  const pxMin = -5.2;
  const pxMax = 5.2;
  const pyMin = -5.45;
  const pyMax = 5.45;
  const pThick = 12;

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
  const palletSide = [
    palletTop[1],
    palletTop[2],
    project(pxMax, pyMax, -pThick),
    project(pxMax, pyMin, -pThick),
  ];

  // Arkadan öne doğru doğru 3D çizim sırası (painter's algorithm)
  const orderedSlots = React.useMemo(
    () =>
      [...WITNESS_PALLET_22_SLOTS].sort((a, b) => {
        const depthA = (a.x0 + a.x1) / 2 + (a.y0 + a.y1) / 2;
        const depthB = (b.x0 + b.x1) / 2 + (b.y0 + b.y1) / 2;
        return depthA - depthB;
      }),
    []
  );

  // Aktif kata kadar olan katları alttan üste çiz (A -> B -> C ...)
  const visibleLayers = pallet.layers.slice(0, activeLayerIndex + 1);
  const capacity = Math.max(1, settings.boxCapacity || 1000);

  return (
    <div className="relative overflow-hidden rounded-xl border bg-gradient-to-b from-slate-50 to-slate-100/90 p-2 dark:from-slate-900 dark:to-slate-950">
      <svg
        viewBox={`0 0 ${width} ${height}`}
        className="block h-auto w-full select-none"
        role="img"
        aria-label={`${pallet.name} ${layer} katı 3D izometrik şahit numune paleti`}
      >
        <defs>
          <linearGradient id={`wp-bg-${pallet.id}`} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="#dbeafe" stopOpacity="0.45" />
            <stop offset="1" stopColor="#cbd5e1" stopOpacity="0.06" />
          </linearGradient>
          <filter id={`wp-shadow-${pallet.id}`} x="-20%" y="-20%" width="140%" height="150%">
            <feDropShadow dx="0" dy="6" stdDeviation="5" floodColor="#0f172a" floodOpacity="0.18" />
          </filter>
        </defs>

        <rect width={width} height={height} rx="14" fill={`url(#wp-bg-${pallet.id})`} />
        <ellipse cx={originX} cy={height - 20} rx="220" ry="10" fill="#0f172a" opacity="0.12" />

        {/* Ahşap Euro Palet Tabanı */}
        <g filter={`url(#wp-shadow-${pallet.id})`}>
          <polygon points={isoPolygon(palletFront)} fill="#965b2f" stroke="#5f351c" strokeWidth="1.2" />
          <polygon points={isoPolygon(palletSide)} fill="#7d4828" stroke="#4b2918" strokeWidth="1.2" />
          <polygon points={isoPolygon(palletTop)} fill="#c58a50" stroke="#70401f" strokeWidth="1.3" />
          {Array.from({ length: 8 }).map((_, idx) => {
            const y = pyMin + ((idx + 0.5) / 8) * (pyMax - pyMin);
            const start = project(pxMin + 0.12, y, 0.3);
            const end = project(pxMax - 0.12, y, 0.3);
            return <path key={`slat-${idx}`} d={`M ${start[0]} ${start[1]} L ${end[0]} ${end[1]}`} stroke="#754522" strokeWidth="1" strokeOpacity="0.55" />;
          })}
          {[[-3.5, -1.1], [1.1, 3.5]].map(([x0, x1], idx) => (
            <polygon
              key={`f-open-${idx}`}
              points={isoPolygon([project(x0, pyMax, -2), project(x1, pyMax, -2), project(x1, pyMax, -10), project(x0, pyMax, -10)])}
              fill="#2f1a10"
              opacity="0.9"
            />
          ))}
          {[[-3.6, -1.2], [1.2, 3.6]].map(([y0, y1], idx) => (
            <polygon
              key={`s-open-${idx}`}
              points={isoPolygon([project(pxMax, y0, -2), project(pxMax, y1, -2), project(pxMax, y1, -10), project(pxMax, y0, -10)])}
              fill="#26150d"
              opacity="0.9"
            />
          ))}
          <polygon
            points={isoPolygon([project(pxMin + 0.1, pyMax, -12), project(pxMax - 0.1, pyMax, -12), project(pxMax - 0.1, pyMax, -17), project(pxMin + 0.1, pyMax, -17)])}
            fill="#7a4527"
            stroke="#4b2918"
            strokeWidth="1"
          />
          <polygon
            points={isoPolygon([project(pxMax, pyMin + 0.1, -12), project(pxMax, pyMax - 0.1, -12), project(pxMax, pyMax - 0.1, -17), project(pxMax, pyMin + 0.1, -17)])}
            fill="#64371f"
            stroke="#3c2115"
            strokeWidth="1"
          />
        </g>

        {/* Katlar: Alttan Üste (A -> B -> C ...) */}
        {visibleLayers.map((layerLetter, layerIdx) => {
          const isCurrentLayer = layerIdx === activeLayerIndex;
          const layerBaseZ = layerIdx * layerStepZ;
          const sheetInset = 0.08;
          const sepTop = layerIdx > 0 ? [
            project(pxMin + sheetInset, pyMin + sheetInset, layerBaseZ),
            project(pxMax - sheetInset, pyMin + sheetInset, layerBaseZ),
            project(pxMax - sheetInset, pyMax - sheetInset, layerBaseZ),
            project(pxMin + sheetInset, pyMax - sheetInset, layerBaseZ),
          ] : null;
          const sepFront = layerIdx > 0 ? [
            project(pxMin + sheetInset, pyMax - sheetInset, layerBaseZ),
            project(pxMax - sheetInset, pyMax - sheetInset, layerBaseZ),
            project(pxMax - sheetInset, pyMax - sheetInset, layerBaseZ - 1.8),
            project(pxMin + sheetInset, pyMax - sheetInset, layerBaseZ - 1.8),
          ] : null;
          const sepSide = layerIdx > 0 ? [
            project(pxMax - sheetInset, pyMin + sheetInset, layerBaseZ),
            project(pxMax - sheetInset, pyMax - sheetInset, layerBaseZ),
            project(pxMax - sheetInset, pyMax - sheetInset, layerBaseZ - 1.8),
            project(pxMax - sheetInset, pyMin + sheetInset, layerBaseZ - 1.8),
          ] : null;

          return (
            <React.Fragment key={`layer-${layerLetter}`}>
              {/* Katlar arası ince seperatör karton levha */}
              {sepTop && (
                <g opacity={isCurrentLayer ? 0.5 : 0.72}>
                  <polygon points={isoPolygon(sepTop)} fill="#d6a76c" stroke="#8a5a2b" strokeWidth="0.7" />
                  {sepFront && <polygon points={isoPolygon(sepFront)} fill="#b88347" stroke="#704522" strokeWidth="0.6" />}
                  {sepSide && <polygon points={isoPolygon(sepSide)} fill="#9d6b34" stroke="#643b20" strokeWidth="0.6" />}
                </g>
              )}

              {/* Orta boş alan göstergesi (sadece aktif katta hafif çerçeve) */}
              {isCurrentLayer && (
                <polygon
                  points={isoPolygon([
                    project(-1.65, -1.85, layerBaseZ + 0.4),
                    project(1.65, -1.85, layerBaseZ + 0.4),
                    project(1.65, 1.85, layerBaseZ + 0.4),
                    project(-1.65, 1.85, layerBaseZ + 0.4),
                  ])}
                  fill="#0f172a"
                  fillOpacity="0.04"
                  stroke="#94a3b8"
                  strokeOpacity="0.45"
                  strokeWidth="0.8"
                  strokeDasharray="4 3"
                />
              )}

              {orderedSlots.map(slot => {
                const slotCode = `${layerLetter}${slot.slotNumber}`;
                const items = pallet.slots?.[slotCode] || [];
                const qty = getSlotQuantity(items);
                const isOccupied = items.length > 0;

                // Alt katlardaki boş yerleri çizme (sadece dolu koliler görünür)
                if (!isCurrentLayer && !isOccupied) return null;

                const isSelected = isCurrentLayer && selectedSlotCode === slotCode;
                const isMatched = Boolean(matchedSlotCodes?.has(slotCode));
                const expiry = getSlotExpiryStatus(items, settings.warningDaysBeforeExpiry);
                const isFull = qty >= capacity;

                // BOŞ KONUM: Hayalet (yarı saydam ince 3D çerçeve)
                if (!isOccupied) {
                  const ghostH = 14;
                  const bZ = layerBaseZ + (isSelected ? 4 : 0);
                  const tZ = bZ + ghostH;
                  const top = [
                    project(slot.x0, slot.y0, tZ),
                    project(slot.x1, slot.y0, tZ),
                    project(slot.x1, slot.y1, tZ),
                    project(slot.x0, slot.y1, tZ),
                  ];
                  const front = [top[3], top[2], project(slot.x1, slot.y1, bZ), project(slot.x0, slot.y1, bZ)];
                  const side = [top[1], top[2], project(slot.x1, slot.y1, bZ), project(slot.x1, slot.y0, bZ)];
                  const center = project((slot.x0 + slot.x1) / 2, (slot.y0 + slot.y1) / 2, tZ);

                  return (
                    <g
                      key={slotCode}
                      onClick={() => onSelectSlot(slotCode)}
                      className="cursor-pointer transition-opacity hover:opacity-100"
                      opacity={isSelected ? 0.95 : 0.48}
                    >
                      <title>{`${slotCode} · Boş konum (numune yerleştirmek için tıklayın)`}</title>
                      <polygon
                        points={isoPolygon(front)}
                        fill={isSelected ? '#bfdbfe' : '#e2e8f0'}
                        fillOpacity={isSelected ? 0.45 : 0.16}
                        stroke={isSelected ? '#2563eb' : '#64748b'}
                        strokeWidth={isSelected ? 1.6 : 0.8}
                        strokeDasharray="3 2.5"
                      />
                      <polygon
                        points={isoPolygon(side)}
                        fill={isSelected ? '#93c5fd' : '#cbd5e1'}
                        fillOpacity={isSelected ? 0.45 : 0.16}
                        stroke={isSelected ? '#2563eb' : '#64748b'}
                        strokeWidth={isSelected ? 1.6 : 0.8}
                        strokeDasharray="3 2.5"
                      />
                      <polygon
                        points={isoPolygon(top)}
                        fill={isSelected ? '#dbeafe' : '#ffffff'}
                        fillOpacity={isSelected ? 0.6 : 0.24}
                        stroke={isSelected ? '#2563eb' : '#64748b'}
                        strokeWidth={isSelected ? 1.8 : 0.9}
                        strokeDasharray="3 2.5"
                      />
                      <text
                        x={center[0]}
                        y={center[1] + 2.5}
                        textAnchor="middle"
                        fill={isSelected ? '#1d4ed8' : '#334155'}
                        fontSize="8.5"
                        fontWeight="700"
                        style={{ pointerEvents: 'none' }}
                      >
                        {slotCode}
                      </text>
                    </g>
                  );
                }

                // DOLU KONUM: Gerçek iri 3D karton koli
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
                const side = [top[1], top[2], project(slot.x1, slot.y1, bZ), project(slot.x1, slot.y0, bZ)];
                const center = project((slot.x0 + slot.x1) / 2, (slot.y0 + slot.y1) / 2, tZ);

                const isVertical = slot.zone === 'middle' || slot.zone === 'front';
                const tape = isVertical
                  ? [
                      project(slot.x0 + 0.06, (slot.y0 + slot.y1) / 2 - 0.16, tZ + 0.2),
                      project(slot.x1 - 0.06, (slot.y0 + slot.y1) / 2 - 0.16, tZ + 0.2),
                      project(slot.x1 - 0.06, (slot.y0 + slot.y1) / 2 + 0.16, tZ + 0.2),
                      project(slot.x0 + 0.06, (slot.y0 + slot.y1) / 2 + 0.16, tZ + 0.2),
                    ]
                  : [
                      project((slot.x0 + slot.x1) / 2 - 0.16, slot.y0 + 0.06, tZ + 0.2),
                      project((slot.x0 + slot.x1) / 2 + 0.16, slot.y0 + 0.06, tZ + 0.2),
                      project((slot.x0 + slot.x1) / 2 + 0.16, slot.y1 - 0.06, tZ + 0.2),
                      project((slot.x0 + slot.x1) / 2 - 0.16, slot.y1 - 0.06, tZ + 0.2),
                    ];

                // Koli ön yüz etiketi
                const boxW = slot.x1 - slot.x0;
                const frontLabel = [
                  project(slot.x0 + boxW * 0.14, slot.y1, bZ + boxHeight * 0.72),
                  project(slot.x0 + boxW * 0.5, slot.y1, bZ + boxHeight * 0.72),
                  project(slot.x0 + boxW * 0.5, slot.y1, bZ + boxHeight * 0.26),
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
                    <polygon points={isoPolygon(front)} fill={theme.left} stroke={isSelected ? '#2563eb' : theme.stroke} strokeWidth={isSelected ? 2 : 1} />
                    <polygon points={isoPolygon(side)} fill={theme.right} stroke={isSelected ? '#2563eb' : theme.stroke} strokeWidth={isSelected ? 2 : 1} />
                    <polygon points={isoPolygon(top)} fill={theme.top} stroke={isSelected ? '#2563eb' : theme.stroke} strokeWidth={isSelected ? 2.2 : 1.1} />
                    <polygon points={isoPolygon(tape)} fill="#fff8eb" opacity="0.58" />
                    <polygon points={isoPolygon(frontLabel)} fill="#fffaf0" stroke="#7c5a35" strokeWidth="0.4" opacity="0.9" />
                    {isCurrentLayer && (
                      <>
                        <text
                          x={center[0]}
                          y={center[1] + 2.5}
                          textAnchor="middle"
                          fill={isSelected ? '#1d4ed8' : theme.text}
                          fontSize="9"
                          fontWeight="800"
                          style={{ pointerEvents: 'none' }}
                        >
                          {slotCode}
                        </text>
                        {isVertical && (
                          <text
                            x={center[0]}
                            y={center[1] + 12}
                            textAnchor="middle"
                            fill={theme.text}
                            fontSize="7.2"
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
