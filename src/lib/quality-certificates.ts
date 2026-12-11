import { doc, getDoc, setDoc } from 'firebase/firestore';
import { db } from '@/lib/firebase/config';
import type { Shipment } from '@/lib/data';
import { groupPalletAllocations } from '@/lib/shipment-planning';

export type MinMaxRange = {
  min: number;
  max: number;
};

export type ExtraEpvatColumn = {
  id: string;
  label: string;
  min: number;
  max: number;
  decimals: number;
};

export type HardnessGroupConfig = {
  id: string;
  prefix: string;
  spec: string;
  min: number;
  max: number;
};

export const DEFAULT_HARDNESS_GROUPS: HardnessGroupConfig[] = [
  { id: 'h-a', prefix: 'A', spec: '160-200', min: 170, max: 176 },
  { id: 'h-b', prefix: 'B', spec: '160-200', min: 175, max: 181 },
  { id: 'h-c', prefix: 'C', spec: '160-200', min: 180, max: 189 },
  { id: 'h-d', prefix: 'D', spec: '160-200', min: 185, max: 195 },
];

export type GaugeSectionItem = {
  id: string;
  label: string;
  result?: string;
};

export const DEFAULT_GAUGE_ITEMS: GaugeSectionItem[] = [
  { id: 'g-1', label: 'Mouth Inner Dia. Gauge', result: '√' },
  { id: 'g-2', label: 'Full Lenght Gauge', result: '√' },
  { id: 'g-3', label: 'Form Gauge', result: '√' },
  { id: 'g-4', label: 'Rim Thickness Gauge', result: '√' },
  { id: 'g-5', label: 'Groove Dia. Gauge', result: '√' },
  { id: 'g-6', label: 'Visual Control', result: '√' },
];
export type ExtraDimensionColumn = {
  id: string;
  label: string;
  spec: string;
  min: number;
  max: number;
  decimals: number;
};

export type CertificateExtraInfoField = {
  enabled: boolean;
  label: string;
  value: string;
};

export type CertificateCustomLabels = {
  documentNumber?: string;
  revisionNo?: string;
  revisionDate?: string;
  publishedDate?: string;
  certificateDate?: string;
  leakTestTitle?: string;
  leakSampleQty?: string;
  leakOk?: string;
  leakNok?: string;
  leakResult?: string;
  grain?: string;
  sampleQuantity?: string;
};

export type QualityCertificateSigner = {
  id: string;
  name: string;
  title: string;
  signature?: string;
};

export type QualityCertificateTemplate = {
  id: string;
  name: string;
  productName: string;
  grain: string;
  techDrawNumber: string;
  documentNumber: string;
  revisionNo: string;
  revisionDate: string;
  publishedDate: string;
  showCertificateDate?: boolean;
  certificateDate?: string;
  extraInfoFields?: [CertificateExtraInfoField, CertificateExtraInfoField];
  certificatePrefix: string;
  sampleQuantity: number;
  sampleQuantityText?: string;
  dimensions: {
    enabled?: boolean;
    fullLength: MinMaxRange;
    fullLengthLabel?: string;
    fullLengthSpec: string;
    cartridgeWeight: MinMaxRange;
    cartridgeWeightLabel?: string;
    cartridgeWeightSpec: string;
    bulletExtForce: MinMaxRange;
    bulletExtForceLabel?: string;
    bulletExtForceSpec: string;
    fullFormGaugeLabel?: string;
    fullFormGaugeEnabled?: boolean;
    fullLengthGaugeLabel?: string;
    fullLengthGaugeEnabled?: boolean;
    extraColumns?: ExtraDimensionColumn[];
  };
  gauges?: {
    enabled: boolean;
    title?: string;
    items: GaugeSectionItem[];
  };
  hardness?: {
    enabled: boolean;
    title?: string;
    subtitle?: string;
    valueHeader?: string;
    imageDataUrl?: string;
    sampleCount: number;
    groups: HardnessGroupConfig[];
  };
  epvat: {
    enabled?: boolean;
    pressure: MinMaxRange;
    pressureLabel?: string;
    velocity: MinMaxRange;
    velocityLabel?: string;
    actionTime: MinMaxRange;
    actionTimeLabel?: string;
    extraColumns?: ExtraEpvatColumn[];
  };
  visualInspectEnabled?: boolean;
  visualDefects?: Array<{ code: string; label: string }>;
  leakTest: {
    enabled?: boolean;
    sampleQty: number;
    ok: number;
    nok: number;
  };
  labels?: CertificateCustomLabels;
  controlledBySignerId?: string;
  controlledByName: string;
  controlledByTitle: string;
  controlledBySignature?: string;
  approvedBySignerId?: string;
  approvedByName: string;
  approvedByTitle: string;
  approvedBySignature?: string;
};

