import { doc, onSnapshot, setDoc } from 'firebase/firestore';
import { db } from '@/lib/firebase/config';

export type WitnessStorageSettings = {
  boxCapacity: number; // 1 koliye girecek varsayılan ürün adedi (örn. 1000)
  maxItemsPerBox: number; // 0 = sınırsız, >0 = 1 kolide en fazla farklı lot sayısı
  retentionMonths: number; // Varsayılan saklama süresi (ay)
  warningDaysBeforeExpiry: number; // Kaç gün kala sarı uyarı versin
};

export type WitnessSlotItem = {
  id: string;
  lotNumber: string;
  productName: string;
  workOrderNumber: string;
  customerName: string;
  quantity: number;
  placedAt: string;
  placedBy: string;
  expiresAt?: string | null;
  notes?: string;
  shipmentId?: string;
  /** Sevkiyattan eklenen lotun benzersiz kaynağı (`shipmentId:palletId:lotId`) — mükerrer eklemeyi önler. */
  sourceKey?: string;
};

export type WitnessPalletLayout = {
  /** Sol ve sağ yan kenarların her birindeki koli sayısı (varsayılan 9) */
  sideBoxCount: number;
  /** Ön ve arka ara kenarların her birindeki koli sayısı (varsayılan 2) */
  frontBoxCount: number;
};

export const DEFAULT_WITNESS_PALLET_LAYOUT: WitnessPalletLayout = {
  sideBoxCount: 9,
  frontBoxCount: 2,
};

export type WitnessStoragePallet = {
  id: string;
  name: string;
  code: string;
  layers: string[]; // ['A', 'B', 'C']
  /** key: `${layer}${slotNumber}` (örn. "A3", "B14") */
  slots: Record<string, WitnessSlotItem[]>;
  layout?: WitnessPalletLayout;
  settings?: WitnessStorageSettings;
  createdAt: string;
};

export const getEffectivePalletLayout = (
  pallet: WitnessStoragePallet | null | undefined
): WitnessPalletLayout => {
  const rawSide = Number(pallet?.layout?.sideBoxCount);
  const rawFront = Number(pallet?.layout?.frontBoxCount);
  return {
    sideBoxCount: Number.isFinite(rawSide) ? Math.max(2, Math.min(20, Math.floor(rawSide))) : DEFAULT_WITNESS_PALLET_LAYOUT.sideBoxCount,
    frontBoxCount: Number.isFinite(rawFront) ? Math.max(0, Math.min(10, Math.floor(rawFront))) : DEFAULT_WITNESS_PALLET_LAYOUT.frontBoxCount,
  };
};

export const getPalletSlotsPerLayer = (pallet: WitnessStoragePallet | null | undefined): number => {
  const { sideBoxCount, frontBoxCount } = getEffectivePalletLayout(pallet);
  return sideBoxCount * 2 + frontBoxCount * 2;
};

export const getEffectivePalletSettings = (
  pallet: WitnessStoragePallet | null | undefined,
  fallback: WitnessStorageSettings = DEFAULT_WITNESS_STORAGE_SETTINGS
): WitnessStorageSettings => ({
  ...DEFAULT_WITNESS_STORAGE_SETTINGS,
  ...fallback,
  ...(pallet?.settings || {}),
});

export type WitnessCirculationLog = {
  id: string;
  type: 'in' | 'out' | 'move';
  timestamp: string;
  userName: string;
  palletName: string;
  slotCode: string;
  toPalletName?: string;
  toSlotCode?: string;
  lotNumber: string;
  workOrderNumber?: string;
  productName: string;
  quantity: number;
  reason?: string;
};

export type WitnessPalletStorageState = {
  settings: WitnessStorageSettings;
  pallets: WitnessStoragePallet[];
  logs: WitnessCirculationLog[];
  updatedAt?: string;
};

export const DEFAULT_WITNESS_STORAGE_SETTINGS: WitnessStorageSettings = {
  boxCapacity: 1000,
  maxItemsPerBox: 0,
  retentionMonths: 24,
  warningDaysBeforeExpiry: 30,
};

