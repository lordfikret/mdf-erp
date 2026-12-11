"use client"

import * as React from 'react';
import {
  buildWitnessPalletGeometry,
  getEffectivePalletLayout,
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
  tape: string;
};

const BOX_THEMES: Record<'partial' | 'full' | 'warning' | 'expired' | 'matched', BoxPalette> = {
  partial: { top: '#f2d8ad', left: '#cb9050', right: '#a46a2f', stroke: '#6c421d', tape: '#fff6e3' },
  full: { top: '#dbeafe', left: '#3b82f6', right: '#1d4ed8', stroke: '#1e3a8a', tape: '#eff6ff' },
  warning: { top: '#fef08a', left: '#f59e0b', right: '#d97706', stroke: '#92400e', tape: '#fefce8' },
  expired: { top: '#fecaca', left: '#ef4444', right: '#b91c1c', stroke: '#7f1d1d', tape: '#fef2f2' },
  matched: { top: '#a7f3d0', left: '#10b981', right: '#047857', stroke: '#064e3b', tape: '#ecfdf5' },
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
  const geometry = React.useMemo(
    () => buildWitnessPalletGeometry(getEffectivePalletLayout(pallet)),
    [pallet]
  );
  const { pxMin, pxMax, pyMin, pyMax } = geometry;
  const activeLayerIndex = Math.max(0, pallet.layers.indexOf(layer));
  const span = Math.max(5.5, pxMax + pyMax);
  const fitFactor = Math.min(1.22, 11.4 / span);
  const layerStepZ = Math.round(23 * Math.max(0.78, Math.min(1, fitFactor)));
  const boxHeight = Math.round(21 * Math.max(0.78, Math.min(1, fitFactor)));
  const extraTopSpace = activeLayerIndex * layerStepZ;
  const scaleX = 27.5 * fitFactor;
  const scaleY = 14.4 * fitFactor;
  const isoAngleDeg = (Math.atan2(scaleY, scaleX) * 180) / Math.PI;

  // Palet sınırlarına göre sıkı ve dengeli SVG viewBox (boş kenarları minimize eder)
  const halfProjW = (pxMax + pyMax) * scaleX;
  const halfProjH = (pxMax + pyMax) * scaleY;
  const padX = 22;
  const padTop = 30;
  const padBottom = 34;
  const width = Math.ceil(halfProjW * 2 + padX * 2);
  const height = Math.ceil(halfProjH * 2 + padTop + padBottom + extraTopSpace);
  const originX = width / 2;
  const baseY = padTop + halfProjH + extraTopSpace;

  // Gerçekçi 3D İzometrik Projeksiyon
  const project = (x: number, y: number, z = 0): [number, number] => [
    originX + (x - y) * scaleX,
    baseY + (x + y) * scaleY - z,
  ];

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

  // İzometrik arkadan öne (painter's algorithm) çizim sırası
  const orderedSlots = React.useMemo(
    () =>
      [...geometry.slots].sort((a, b) => {
        const depthA = (a.x0 + a.x1) / 2 + (a.y0 + a.y1) / 2;
        const depthB = (b.x0 + b.x1) / 2 + (b.y0 + b.y1) / 2;
        return depthA - depthB;
      }),
    [geometry.slots]
  );

  const visibleLayers = pallet.layers.slice(0, activeLayerIndex + 1);
  const capacity = Math.max(1, settings.boxCapacity || 1000);

  return (
    <div className="relative overflow-hidden rounded-xl border bg-gradient-to-b from-slate-50 via-white to-slate-100/80 p-2 dark:from-slate-900 dark:via-slate-900/95 dark:to-slate-950">
      <svg
        viewBox={`0 0 ${width} ${height}`}
        className="mx-auto block w-full max-w-[680px] select-none"
        role="img"
        aria-label={`${pallet.name} ${layer} katı 3D izometrik şahit numune paleti`}
      >
        <defs>
          <radialGradient id={`iso-bg-${pallet.id}`} cx="50%" cy="42%" r="62%">
            <stop offset="0%" stopColor="#eff6ff" stopOpacity="0.9" />
            <stop offset="100%" stopColor="#e2e8f0" stopOpacity="0.16" />
          </radialGradient>
          <linearGradient id={`wood-top-${pallet.id}`} x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#d8ab74" />
            <stop offset="100%" stopColor="#bd8549" />
          </linearGradient>
          <filter id={`iso-shadow-${pallet.id}`} x="-20%" y="-20%" width="140%" height="150%">
            <feDropShadow dx="0" dy="7" stdDeviation="6" floodColor="#0f172a" floodOpacity="0.2" />
          </filter>
          <filter id={`iso-glow-${pallet.id}`} x="-20%" y="-20%" width="140%" height="140%">
            <feDropShadow dx="0" dy="2" stdDeviation="2.5" floodColor="#2563eb" floodOpacity="0.45" />
          </filter>
        </defs>

        <rect width={width} height={height} rx="14" fill={`url(#iso-bg-${pallet.id})`} />
        <ellipse cx={originX} cy={height - 14} rx={Math.round(halfProjW * 0.88)} ry="12" fill="#0f172a" opacity="0.11" />

        {/* Gerçekçi Ahşap Euro Palet Tabanı */}
        <g filter={`url(#iso-shadow-${pallet.id})`}>
          <polygon points={poly(palletFront)} fill="#9c6132" stroke="#5d341a" strokeWidth="1.2" />
          <polygon points={poly(palletSide)} fill="#7e4a25" stroke="#4a2815" strokeWidth="1.2" />
          <polygon points={poly(palletTop)} fill={`url(#wood-top-${pallet.id})`} stroke="#70401f" strokeWidth="1.3" />
          {/* Üst ahşap tahta çıtaları */}
          {Array.from({ length: 9 }).map((_, idx) => {
            const y = pyMin + ((idx + 0.5) / 9) * (pyMax - pyMin);
            const start = project(pxMin + 0.1, y, 0.25);
            const end = project(pxMax - 0.1, y, 0.25);
            return <path key={`slat-${idx}`} d={`M ${start[0]} ${start[1]} L ${end[0]} ${end[1]}`} stroke="#754522" strokeWidth="1" strokeOpacity="0.45" />;
          })}
          {/* Ön ve yan forklift açıklıkları */}
          {[[-pxMax * 0.68, -pxMax * 0.2], [pxMax * 0.2, pxMax * 0.68]].map(([x0, x1], idx) => (
            <polygon
              key={`f-open-${idx}`}
              points={poly([project(x0, pyMax, -2), project(x1, pyMax, -2), project(x1, pyMax, -10.5), project(x0, pyMax, -10.5)])}
              fill="#2b170e"
              opacity="0.92"
            />
          ))}
          {[[-pyMax * 0.68, -pyMax * 0.21], [pyMax * 0.21, pyMax * 0.68]].map(([y0, y1], idx) => (
            <polygon
              key={`s-open-${idx}`}
              points={poly([project(pxMax, y0, -2), project(pxMax, y1, -2), project(pxMax, y1, -10.5), project(pxMax, y0, -10.5)])}
              fill="#22120a"
              opacity="0.92"
            />
          ))}
          {/* Alt kızak tahtaları */}
          <polygon
            points={poly([project(pxMin + 0.08, pyMax, -11), project(pxMax - 0.08, pyMax, -11), project(pxMax - 0.08, pyMax, -15.5), project(pxMin + 0.08, pyMax, -15.5)])}
            fill="#7b4626"
            stroke="#4b2918"
            strokeWidth="0.95"
          />
          <polygon
            points={poly([project(pxMax, pyMin + 0.08, -11), project(pxMax, pyMax - 0.08, -11), project(pxMax, pyMax - 0.08, -15.5), project(pxMax, pyMin + 0.08, -15.5)])}
            fill="#62351c"
            stroke="#3a1e11"
            strokeWidth="0.95"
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
            project(pxMax - inset, pyMax - inset, layerBaseZ - 1.8),
            project(pxMin + inset, pyMax - inset, layerBaseZ - 1.8),
          ] : null;
          const sepSide = layerIdx > 0 ? [
            project(pxMax - inset, pyMin + inset, layerBaseZ),
            project(pxMax - inset, pyMax - inset, layerBaseZ),
            project(pxMax - inset, pyMax - inset, layerBaseZ - 1.8),
            project(pxMax - inset, pyMin + inset, layerBaseZ - 1.8),
          ] : null;

          return (
            <React.Fragment key={`layer-${layerLetter}`}>
              {sepTop && (
                <g opacity={isCurrentLayer ? 0.52 : 0.78}>
                  <polygon points={poly(sepTop)} fill="#d8ab72" stroke="#8a5a2b" strokeWidth="0.7" />
                  {sepFront && <polygon points={poly(sepFront)} fill="#b68145" stroke="#704522" strokeWidth="0.6" />}
                  {sepSide && <polygon points={poly(sepSide)} fill="#9b6832" stroke="#5f381b" strokeWidth="0.6" />}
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
                const isVertical = slot.zone === 'middle' || slot.zone === 'front';
                const labelAngle = isVertical ? -isoAngleDeg : isoAngleDeg;

                // BOŞ KONUM: Hayalet (yarı saydam ince 3D izometrik çerçeve) + net etiket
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
                  const side = [top[1], top[2], project(slot.x1, slot.y1, bZ), project(slot.x1, slot.y0, bZ)];
                  const center = project(cx, cy, tZ);

                  return (
                    <g
                      key={slotCode}
                      onClick={() => onSelectSlot(slotCode)}
                      className="cursor-pointer"
                      filter={isSelected ? `url(#iso-glow-${pallet.id})` : undefined}
                    >
                      <title>{`${slotCode} · Boş konum (numune yerleştirmek için tıklayın)`}</title>
                      <polygon
                        points={poly(front)}
                        fill={isSelected ? '#93c5fd' : '#e2e8f0'}
                        fillOpacity={isSelected ? 0.72 : 0.52}
                        stroke={isSelected ? '#2563eb' : '#64748b'}
                        strokeOpacity={isSelected ? 1 : 0.65}
                        strokeWidth={isSelected ? 1.6 : 0.85}
                        strokeDasharray={isSelected ? undefined : '3 2.5'}
                      />
                      <polygon
                        points={poly(side)}
                        fill={isSelected ? '#60a5fa' : '#cbd5e1'}
                        fillOpacity={isSelected ? 0.72 : 0.52}
                        stroke={isSelected ? '#2563eb' : '#64748b'}
                        strokeOpacity={isSelected ? 1 : 0.65}
                        strokeWidth={isSelected ? 1.6 : 0.85}
                        strokeDasharray={isSelected ? undefined : '3 2.5'}
                      />
                      <polygon
                        points={poly(top)}
                        fill={isSelected ? '#dbeafe' : '#f8fafc'}
                        fillOpacity={isSelected ? 0.94 : 0.76}
                        stroke={isSelected ? '#2563eb' : '#64748b'}
                        strokeOpacity={isSelected ? 1 : 0.75}
                        strokeWidth={isSelected ? 2 : 0.95}
                        strokeDasharray={isSelected ? undefined : '3 2.5'}
                      />
                      <g
                        transform={`rotate(${labelAngle.toFixed(2)}, ${center[0].toFixed(1)}, ${center[1].toFixed(1)})`}
                        style={{ pointerEvents: 'none' }}
                      >
                        <rect
                          x={center[0] - (slotCode.length >= 3 ? 15 : 12)}
                          y={center[1] - 7}
                          width={slotCode.length >= 3 ? 30 : 24}
                          height={14}
                          rx="3.5"
                          fill={isSelected ? '#2563eb' : '#ffffff'}
                          fillOpacity={isSelected ? 0.95 : 0.9}
                          stroke={isSelected ? '#1d4ed8' : '#cbd5e1'}
                          strokeWidth="0.7"
                        />
                        <text
                          x={center[0]}
                          y={center[1] + 0.5}
                          textAnchor="middle"
                          dominantBaseline="central"
                          fill={isSelected ? '#ffffff' : '#0f172a'}
                          fontSize="10.5"
                          fontWeight="800"
                          fontFamily="ui-sans-serif, system-ui, -apple-system, sans-serif"
                          letterSpacing="0.02em"
                        >
                          {slotCode}
                        </text>
                      </g>
                    </g>
                  );
                }

                // DOLU KONUM: Gerçekçi 3D İzometrik Karton Koli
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

                const lift = isSelected ? 4.5 : 0;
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
                const center = project(cx, cy, tZ);

                const tape = isVertical
                  ? [
                      project(slot.x0 + 0.06, cy - 0.15, tZ + 0.15),
                      project(slot.x1 - 0.06, cy - 0.15, tZ + 0.15),
                      project(slot.x1 - 0.06, cy + 0.15, tZ + 0.15),
                      project(slot.x0 + 0.06, cy + 0.15, tZ + 0.15),
                    ]
                  : [
                      project(cx - 0.15, slot.y0 + 0.05, tZ + 0.15),
                      project(cx + 0.15, slot.y0 + 0.05, tZ + 0.15),
                      project(cx + 0.15, slot.y1 - 0.05, tZ + 0.15),
                      project(cx - 0.15, slot.y1 - 0.05, tZ + 0.15),
                    ];

                // Ön yüzdeki kargo/numune etiketi
                const boxW = slot.x1 - slot.x0;
                const frontLabel = [
                  project(slot.x0 + boxW * 0.14, slot.y1, bZ + boxHeight * 0.74),
                  project(slot.x0 + boxW * 0.5, slot.y1, bZ + boxHeight * 0.74),
                  project(slot.x0 + boxW * 0.5, slot.y1, bZ + boxHeight * 0.26),
                  project(slot.x0 + boxW * 0.14, slot.y1, bZ + boxHeight * 0.26),
                ];
                // Koli orta dikiş çizgileri
                const frontSeamTop = project(cx, slot.y1, tZ);
                const frontSeamBot = project(cx, slot.y1, bZ);
                const sideSeamTop = project(slot.x1, cy, tZ);
                const sideSeamBot = project(slot.x1, cy, bZ);

                const tooltipText = `${slotCode} · ${items.length} lot · ${qty.toLocaleString('tr-TR')}/${capacity.toLocaleString('tr-TR')} adet (${items.map(i => i.lotNumber).join(', ')})`;

                return (
                  <g
                    key={slotCode}
                    onClick={() => isCurrentLayer && onSelectSlot(slotCode)}
                    className={isCurrentLayer ? 'cursor-pointer' : ''}
                    opacity={isCurrentLayer ? 1 : 0.85}
                    filter={isSelected ? `url(#iso-glow-${pallet.id})` : undefined}
                  >
                    <title>{tooltipText}</title>
                    <polygon points={poly(front)} fill={theme.left} stroke={isSelected ? '#2563eb' : theme.stroke} strokeWidth={isSelected ? 1.8 : 0.9} />
                    <polygon points={poly(side)} fill={theme.right} stroke={isSelected ? '#2563eb' : theme.stroke} strokeWidth={isSelected ? 1.8 : 0.9} />
                    <polygon points={poly(top)} fill={theme.top} stroke={isSelected ? '#2563eb' : theme.stroke} strokeWidth={isSelected ? 2 : 1} />
                    <polygon points={poly(tape)} fill={theme.tape} opacity="0.58" />
                    <path d={`M ${frontSeamTop[0]} ${frontSeamTop[1]} L ${frontSeamBot[0]} ${frontSeamBot[1]}`} stroke="#5a3419" strokeOpacity="0.3" strokeWidth="0.7" />
                    <path d={`M ${sideSeamTop[0]} ${sideSeamTop[1]} L ${sideSeamBot[0]} ${sideSeamBot[1]}`} stroke="#442510" strokeOpacity="0.28" strokeWidth="0.65" />
                    <polygon points={poly(frontLabel)} fill="#fffdf8" stroke="#7c5a35" strokeWidth="0.4" opacity="0.92" />
                    {isCurrentLayer && (
                      <g
                        transform={`rotate(${labelAngle.toFixed(2)}, ${center[0].toFixed(1)}, ${center[1].toFixed(1)})`}
                        style={{ pointerEvents: 'none' }}
                      >
                        <rect
                          x={center[0] - (slotCode.length >= 3 ? 16 : 13)}
                          y={center[1] - 7.5}
                          width={slotCode.length >= 3 ? 32 : 26}
                          height={15}
                          rx="3.5"
                          fill={isSelected ? '#1d4ed8' : '#ffffff'}
                          fillOpacity="0.95"
                          stroke={isSelected ? '#1e3a8a' : theme.stroke}
                          strokeWidth="0.8"
                        />
                        <text
                          x={center[0]}
                          y={center[1] + 0.5}
                          textAnchor="middle"
                          dominantBaseline="central"
                          fill={isSelected ? '#ffffff' : '#0f172a'}
                          fontSize="11"
                          fontWeight="800"
                          fontFamily="ui-sans-serif, system-ui, -apple-system, sans-serif"
                          letterSpacing="0.02em"
                        >
                          {slotCode}
                        </text>
                      </g>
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