export const DEFAULT_QUALITY_CERTIFICATE_TEMPLATES: QualityCertificateTemplate[] = [
  {
    id: 'tpl-9x19-115',
    name: '9x19mm 115 Grain',
    productName: '9x19 mm Cartridge',
    grain: '115',
    techDrawNumber: '100501-M18-001-R00',
    documentNumber: 'QC-FFKK-01',
    revisionNo: '-',
    revisionDate: '-',
    publishedDate: '03.04.2025',
    certificatePrefix: 'QC-FFKK-9CRT-',
    sampleQuantity: 10,
    dimensions: {
      fullLength: { min: 29.10, max: 29.45 },
      fullLengthSpec: '28.89 - 29.69',
      cartridgeWeight: { min: 12.10, max: 12.25 },
      cartridgeWeightSpec: '≈ 12.5',
      bulletExtForce: { min: 29.10, max: 38.46 },
      bulletExtForceSpec: 'Min. 200 N / 20.4 kgf',
    },
    epvat: {
      pressure: { min: 2000, max: 2100 },
      velocity: { min: 355, max: 360 },
      actionTime: { min: 0.5, max: 0.6 },
    },
    leakTest: {
      enabled: true,
      sampleQty: 10,
      ok: 10,
      nok: 0,
    },
    controlledByName: '',
    controlledByTitle: 'Quality Technician',
    approvedByName: '',
    approvedByTitle: 'Quality Engineer',
  },
  {
    id: 'tpl-9x19-124',
    name: '9x19mm 124 Grain',
    productName: '9x19 mm Cartridge',
    grain: '124',
    techDrawNumber: '100501-M19-001-R00',
    documentNumber: 'QC-FFKK-01',
    revisionNo: '-',
    revisionDate: '-',
    publishedDate: '03.04.2025',
    certificatePrefix: 'QC-FFKK-9CRT-',
    sampleQuantity: 10,
    dimensions: {
      fullLength: { min: 29.10, max: 29.45 },
      fullLengthSpec: '28.89 - 29.69',
      cartridgeWeight: { min: 12.40, max: 12.60 },
      cartridgeWeightSpec: '≈ 12.5',
      bulletExtForce: { min: 29.10, max: 38.46 },
      bulletExtForceSpec: 'Min. 200 N / 20.4 kgf',
    },
    epvat: {
      pressure: { min: 2000, max: 2100 },
      velocity: { min: 345, max: 355 },
      actionTime: { min: 0.5, max: 0.6 },
    },
    leakTest: {
      enabled: true,
      sampleQty: 10,
      ok: 10,
      nok: 0,
    },
    controlledByName: '',
    controlledByTitle: 'Quality Technician',
    approvedByName: '',
    approvedByTitle: 'Quality Engineer',
  },
  {
    id: 'tpl-9x18-95',
    name: '9x18mm 95 Grain',
    productName: '9x18 mm Makarov Cartridge',
    grain: '95',
    techDrawNumber: '-',
    documentNumber: 'QC-FFKK-01',
    revisionNo: '-',
    revisionDate: '-',
    publishedDate: '03.04.2025',
    certificatePrefix: 'QC-FFKK-918-',
    sampleQuantity: 10,
    dimensions: {
      fullLength: { min: 24.60, max: 24.90 },
      fullLengthSpec: '24.50 - 25.00',
      cartridgeWeight: { min: 9.80, max: 10.10 },
      cartridgeWeightSpec: '≈ 10.0',
      bulletExtForce: { min: 25.00, max: 35.00 },
      bulletExtForceSpec: 'Min. 200 N / 20.4 kgf',
    },
    epvat: {
      pressure: { min: 1450, max: 1550 },
      velocity: { min: 310, max: 320 },
      actionTime: { min: 0.5, max: 0.6 },
    },
    leakTest: {
      enabled: true,
      sampleQty: 10,
      ok: 10,
      nok: 0,
    },
    controlledByName: '',
    controlledByTitle: 'Quality Technician',
    approvedByName: '',
    approvedByTitle: 'Quality Engineer',
  },
];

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