export const createDefaultWitnessStorageState = (): WitnessPalletStorageState => {
  const now = new Date().toISOString();
  return {
    settings: { ...DEFAULT_WITNESS_STORAGE_SETTINGS },
    pallets: [
      { id: 'WP-1', name: 'Palet 1', code: 'SHN-P01', layers: ['A', 'B'], slots: {}, createdAt: now },
      { id: 'WP-2', name: 'Palet 2', code: 'SHN-P02', layers: ['A', 'B'], slots: {}, createdAt: now },
    ],
    logs: [],
  };
};

export type IsometricSlotGeometry = {
  slotNumber: number;
  zone: 'left' | 'middle' | 'right' | 'front';
  x0: number;
  x1: number;
  y0: number;
  y1: number;
};

export type WitnessPalletGeometry = {
  slots: IsometricSlotGeometry[];
  pxMin: number;
  pxMax: number;
  pyMin: number;
  pyMax: number;
  sideBoxCount: number;
  frontBoxCount: number;
  totalSlots: number;
};

/**
 * Dinamik çerçeve (ortası boş) palet geometrisi:
 * - 1..S: Sol yan (arkadan öne S yatay koli)
 * - S+1..S+F: Ön ara (soldan sağa F dikey koli)
 * - S+F+1..2S+F: Sağ yan (önden arkaya S yatay koli)
 * - 2S+F+1..2S+2F: Arka ara (sağdan sola F dikey koli)
 */
export function buildWitnessPalletGeometry(
  layout: WitnessPalletLayout = DEFAULT_WITNESS_PALLET_LAYOUT
): WitnessPalletGeometry {
  const sideCount = Math.max(2, Math.min(20, Math.floor(layout.sideBoxCount || 9)));
  const frontCount = Math.max(0, Math.min(10, Math.floor(layout.frontBoxCount ?? 2)));
  const slots: IsometricSlotGeometry[] = [];

  // Tüm koliler aynı fiziksel ölçüde (boxLong × boxShort), sadece 90° döndürülmüş
  const boxLong = 2.65;
  const boxShort = 0.98;
  const boxGap = 0.09;

  const rowStep = boxShort + boxGap;
  const rowDepth = boxShort;
  const totalY = sideCount * rowStep - boxGap;
  const halfY = totalY / 2;
  const startY = -halfY;

  const sideBoxWidth = boxLong;
  const frontBoxWidth = boxShort;
  const frontGap = boxGap;
  const frontStep = frontBoxWidth + frontGap;

  const middleHalfX = frontCount > 0
    ? (frontCount * frontBoxWidth + (frontCount - 1) * frontGap) / 2
    : 0.22;
  const sideInnerX = frontCount > 0 ? middleHalfX + 0.22 : 0.35;
  const sideOuterX = sideInnerX + sideBoxWidth;

  const frontDepth = Math.max(0.85, Math.min(boxLong, halfY - 0.3));

  // 1..S: Sağ yan (en alt ön köşeden sağ arkaya doğru)
  for (let i = 0; i < sideCount; i += 1) {
    const rowFromBack = sideCount - 1 - i;
    const y0 = startY + rowFromBack * rowStep;
    slots.push({
      slotNumber: i + 1,
      zone: 'right',
      x0: sideInnerX,
      x1: sideOuterX,
      y0,
      y1: y0 + rowDepth,
    });
  }

  // S+1..S+F: Arka ara (sağdan sola)
  for (let i = 0; i < frontCount; i += 1) {
    const colFromLeft = frontCount - 1 - i;
    const x0 = -middleHalfX + colFromLeft * frontStep;
    slots.push({
      slotNumber: sideCount + 1 + i,
      zone: 'middle',
      x0,
      x1: x0 + frontBoxWidth,
      y0: -halfY,
      y1: -halfY + frontDepth,
    });
  }

  // S+F+1..2S+F: Sol yan (üst köşeden sol öne doğru)
  for (let i = 0; i < sideCount; i += 1) {
    const y0 = startY + i * rowStep;
    slots.push({
      slotNumber: sideCount + frontCount + 1 + i,
      zone: 'left',
      x0: -sideOuterX,
      x1: -sideInnerX,
      y0,
      y1: y0 + rowDepth,
    });
  }

  // 2S+F+1..2S+2F: Ön ara (soldan sağa, 1 numaraya dönerek halkayı tamamlar)
  for (let i = 0; i < frontCount; i += 1) {
    const x0 = -middleHalfX + i * frontStep;
    slots.push({
      slotNumber: sideCount * 2 + frontCount + 1 + i,
      zone: 'front',
      x0,
      x1: x0 + frontBoxWidth,
      y0: halfY - frontDepth,
      y1: halfY,
    });
  }

  const pxMax = sideOuterX + 0.35;
  const pyMax = halfY + 0.35;

  return {
    slots,
    pxMin: -pxMax,
    pxMax,
    pyMin: -pyMax,
    pyMax,
    sideBoxCount: sideCount,
    frontBoxCount: frontCount,
    totalSlots: slots.length,
  };
}

