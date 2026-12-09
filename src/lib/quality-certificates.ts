import { doc, getDoc, setDoc } from 'firebase/firestore';
import { db } from '@/lib/firebase/config';
import type { Shipment } from '@/lib/data';
import { groupPalletAllocations } from '@/lib/shipment-planning';

export type MinMaxRange = {
  min: number;
  max: number;
};

export type QualityCertificateSettings = {
  documentNumber: string;
  revisionNo: string;
  revisionDate: string;
  publishedDate: string;
  certificatePrefix: string;
  defaultProductName: string;
  sampleQuantity: number;
  techDrawByGrain: Record<string, string>;
  dimensions: {
    fullLength: MinMaxRange;
    cartridgeWeight: MinMaxRange;
    bulletExtForce: MinMaxRange;
  };
  epvat: {
    pressure: MinMaxRange;
    velocity: MinMaxRange;
    actionTime: MinMaxRange;
  };
  leakTest: {
    sampleQty: number;
    ok: number;
    nok: number;
  };
  controlledByName: string;
  controlledByTitle: string;
  approvedByName: string;
  approvedByTitle: string;
};

export const DEFAULT_QUALITY_CERTIFICATE_SETTINGS: QualityCertificateSettings = {
  documentNumber: 'QC-FFKK-01',
  revisionNo: '-',
  revisionDate: '-',
  publishedDate: '03.04.2025',
  certificatePrefix: 'QC-FFKK-9CRT-',
  defaultProductName: '9x19 mm Cartridge',
  sampleQuantity: 10,
  techDrawByGrain: {
    '115': '100501-M18-001-R00',
    '124': '100501-M19-001-R00',
  },
  dimensions: {
    fullLength: { min: 28.89, max: 29.69 },
    cartridgeWeight: { min: 12.10, max: 12.25 },
    bulletExtForce: { min: 29.10, max: 38.46 },
  },
  epvat: {
    pressure: { min: 2000, max: 2100 },
    velocity: { min: 355, max: 360 },
    actionTime: { min: 0.5, max: 0.6 },
  },
  leakTest: {
    sampleQty: 10,
    ok: 10,
    nok: 0,
  },
  controlledByName: 'Fikret İMURGE',
  controlledByTitle: 'Quality Technician',
  approvedByName: 'Ahmet Sezer DURAK',
  approvedByTitle: 'Quality Engineer',
};

export const VISUAL_DEFECT_ITEMS: Array<{ code: string; label: string }> = [
  { code: '3.1', label: 'Dirty' },
  { code: '3.2', label: 'Discoloured' },
  { code: '3.3', label: 'No Chamfer on Head (Rim)' },
  { code: '3.4', label: 'Dent' },
  { code: '3.5', label: 'Split Case' },
  { code: '3.6', label: 'Scaly Metal' },
  { code: '3.7', label: 'Draw Scratch' },
  { code: '3.8', label: 'Corroded' },
  { code: '3.9', label: 'Round Head (Case)' },
  { code: '3.10', label: 'Split Bullet Jacket' },
  { code: '3.11', label: 'Scratch (Bullet)' },
  { code: '3.12', label: 'Scaly Metal (Bullet)' },
];

const SETTINGS_DOC = doc(db, 'systemSettings', 'qualityCertificateDefaults');