const TEMPLATES_DOC = doc(db, 'systemSettings', 'qualityCertificateTemplates');

function normalizeTemplate(raw: Partial<QualityCertificateTemplate>, fallback: QualityCertificateTemplate): QualityCertificateTemplate {
  return {
    ...fallback,
    ...raw,
    showCertificateDate: raw.showCertificateDate ?? fallback.showCertificateDate ?? false,
    certificateDate: raw.certificateDate ?? fallback.certificateDate ?? '',
    extraInfoFields: [
      {
        enabled: raw.extraInfoFields?.[0]?.enabled ?? false,
        label: raw.extraInfoFields?.[0]?.label ?? '',
        value: raw.extraInfoFields?.[0]?.value ?? '',
      },
      {
        enabled: raw.extraInfoFields?.[1]?.enabled ?? false,
        label: raw.extraInfoFields?.[1]?.label ?? '',
        value: raw.extraInfoFields?.[1]?.value ?? '',
      },
    ],
    dimensions: {
      enabled: raw.dimensions?.enabled ?? true,
      fullLength: { ...fallback.dimensions.fullLength, ...(raw.dimensions?.fullLength || {}) },
      fullLengthLabel: raw.dimensions?.fullLengthLabel ?? fallback.dimensions.fullLengthLabel ?? 'Full Lenght',
      fullLengthSpec: raw.dimensions?.fullLengthSpec ?? fallback.dimensions.fullLengthSpec,
      cartridgeWeight: { ...fallback.dimensions.cartridgeWeight, ...(raw.dimensions?.cartridgeWeight || {}) },
      cartridgeWeightLabel: raw.dimensions?.cartridgeWeightLabel ?? fallback.dimensions.cartridgeWeightLabel ?? 'Cartridge Weight',
      cartridgeWeightSpec: raw.dimensions?.cartridgeWeightSpec ?? fallback.dimensions.cartridgeWeightSpec,
      bulletExtForce: { ...fallback.dimensions.bulletExtForce, ...(raw.dimensions?.bulletExtForce || {}) },
      bulletExtForceLabel: raw.dimensions?.bulletExtForceLabel ?? fallback.dimensions.bulletExtForceLabel ?? 'Bullet Ext. Force',
      bulletExtForceSpec: raw.dimensions?.bulletExtForceSpec ?? fallback.dimensions.bulletExtForceSpec,
      fullFormGaugeLabel: raw.dimensions?.fullFormGaugeLabel ?? fallback.dimensions.fullFormGaugeLabel ?? 'FULL FORM GAUGE',
      fullFormGaugeEnabled: raw.dimensions?.fullFormGaugeEnabled ?? true,
      fullLengthGaugeLabel: raw.dimensions?.fullLengthGaugeLabel ?? fallback.dimensions.fullLengthGaugeLabel ?? 'FULL LENGHT GAUGE',
      fullLengthGaugeEnabled: raw.dimensions?.fullLengthGaugeEnabled ?? true,
      extraColumns: Array.isArray(raw.dimensions?.extraColumns) ? raw.dimensions.extraColumns : [],
    },
    gauges: {
      enabled: raw.gauges?.enabled ?? false,
      title: raw.gauges?.title ?? 'GAUGES',
      items: Array.isArray(raw.gauges?.items) && raw.gauges.items.length > 0
        ? raw.gauges.items.map((g, i) => ({
            id: g.id || `g-${i + 1}`,
            label: g.label || '',
            result: g.result || '√',
          }))
        : DEFAULT_GAUGE_ITEMS.map(item => ({ ...item })),
    },
    hardness: {
      enabled: raw.hardness?.enabled ?? false,
      title: raw.hardness?.title ?? 'HARDNESS',
      subtitle: raw.hardness?.subtitle ?? 'A-B-C-D Points hardness : 160-200 Hv3',
      valueHeader: raw.hardness?.valueHeader ?? 'Sertlik (HV)',
      ...(raw.hardness?.imageDataUrl ? { imageDataUrl: raw.hardness.imageDataUrl } : {}),
      sampleCount: Number.isFinite(Number(raw.hardness?.sampleCount))
        ? Math.max(1, Math.min(10, Math.floor(Number(raw.hardness?.sampleCount))))
        : 5,
      groups: Array.isArray(raw.hardness?.groups) && raw.hardness.groups.length > 0
        ? raw.hardness.groups.map((g, i) => ({
            id: g.id || `h-${i + 1}`,
            prefix: g.prefix || String.fromCharCode(65 + i),
            spec: g.spec ?? '160-200',
            min: Number.isFinite(Number(g.min)) ? Number(g.min) : 160,
            max: Number.isFinite(Number(g.max)) ? Number(g.max) : 200,
          }))
        : DEFAULT_HARDNESS_GROUPS.map(g => ({ ...g })),
    },
    epvat: {
      enabled: raw.epvat?.enabled ?? true,
      pressure: { ...fallback.epvat.pressure, ...(raw.epvat?.pressure || {}) },
      pressureLabel: raw.epvat?.pressureLabel ?? fallback.epvat.pressureLabel ?? 'Pressure - P1 (bar)',
      velocity: { ...fallback.epvat.velocity, ...(raw.epvat?.velocity || {}) },
      velocityLabel: raw.epvat?.velocityLabel ?? fallback.epvat.velocityLabel ?? 'Velocity (m/s)',
      actionTime: { ...fallback.epvat.actionTime, ...(raw.epvat?.actionTime || {}) },
      actionTimeLabel: raw.epvat?.actionTimeLabel ?? fallback.epvat.actionTimeLabel ?? 'Action Time (ms)',
      extraColumns: Array.isArray(raw.epvat?.extraColumns) ? raw.epvat.extraColumns : [],
    },
    visualInspectEnabled: raw.visualInspectEnabled ?? true,
    visualDefects: Array.isArray(raw.visualDefects) && raw.visualDefects.length > 0
      ? raw.visualDefects
      : VISUAL_DEFECT_ITEMS.map(item => ({ ...item })),
    leakTest: {
      ...fallback.leakTest,
      ...(raw.leakTest || {}),
    },
    labels: {
      ...(fallback.labels || {}),
      ...(raw.labels || {}),
    },
  };
}