export const WITNESS_PALLET_22_SLOTS: IsometricSlotGeometry[] = buildWitnessPalletGeometry(DEFAULT_WITNESS_PALLET_LAYOUT).slots;

export const getNextLayerLetter = (layers: string[]): string => {
  const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';
  for (const letter of alphabet) {
    if (!layers.includes(letter)) return letter;
  }
  return `K${layers.length + 1}`;
};

export const getSlotQuantity = (items: WitnessSlotItem[] | undefined): number =>
  (items || []).reduce((sum, item) => sum + (item.quantity || 0), 0);

export type SlotExpiryStatus = 'ok' | 'warning' | 'expired';

export const getSlotExpiryStatus = (
  items: WitnessSlotItem[] | undefined,
  warningDays: number
): SlotExpiryStatus => {
  if (!items || items.length === 0) return 'ok';
  const now = Date.now();
  const warnMs = Math.max(1, warningDays) * 24 * 60 * 60 * 1000;
  let hasWarning = false;
  for (const item of items) {
    if (!item.expiresAt) continue;
    const exp = new Date(item.expiresAt).getTime();
    if (!Number.isFinite(exp)) continue;
    if (exp <= now) return 'expired';
    if (exp - now <= warnMs) hasWarning = true;
  }
  return hasWarning ? 'warning' : 'ok';
};

export const addMonthsIso = (isoDate: string, months: number): string => {
  const d = new Date(isoDate);
  d.setMonth(d.getMonth() + Math.max(1, Math.floor(months || 12)));
  return d.toISOString();
};

const STORAGE_DOC = doc(db, 'systemSettings', 'witnessPalletStorage');

export function subscribeWitnessPalletStorage(
  onData: (state: WitnessPalletStorageState) => void,
  onError?: (error: Error) => void
) {
  return onSnapshot(
    STORAGE_DOC,
    snap => {
      if (!snap.exists()) {
        onData(createDefaultWitnessStorageState());
        return;
      }
      const raw = snap.data() as Partial<WitnessPalletStorageState>;
      const fallback = createDefaultWitnessStorageState();
      onData({
        settings: { ...DEFAULT_WITNESS_STORAGE_SETTINGS, ...(raw.settings || {}) },
        pallets: Array.isArray(raw.pallets) && raw.pallets.length > 0 ? raw.pallets : fallback.pallets,
        logs: Array.isArray(raw.logs) ? raw.logs : [],
        updatedAt: raw.updatedAt,
      });
    },
    err => onError?.(err)
  );
}

export async function saveWitnessPalletStorage(state: WitnessPalletStorageState): Promise<void> {
  const payload = JSON.parse(JSON.stringify({
    ...state,
    logs: (state.logs || []).slice(0, 300),
    updatedAt: new Date().toISOString(),
  }));
  await setDoc(STORAGE_DOC, payload);
}