export async function loadQualityCertificateSettings(): Promise<QualityCertificateSettings> {
  try {
    const snap = await getDoc(SETTINGS_DOC);
    if (!snap.exists()) return DEFAULT_QUALITY_CERTIFICATE_SETTINGS;
    const raw = snap.data() as Partial<QualityCertificateSettings>;
    return {
      ...DEFAULT_QUALITY_CERTIFICATE_SETTINGS,
      ...raw,
      techDrawByGrain: {
        ...DEFAULT_QUALITY_CERTIFICATE_SETTINGS.techDrawByGrain,
        ...(raw.techDrawByGrain || {}),
      },
      dimensions: {
        fullLength: { ...DEFAULT_QUALITY_CERTIFICATE_SETTINGS.dimensions.fullLength, ...(raw.dimensions?.fullLength || {}) },
        cartridgeWeight: { ...DEFAULT_QUALITY_CERTIFICATE_SETTINGS.dimensions.cartridgeWeight, ...(raw.dimensions?.cartridgeWeight || {}) },
        bulletExtForce: { ...DEFAULT_QUALITY_CERTIFICATE_SETTINGS.dimensions.bulletExtForce, ...(raw.dimensions?.bulletExtForce || {}) },
      },
      epvat: {
        pressure: { ...DEFAULT_QUALITY_CERTIFICATE_SETTINGS.epvat.pressure, ...(raw.epvat?.pressure || {}) },
        velocity: { ...DEFAULT_QUALITY_CERTIFICATE_SETTINGS.epvat.velocity, ...(raw.epvat?.velocity || {}) },
        actionTime: { ...DEFAULT_QUALITY_CERTIFICATE_SETTINGS.epvat.actionTime, ...(raw.epvat?.actionTime || {}) },
      },
      leakTest: {
        ...DEFAULT_QUALITY_CERTIFICATE_SETTINGS.leakTest,
        ...(raw.leakTest || {}),
      },
    };
  } catch {
    return DEFAULT_QUALITY_CERTIFICATE_SETTINGS;
  }
}

export async function saveQualityCertificateSettings(settings: QualityCertificateSettings): Promise<void> {
  await setDoc(SETTINGS_DOC, { ...settings, updatedAt: new Date().toISOString() }, { merge: true });
}

export type CertificateLotRow = {
  id: string;
  lotId: string;
  lotNumber: string;
  productName: string;
  quantity: number;
  palletLabel: string;
  palletNumberText: string;
};

/** Sevkiyattaki lotları palet sırasına göre birleştirir (her lot için 1 sertifika satırı). */
export function buildShipmentCertificateRows(shipment: Shipment): CertificateLotRow[] {
  const pallets = shipment.pallets || [];
  const byLot = new Map<string, {
    lotId: string;
    lotNumber: string;
    productName: string;
    quantity: number;
    palletNumbers: number[];
  }>();

  pallets.forEach((pallet, index) => {
    const palletNum = index + 1;
    const grouped = groupPalletAllocations(pallet.allocations);
    grouped.forEach(item => {
      const existing = byLot.get(item.lotId);
      if (existing) {
        existing.quantity += item.quantity;
        if (!existing.palletNumbers.includes(palletNum)) existing.palletNumbers.push(palletNum);
      } else {
        byLot.set(item.lotId, {
          lotId: item.lotId,
          lotNumber: item.lotNumber,
          productName: item.productName,
          quantity: item.quantity,
          palletNumbers: [palletNum],
        });
      }
    });
  });

  // Henüz palete dağıtılmamış lotlar varsa sonuna ekle
  (shipment.lots || []).forEach(lot => {
    if (!byLot.has(lot.id)) {
      byLot.set(lot.id, {
        lotId: lot.id,
        lotNumber: lot.lotNumber,
        productName: lot.productName,
        quantity: lot.quantity,
        palletNumbers: [],
      });
    }
  });

  return [...byLot.values()].map(item => ({
    id: item.lotId,
    lotId: item.lotId,
    lotNumber: item.lotNumber,
    productName: item.productName,
    quantity: item.quantity,
    palletLabel: item.palletNumbers.length ? item.palletNumbers.join(', ') : '—',
    palletNumberText: item.palletNumbers.length ? `Pallet#${item.palletNumbers.join(', ')}` : '—',
  }));
}

export function detectGrainFromShipment(shipment: Shipment, fallback = '115'): string {
  const haystack = `${shipment.productName || ''} ${shipment.product || ''} ${shipment.workOrderMarking || ''}`;
  if (/\b124\b/.test(haystack)) return '124';
  if (/\b115\b/.test(haystack)) return '115';
  if (/\b147\b/.test(haystack)) return '147';
  if (/\b95\b/.test(haystack)) return '95';
  return fallback;
}