function seedSignersFromTemplates(templates: QualityCertificateTemplate[]): {
  templates: QualityCertificateTemplate[];
  signers: QualityCertificateSigner[];
} {
  const signerMap = new Map<string, QualityCertificateSigner>();
  const ensureSigner = (name?: string, title?: string, signature?: string): string | undefined => {
    const cleanName = (name || '').trim();
    const cleanTitle = (title || '').trim();
    if (!cleanName) return undefined;
    const key = cleanName.toLocaleLowerCase('tr-TR');
    const existing = signerMap.get(key);
    if (existing) {
      if (!existing.title && cleanTitle) existing.title = cleanTitle;
      if (!existing.signature && signature) existing.signature = signature;
      return existing.id;
    }
    const id = `signer-${signerMap.size + 1}`;
    signerMap.set(key, {
      id,
      name: cleanName,
      title: cleanTitle,
      ...(signature ? { signature } : {}),
    });
    return id;
  };

  const linkedTemplates = templates.map(tpl => {
    const controlledId = tpl.controlledBySignerId || ensureSigner(tpl.controlledByName, tpl.controlledByTitle, tpl.controlledBySignature);
    const approvedId = tpl.approvedBySignerId || ensureSigner(tpl.approvedByName, tpl.approvedByTitle, tpl.approvedBySignature);
    return {
      ...tpl,
      ...(controlledId ? { controlledBySignerId: controlledId } : {}),
      ...(approvedId ? { approvedBySignerId: approvedId } : {}),
    };
  });

  return {
    templates: linkedTemplates,
    signers: Array.from(signerMap.values()),
  };
}

export function resolveTemplateSigners(
  template: QualityCertificateTemplate,
  signers: QualityCertificateSigner[]
) {
  const controlled = template.controlledBySignerId
    ? signers.find(s => s.id === template.controlledBySignerId)
    : undefined;
  const approved = template.approvedBySignerId
    ? signers.find(s => s.id === template.approvedBySignerId)
    : undefined;

  return {
    controlledByName: controlled ? controlled.name : template.controlledByName,
    controlledByTitle: controlled ? controlled.title : template.controlledByTitle,
    controlledBySignature: controlled ? controlled.signature : template.controlledBySignature,
    approvedByName: approved ? approved.name : template.approvedByName,
    approvedByTitle: approved ? approved.title : template.approvedByTitle,
    approvedBySignature: approved ? approved.signature : template.approvedBySignature,
  };
}

