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

export type WitnessStoragePallet = {
  id: string;
  name: string;
  code: string;
  layers: string[]; // ['A', 'B', 'C']
  /** key: `${layer}${slotNumber}` (örn. "A3", "B14") */
  slots: Record<string, WitnessSlotItem[]>;
  settings?: WitnessStorageSettings;
  createdAt: string;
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

/**
 * 1 katta toplam 22 koli (ortası boş çerçeve dizilimi):
 * - 1..9: Sol yan (içe doğru 9 yatay koli)
 * - 10..11: Arka ara (2 dikey koli)
 * - 12..20: Sağ yan (içe doğru 9 yatay koli)
 * - 21..22: Ön ara (2 dikey koli)
 * - Paletin tam ortası (y: -2.0..+2.0, x: -1.85..+1.85) boş bırakılır.
 */
export const WITNESS_PALLET_22_SLOTS: IsometricSlotGeometry[] = (() => {
  const slots: IsometricSlotGeometry[] = [];
  const rowStep = 1.13;
  const rowDepth = 1.04;
  const startY = -5.1;

  // 1..9: Sol yan (içe doğru 9 koli)
  for (let i = 0; i < 9; i += 1) {
    const y0 = startY + i * rowStep;
    slots.push({ slotNumber: i + 1, zone: 'left', x0: -4.85, x1: -2.0, y0, y1: y0 + rowDepth });
  }

  // 10..11: Ön arada dikey 2 koli
  slots.push({ slotNumber: 10, zone: 'front', x0: -1.78, x1: -0.12, y0: 2.15, y1: 5.1 });
  slots.push({ slotNumber: 11, zone: 'front', x0: 0.12, x1: 1.78, y0: 2.15, y1: 5.1 });

  // 12..20: Sağ yan (önden arkaya doğru: 12 en önde 11'in yanında, 20 en arkada)
  for (let i = 0; i < 9; i += 1) {
    const rowFromBack = 8 - i;
    const y0 = startY + rowFromBack * rowStep;
    slots.push({ slotNumber: 12 + i, zone: 'right', x0: 2.0, x1: 4.85, y0, y1: y0 + rowDepth });
  }

  // 21..22: Arka arada dikey 2 koli (21 sağda 20'nin yanında, 22 solda 1'in yanında)
  slots.push({ slotNumber: 21, zone: 'middle', x0: 0.12, x1: 1.78, y0: -5.1, y1: -2.15 });
  slots.push({ slotNumber: 22, zone: 'middle', x0: -1.78, x1: -0.12, y0: -5.1, y1: -2.15 });

  return slots;
})();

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
