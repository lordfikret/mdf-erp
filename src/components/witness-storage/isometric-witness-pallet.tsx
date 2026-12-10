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

const BOX_THEMES: Record<'empty' | 'partial' | 'full' | 'warning' | 'expired' | 'matched', BoxPalette> = {
  empty: { top: '#f8fafc', left: '#e2e8f0', right: '#cbd5e1', stroke: '#94a3b8', text: '#64748b' },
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
  const width = 540;
  const height = 340;
  const originX = 270;
  const baseY = 178;
  const scaleX = 24.5;
  const scaleY = 12.2;

  const project = (x: number, y: number, z = 0): [number, number] => [
    originX + (x - y) * scaleX,
    baseY + (x + y) * scaleY - z,
  ];

  // Ahşap Euro palet sınırları
  const pxMin = -5.05;
  const pxMax = 5.05;
  const pyMin = -5.45;
  const pyMax = 5.45;
  const pThick = 11;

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
        <ellipse cx={originX} cy="322" rx="205" ry="9" fill="#0f172a" opacity="0.12" />

        {/* Ahşap Euro Palet Tabanı */}
        <g filter={`url(#wp-shadow-${pallet.id})`}>
          <polygon points={isoPolygon(palletFront)} fill="#965b2f" stroke="#5f351c" strokeWidth="1.2" />
          <polygon points={isoPolygon(palletSide)} fill="#7d4828" stroke="#4b2918" strokeWidth="1.2" />
          <polygon points={isoPolygon(palletTop)} fill="#c58a50" stroke="#70401f" strokeWidth="1.3" />
          {/* Palet üst tahta çıtaları */}
          {Array.from({ length: 8 }).map((_, idx) => {
            const y = pyMin + ((idx + 0.5) / 8) * (pyMax - pyMin);
            const start = project(pxMin + 0.12, y, 0.3);
            const end = project(pxMax - 0.12, y, 0.3);
            return <path key={`slat-${idx}`} d={`M ${start[0]} ${start[1]} L ${end[0]} ${end[1]}`} stroke="#754522" strokeWidth="1" strokeOpacity="0.55" />;
          })}
          {/* Forklift açıklıkları */}
          {[[-3.4, -1.1], [1.1, 3.4]].map(([x0, x1], idx) => (
            <polygon
              key={`f-open-${idx}`}
              points={isoPolygon([project(x0, pyMax, -2), project(x1, pyMax, -2), project(x1, pyMax, -9), project(x0, pyMax, -9)])}
              fill="#2f1a10"
              opacity="0.9"
            />
          ))}
          {[[-3.6, -1.2], [1.2, 3.6]].map(([y0, y1], idx) => (
            <polygon
              key={`s-open-${idx}`}
              points={isoPolygon([project(pxMax, y0, -2), project(pxMax, y1, -2), project(pxMax, y1, -9), project(pxMax, y0, -9)])}
              fill="#26150d"
              opacity="0.9"
            />
          ))}
          {/* Alt kızak tahtaları */}
          <polygon
            points={isoPolygon([project(pxMin + 0.1, pyMax, -11), project(pxMax - 0.1, pyMax, -11), project(pxMax - 0.1, pyMax, -16), project(pxMin + 0.1, pyMax, -16)])}
            fill="#7a4527"
            stroke="#4b2918"
            strokeWidth="1"
          />
          <polygon
            points={isoPolygon([project(pxMax, pyMin + 0.1, -11), project(pxMax, pyMax - 0.1, -11), project(pxMax, pyMax - 0.1, -16), project(pxMax, pyMin + 0.1, -16)])}
            fill="#64371f"
            stroke="#3c2115"
            strokeWidth="1"
          />
        </g>

        {/* 22 Koli (9 Sol + 2 Orta + 9 Sağ + 2 Ön) */}
        {orderedSlots.map(slot => {
          const slotCode = `${layer}${slot.slotNumber}`;
          const items = pallet.slots?.[slotCode] || [];
          const qty = getSlotQuantity(items);
          const isOccupied = items.length > 0;
          const isSelected = selectedSlotCode === slotCode;
          const isMatched = Boolean(matchedSlotCodes?.has(slotCode));
          const expiry = getSlotExpiryStatus(items, settings.warningDaysBeforeExpiry);
          const capacity = Math.max(1, settings.boxCapacity || 1000);
          const isFull = qty >= capacity;

          const themeKey = isMatched
            ? 'matched'
            : !isOccupied
              ? 'empty'
              : expiry === 'expired'
                ? 'expired'
                : expiry === 'warning'
                  ? 'warning'
                  : isFull
                    ? 'full'
                    : 'partial';
          const theme = BOX_THEMES[themeKey];

          const boxH = isOccupied ? 26 : 6;
          const lift = isSelected ? 6 : 0;
          const bottomZ = lift;
          const topZ = bottomZ + boxH;

          const top = [
            project(slot.x0, slot.y0, topZ),
            project(slot.x1, slot.y0, topZ),
            project(slot.x1, slot.y1, topZ),
            project(slot.x0, slot.y1, topZ),
          ];
          const front = [
            top[3],
            top[2],
            project(slot.x1, slot.y1, bottomZ),
            project(slot.x0, slot.y1, bottomZ),
          ];
          const side = [
            top[1],
            top[2],
            project(slot.x1, slot.y1, bottomZ),
            project(slot.x1, slot.y0, bottomZ),
          ];
          const center = project((slot.x0 + slot.x1) / 2, (slot.y0 + slot.y1) / 2, topZ);

          // Koli üst bandı (dolu kolilerde gerçekçi karton bandı)
          const tape = isOccupied
            ? [
                project((slot.x0 + slot.x1) / 2 - 0.14, slot.y0 + 0.04, topZ + 0.2),
                project((slot.x0 + slot.x1) / 2 + 0.14, slot.y0 + 0.04, topZ + 0.2),
                project((slot.x0 + slot.x1) / 2 + 0.14, slot.y1 - 0.04, topZ + 0.2),
                project((slot.x0 + slot.x1) / 2 - 0.14, slot.y1 - 0.04, topZ + 0.2),
              ]
            : null;

          const tooltipText = isOccupied
            ? `${slotCode} · ${items.length} lot · ${qty.toLocaleString('tr-TR')}/${capacity.toLocaleString('tr-TR')} adet (${items.map(i => i.lotNumber).join(', ')})`
            : `${slotCode} · Boş konum (ürün yerleştirmek için tıklayın)`;

          return (
            <g
              key={slotCode}
              onClick={() => onSelectSlot(slotCode)}
              className="cursor-pointer transition-opacity hover:opacity-90"
            >
              <title>{tooltipText}</title>
              <polygon
                points={isoPolygon(front)}
                fill={theme.left}
                fillOpacity={isOccupied ? 1 : 0.45}
                stroke={isSelected ? '#2563eb' : theme.stroke}
                strokeWidth={isSelected ? 1.8 : 0.9}
                strokeDasharray={isOccupied ? undefined : '2.5 2'}
              />
              <polygon
                points={isoPolygon(side)}
                fill={theme.right}
                fillOpacity={isOccupied ? 1 : 0.45}
                stroke={isSelected ? '#2563eb' : theme.stroke}
                strokeWidth={isSelected ? 1.8 : 0.9}
                strokeDasharray={isOccupied ? undefined : '2.5 2'}
              />
              <polygon
                points={isoPolygon(top)}
                fill={theme.top}
                fillOpacity={isOccupied ? 0.98 : 0.7}
                stroke={isSelected ? '#2563eb' : theme.stroke}
                strokeWidth={isSelected ? 2 : 1}
                strokeDasharray={isOccupied ? undefined : '2.5 2'}
              />
              {tape && <polygon points={isoPolygon(tape)} fill="#fff8eb" opacity="0.55" />}
              <text
                x={center[0]}
                y={center[1] + 2.5}
                textAnchor="middle"
                fill={isSelected ? '#1d4ed8' : theme.text}
                fontSize={slot.zone === 'middle' || slot.zone === 'front' ? '9.5' : '8'}
                fontWeight="800"
                style={{ pointerEvents: 'none' }}
              >
                {slotCode}
              </text>
              {isOccupied && (slot.zone === 'middle' || slot.zone === 'front') && (
                <text
                  x={center[0]}
                  y={center[1] + 12}
                  textAnchor="middle"
                  fill={theme.text}
                  fontSize="7"
                  fontWeight="600"
                  opacity="0.85"
                  style={{ pointerEvents: 'none' }}
                >
                  {qty.toLocaleString('tr-TR')} ad
                </text>
              )}
            </g>
          );
        })}
      </svg>

      {/* Renk Açıklaması */}
      <div className="mt-1.5 flex flex-wrap items-center justify-between gap-2 px-1 text-[11px] text-muted-foreground">
        <span className="font-mono font-semibold text-foreground">{pallet.code} · {layer} Katı (22 Koli)</span>
        <div className="flex flex-wrap items-center gap-2.5">
          <LegendDot color="bg-slate-200 border-slate-400" label="Boş" />
          <LegendDot color="bg-amber-300 border-amber-700" label="Kısmi" />
          <LegendDot color="bg-blue-400 border-blue-800" label="Dolu" />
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