export async function loadQualityCertificateSettings(): Promise<{
  templates: QualityCertificateTemplate[];
  signers: QualityCertificateSigner[];
}> {
  try {
    const snap = await getDoc(TEMPLATES_DOC);
    if (!snap.exists()) {
      return seedSignersFromTemplates(DEFAULT_QUALITY_CERTIFICATE_TEMPLATES);
    }
    const data = snap.data() as {
      templates?: Partial<QualityCertificateTemplate>[];
      signers?: QualityCertificateSigner[];
    };
    const base = DEFAULT_QUALITY_CERTIFICATE_TEMPLATES[0];
    const normalizedTemplates = Array.isArray(data.templates) && data.templates.length > 0
      ? data.templates.map((item, idx) =>
          normalizeTemplate(item, { ...base, id: item.id || `tpl-${idx + 1}`, name: item.name || `Şablon ${idx + 1}` })
        )
      : DEFAULT_QUALITY_CERTIFICATE_TEMPLATES;

    if (Array.isArray(data.signers)) {
      const normalizedSigners: QualityCertificateSigner[] = data.signers.map((s, idx) => ({
        id: s.id || `signer-${idx + 1}`,
        name: s.name || '',
        title: s.title || '',
        ...(s.signature ? { signature: s.signature } : {}),
      }));
      return { templates: normalizedTemplates, signers: normalizedSigners };
    }

    return seedSignersFromTemplates(normalizedTemplates);
  } catch {
    return seedSignersFromTemplates(DEFAULT_QUALITY_CERTIFICATE_TEMPLATES);
  }
}

export async function loadQualityCertificateTemplates(): Promise<QualityCertificateTemplate[]> {
  const { templates } = await loadQualityCertificateSettings();
  return templates;
}

export async function saveQualityCertificateSettings(
  templates: QualityCertificateTemplate[],
  signers: QualityCertificateSigner[]
): Promise<void> {
  const cleanPayload = JSON.parse(
    JSON.stringify({
      templates,
      signers,
      updatedAt: new Date().toISOString(),
    })
  );
  await setDoc(TEMPLATES_DOC, cleanPayload, { merge: true });
}

export async function saveQualityCertificateTemplates(templates: QualityCertificateTemplate[]): Promise<void> {
  const cleanPayload = JSON.parse(JSON.stringify({ templates, updatedAt: new Date().toISOString() }));
  await setDoc(TEMPLATES_DOC, cleanPayload, { merge: true });
}