/** Başlangıç sertifika numarasını (örn. QC-FFKK-9CRT-260060) index kadar artırır. */
export function incrementCertificateNumber(baseNumber: string, offset: number): string {
  const trimmed = baseNumber.trim();
  if (!trimmed) return `QC-FFKK-9CRT-${String(offset + 1).padStart(6, '0')}`;
  const match = trimmed.match(/^(.*?)(\d+)$/);
  if (!match) return `${trimmed}-${offset + 1}`;
  const [, prefix, digits] = match;
  const next = Number(digits) + offset;
  return `${prefix}${String(next).padStart(digits.length, '0')}`;
}

export type DimensionMeasurement = {
  item: number;
  fullLength: number;
  cartridgeWeight: number;
  bulletExtForce: number;
};

export type EpvatMeasurement = {
  item: number;
  pressure: number;
  velocity: number;
  actionTime: number;
};

export type EpvatStats = {
  avg: number;
  sd: number;
  max: number;
  min: number;
  delta: number;
};

export type GeneratedCertificateData = {
  dimensions: DimensionMeasurement[];
  epvat: EpvatMeasurement[];
  stats: {
    pressure: EpvatStats;
    velocity: EpvatStats;
    actionTime: EpvatStats;
  };
};

// Basit deterministik PRNG (mulberry32) — aynı seed için sabit, yenile deyince yeni değerler üretir
function createSeededRandom(seedText: string) {
  let hash = 2166136261;
  for (let i = 0; i < seedText.length; i += 1) {
    hash ^= seedText.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  let state = hash >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function randomInRange(rand: () => number, range: MinMaxRange): number {
  const low = Math.min(range.min, range.max);
  const high = Math.max(range.min, range.max);
  return low + rand() * (high - low);
}

function computeStats(values: number[]): EpvatStats {
  if (!values.length) return { avg: 0, sd: 0, max: 0, min: 0, delta: 0 };
  const sum = values.reduce((acc, v) => acc + v, 0);
  const avg = sum / values.length;
  const max = Math.max(...values);
  const min = Math.min(...values);
  const variance = values.length > 1
    ? values.reduce((acc, v) => acc + (v - avg) ** 2, 0) / (values.length - 1)
    : 0;
  return {
    avg,
    sd: Math.sqrt(variance),
    max,
    min,
    delta: max - min,
  };
}

export function generateCertificateMeasurements(
  settings: QualityCertificateSettings,
  seedKey: string
): GeneratedCertificateData {
  const rand = createSeededRandom(seedKey);
  const count = Math.max(1, Math.min(20, Math.floor(settings.sampleQuantity || 10)));

  const dimensions: DimensionMeasurement[] = Array.from({ length: count }, (_, idx) => ({
    item: idx + 1,
    fullLength: Number(randomInRange(rand, settings.dimensions.fullLength).toFixed(2)),
    cartridgeWeight: Number(randomInRange(rand, settings.dimensions.cartridgeWeight).toFixed(3)),
    bulletExtForce: Number(randomInRange(rand, settings.dimensions.bulletExtForce).toFixed(2)),
  }));

  const epvat: EpvatMeasurement[] = Array.from({ length: count }, (_, idx) => ({
    item: idx + 1,
    pressure: Number(randomInRange(rand, settings.epvat.pressure).toFixed(1)),
    velocity: Number(randomInRange(rand, settings.epvat.velocity).toFixed(1)),
    actionTime: Number(randomInRange(rand, settings.epvat.actionTime).toFixed(4)),
  }));

  return {
    dimensions,
    epvat,
    stats: {
      pressure: computeStats(epvat.map(row => row.pressure)),
      velocity: computeStats(epvat.map(row => row.velocity)),
      actionTime: computeStats(epvat.map(row => row.actionTime)),
    },
  };
}
