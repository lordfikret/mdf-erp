export const armoryDemoKey = 'medef.armory.sandbox.v1';
export const isArmoryDemoHost = (hostname: string) => ['localhost', '127.0.0.1', '[::1]'].includes(hostname);

export const armoryPdfFields = [
  { key: 'number', label: 'No' },
  { key: 'brand', label: 'Marka' },
  { key: 'model', label: 'Model' },
  { key: 'type', label: 'Türü' },
  { key: 'caliber', label: 'Kalibre' },
  { key: 'barrelLength', label: 'Namlu Uzunluğu' },
  { key: 'assignedPerson', label: 'Zimmetli Personel', sensitive: true },
  { key: 'location', label: 'Bulunduğu Yer', sensitive: true },
  { key: 'spareBarrel', label: 'Yedek Namlu' },
  { key: 'magazine', label: 'Şarjör' },
  { key: 'optic', label: 'Dürbün / Aparat' },
  { key: 'case', label: 'Silah Kutusu' },
  { key: 'sling', label: 'Askı Kayışı' },
  { key: 'grip', label: 'Tutamak' },
  { key: 'stock', label: 'Yedek Dipçik / Tampon' },
  { key: 'maintenanceKit', label: 'Bakım Kiti' },
  { key: 'description', label: 'Açıklamalar' },
] as const;
export type ArmoryPdfField = typeof armoryPdfFields[number]['key'];

export type ArmoryItem = {
  id: string; name: string; serial: string; cabinet: string; accessories: string;
  maintenance: 'Kontrol edildi' | 'Bakım bekliyor' | 'Arızalı'; image?: string;
  custody: 'available' | 'out'; qr?: string; archived?: boolean;
  details?: Partial<Record<ArmoryPdfField, string>>;
};
export type ArmoryEvent = {
  id: string; itemId: string; action: 'Teslim' | 'İade' | 'Bakım' | 'Arıza' | 'Düzeltme' | 'Arşiv' | 'QR oluşturuldu' | 'QR yenilendi';
  method: 'QR' | 'Manuel'; note: string; actor: string; timestamp: string; corrects?: string;
};
export type ArmoryDemo = { items: ArmoryItem[]; events: ArmoryEvent[] };

export function createArmoryDemo(): ArmoryDemo {
  return { items: [], events: [] };
}

export function withoutArmorySeeds(state: ArmoryDemo): ArmoryDemo {
  const starterIds = new Set(['demo-1', 'demo-2']);
  return { items: state.items.filter(item => !starterIds.has(item.id)), events: state.events.filter(event => !starterIds.has(event.itemId)) };
}

export function findArmoryQr(state: ArmoryDemo, token: string) {
  if (!/^[a-f0-9-]{36}$/i.test(token)) return undefined;
  return state.items.find(item => !item.archived && item.qr === token);
}

export function recordArmoryCustody(state: ArmoryDemo, event: ArmoryEvent) {
  if (event.action !== 'Teslim' && event.action !== 'İade') throw new Error('Geçersiz işlem.');
  const item = state.items.find(row => row.id === event.itemId && !row.archived);
  if (!item) throw new Error('Aktif kayıt bulunamadı.');
  const next = event.action === 'Teslim' ? 'out' : 'available';
  if (item.custody === next) throw new Error('Bu işlem zaten kayıtlı.');
  return { items: state.items.map(row => row.id === item.id ? { ...row, custody: next } : row), events: [event, ...state.events] } satisfies ArmoryDemo;
}

export function archiveArmoryItem(state: ArmoryDemo, event: ArmoryEvent) {
  const item = state.items.find(row => row.id === event.itemId && !row.archived);
  if (!item || item.custody === 'out') throw new Error('Önce iade kaydı yapılmalı.');
  return { items: state.items.map(row => row.id === item.id ? { ...row, archived: true, qr: undefined } : row), events: [event, ...state.events] };
}

export function rotateArmoryQr(state: ArmoryDemo, itemId: string, token: string, event: ArmoryEvent) {
  if (state.items.some(row => row.qr === token) || !/^[a-f0-9-]{36}$/i.test(token)) throw new Error('Geçersiz QR kodu.');
  if (!state.items.some(row => row.id === itemId && !row.archived)) throw new Error('Aktif kayıt bulunamadı.');
  return { items: state.items.map(row => row.id === itemId ? { ...row, qr: token } : row), events: [event, ...state.events] };
}

export function armoryPrintRows(state: ArmoryDemo) {
  return state.items.filter(row => !row.archived).map(({ name, maintenance, custody }) => ({ name, maintenance, custody }));
}

export function armoryListRows(state: ArmoryDemo, archived: boolean, search: string, sensitive: boolean) {
  const normalize = (value: string) => value.normalize('NFC').toLocaleLowerCase('tr-TR');
  const query = normalize(search.trim());
  return state.items.filter(item => Boolean(item.archived) === archived)
    .filter(item => !query || [item.name, item.accessories, item.details?.brand || '', item.details?.model || '', item.details?.type || '', ...(sensitive ? [item.serial, item.cabinet, item.details?.location || '', item.details?.assignedPerson || ''] : [])].some(value => normalize(value).includes(query)))
    .sort((a, b) => a.name.localeCompare(b.name, 'tr-TR', { numeric: true }));
}