export function matchTemplateForShipment(
  shipment: Shipment,
  templates: QualityCertificateTemplate[]
): QualityCertificateTemplate {
  const haystack = `${shipment.productName || ''} ${shipment.product || ''} ${shipment.workOrderMarking || ''}`.toLocaleLowerCase('tr-TR');
  // Hem kalibre hem grain eşleşen en iyi şablonu bul
  const scored = templates.map(tpl => {
    let score = 0;
    const grain = tpl.grain.trim().toLocaleLowerCase('tr-TR');
    const name = tpl.name.toLocaleLowerCase('tr-TR');
    if (grain && new RegExp(`\\b${grain}\\b`).test(haystack)) score += 3;
    if (name.includes('9x18') && haystack.includes('9x18')) score += 5;
    if (name.includes('9x19') && haystack.includes('9x19')) score += 2;
    if (name.includes('5.56') && haystack.includes('5.56')) score += 5;
    return { tpl, score };
  });
  scored.sort((a, b) => b.score - a.score);
  return scored[0]?.tpl || templates[0] || DEFAULT_QUALITY_CERTIFICATE_TEMPLATES[0];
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

/** Sevkiyattaki paletleri sırayla gezer; her palet-lot eşleşmesi için ayrı sertifika satırı oluşturur. */
export function buildShipmentCertificateRows(shipment: Shipment): CertificateLotRow[] {
  const pallets = shipment.pallets || [];
  const rows: CertificateLotRow[] = [];
  const allocatedLotIds = new Set<string>();

  pallets.forEach((pallet, index) => {
    const palletNum = index + 1;
    const grouped = groupPalletAllocations(pallet.allocations);
    grouped.forEach(item => {
      allocatedLotIds.add(item.lotId);
      rows.push({
        id: `${pallet.id}-${item.lotId}`,
        lotId: item.lotId,
        lotNumber: item.lotNumber,
        productName: item.productName,
        quantity: item.quantity,
        palletLabel: String(palletNum),
        palletNumberText: `Pallet#${palletNum}`,
      });
    });
  });

  // Henüz hiçbir palete dağıtılmamış lotlar varsa sonuna ekle
  (shipment.lots || []).forEach(lot => {
    if (!allocatedLotIds.has(lot.id)) {
      rows.push({
        id: `unallocated-${lot.id}`,
        lotId: lot.id,
        lotNumber: lot.lotNumber,
        productName: lot.productName,
        quantity: lot.quantity,
        palletLabel: '—',
        palletNumberText: '—',
      });
    }
  });

  return rows;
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

export type GeneratedExtraDimension = {
  id: string;
  label: string;
  spec: string;
  decimals: number;
  values: number[];
};

export type GeneratedExtraEpvat = {
  id: string;
  label: string;
  decimals: number;
  values: number[];
  stats: EpvatStats;
};

export type GeneratedHardnessGroup = {
  id: string;
  prefix: string;
  spec: string;
  values: number[];
};

export type GeneratedCertificateData = {
  dimensions: DimensionMeasurement[];
  extraDimensions: GeneratedExtraDimension[];
  hardnessGroups: GeneratedHardnessGroup[];
  epvat: EpvatMeasurement[];
  extraEpvat: GeneratedExtraEpvat[];
  stats: {
    pressure: EpvatStats;
    velocity: EpvatStats;
    actionTime: EpvatStats;
  };
};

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
  template: QualityCertificateTemplate,
  seedKey: string
): GeneratedCertificateData {
  const rand = createSeededRandom(seedKey);
  const count = Math.max(1, Math.min(20, Math.floor(template.sampleQuantity || 10)));

  const dimensions: DimensionMeasurement[] = Array.from({ length: count }, (_, idx) => ({
    item: idx + 1,
    fullLength: Number(randomInRange(rand, template.dimensions.fullLength).toFixed(2)),
    cartridgeWeight: Number(randomInRange(rand, template.dimensions.cartridgeWeight).toFixed(3)),
    bulletExtForce: Number(randomInRange(rand, template.dimensions.bulletExtForce).toFixed(2)),
  }));

  const extraDimensions: GeneratedExtraDimension[] = (template.dimensions.extraColumns || []).map(col => {
    const decimals = Number.isFinite(col.decimals) ? Math.max(0, Math.min(4, Math.floor(col.decimals))) : 2;
    const values = Array.from({ length: count }, () => Number(randomInRange(rand, { min: col.min, max: col.max }).toFixed(decimals)));
    return {
      id: col.id,
      label: col.label || 'Extra',
      spec: col.spec?.trim() || `${Math.min(col.min, col.max).toFixed(decimals)} - ${Math.max(col.min, col.max).toFixed(decimals)}`,
      decimals,
      values,
    };
  });

  const epvat: EpvatMeasurement[] = Array.from({ length: count }, (_, idx) => ({
    item: idx + 1,
    pressure: Number(randomInRange(rand, template.epvat.pressure).toFixed(1)),
    velocity: Number(randomInRange(rand, template.epvat.velocity).toFixed(1)),
    actionTime: Number(randomInRange(rand, template.epvat.actionTime).toFixed(4)),
  }));

  const extraEpvat: GeneratedExtraEpvat[] = (template.epvat.extraColumns || []).map(col => {
    const decimals = Number.isFinite(col.decimals) ? Math.max(0, Math.min(4, Math.floor(col.decimals))) : 2;
    const values = Array.from({ length: count }, () => Number(randomInRange(rand, { min: col.min, max: col.max }).toFixed(decimals)));
    return {
      id: col.id,
      label: col.label || 'Extra',
      decimals,
      values,
      stats: computeStats(values),
    };
  });

  const hardnessCount = Math.max(1, Math.min(10, Math.floor(template.hardness?.sampleCount || 5)));
  const hardnessGroups: GeneratedHardnessGroup[] = (template.hardness?.groups?.length ? template.hardness.groups : DEFAULT_HARDNESS_GROUPS).map(g => ({
    id: g.id,
    prefix: g.prefix,
    spec: g.spec || `${g.min}-${g.max}`,
    values: Array.from({ length: hardnessCount }, () => Number(randomInRange(rand, { min: g.min, max: g.max }).toFixed(2))),
  }));

  return {
    dimensions,
    extraDimensions,
    hardnessGroups,
    epvat,
    extraEpvat,
    stats: {
      pressure: computeStats(epvat.map(row => row.pressure)),
      velocity: computeStats(epvat.map(row => row.velocity)),
      actionTime: computeStats(epvat.map(row => row.actionTime)),
    },
  };
}
