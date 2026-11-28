export const catalogFields = [
  ['brand', 'Marka'], ['model', 'Model'], ['type', 'Türü'], ['caliber', 'Kalibre'],
  ['barrelLength', 'Namlu Uzunluğu'], ['case', 'Silah Kutusu'], ['sling', 'Askı Kayışı'], ['maintenanceKit', 'Bakım Kiti'],
] as const;

export const ARMORY_STATUSES = ['Faal', 'Bakımda', 'Arızalı', 'Zimmetli', 'Kullanım Dışı'] as const;
export type ArmoryStatus = typeof ARMORY_STATUSES[number];

export type ArmoryHistoryType = 'maintenance' | 'fault' | 'note';
export type ArmoryHistoryEntry = {
  id: string;
  type: ArmoryHistoryType;
  date: string;
  title: string;
  description?: string;
  performedBy?: string;
  resolved?: boolean;
  createdAt: string;
};

export type CatalogField = typeof catalogFields[number][0];
export type CatalogRow = Partial<Record<CatalogField, string>> & {
  number: number;
  serial?: string;
  status?: string;
  notes?: string;
  history?: ArmoryHistoryEntry[];
  archived?: boolean;
  revision?: number;
  image?: string;
};

export class CatalogError extends Error {
  constructor(message: string, public status = 400) { super(message); }
}

const VALID_ACTIONS = new Set(['add', 'edit', 'archive', 'restore', 'add_history', 'toggle_history_resolved', 'delete_history']);
const VALID_HISTORY_TYPES = new Set<ArmoryHistoryType>(['maintenance', 'fault', 'note']);

function sanitizeHistoryEntry(entry: unknown): ArmoryHistoryEntry | null {
  if (!entry || typeof entry !== 'object' || Array.isArray(entry)) return null;
  const e = entry as Record<string, unknown>;
  if (typeof e.id !== 'string' || !e.id) return null;
  if (typeof e.type !== 'string' || !VALID_HISTORY_TYPES.has(e.type as ArmoryHistoryType)) return null;
  if (typeof e.date !== 'string' || !e.date) return null;
  if (typeof e.title !== 'string' || !e.title) return null;
  return {
    id: e.id.slice(0, 64),
    type: e.type as ArmoryHistoryType,
    date: e.date.slice(0, 20),
    title: e.title.slice(0, 160),
    ...(typeof e.description === 'string' && e.description.trim() ? { description: e.description.slice(0, 1000) } : {}),
    ...(typeof e.performedBy === 'string' && e.performedBy.trim() ? { performedBy: e.performedBy.slice(0, 100) } : {}),
    ...(typeof e.resolved === 'boolean' ? { resolved: e.resolved } : {}),
    createdAt: typeof e.createdAt === 'string' && e.createdAt ? e.createdAt.slice(0, 40) : new Date().toISOString(),
  };
}

export function sanitizeHistoryList(list: unknown): ArmoryHistoryEntry[] {
  if (!Array.isArray(list)) return [];
  return list.map(sanitizeHistoryEntry).filter((x): x is ArmoryHistoryEntry => x !== null);
}

export function updateCatalog(rows: CatalogRow[], input: unknown): CatalogRow[] {
  if (!input || typeof input !== 'object' || Array.isArray(input)) throw new CatalogError('Geçersiz işlem.');
  const data = input as Record<string, unknown>;
  const { action, number, revision } = data;
  if (typeof action !== 'string' || !VALID_ACTIONS.has(action)) throw new CatalogError('Geçersiz işlem.');
  const existing = rows.find(row => row.number === number);
  if (action !== 'add' && !existing) throw new CatalogError('Kayıt bulunamadı.', 404);
  if (existing && action !== 'add' && (existing.revision ?? 0) !== revision) {
    throw new CatalogError('Kayıt başka bir işlemle değişti. Listeyi yenileyip tekrar deneyin.', 409);
  }
  if (action === 'archive' || action === 'restore') {
    return rows.map(row => row === existing ? { ...row, archived: action === 'archive', revision: (row.revision ?? 0) + 1 } : row);
  }
  if (action === 'add_history') {
    if (existing?.archived) throw new CatalogError('Arşivdeki kayda geçmiş eklenemez.', 409);
    const raw = data.entry;
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) throw new CatalogError('Geçersiz geçmiş kaydı.');
    const e = raw as Record<string, unknown>;
    const type = typeof e.type === 'string' && VALID_HISTORY_TYPES.has(e.type as ArmoryHistoryType) ? (e.type as ArmoryHistoryType) : null;
    if (!type) throw new CatalogError('Geçersiz kayıt türü.');
    const title = typeof e.title === 'string' ? e.title.trim() : '';
    if (!title || title.length > 160) throw new CatalogError('İşlem başlığı 1-160 karakter olmalıdır.');
    const date = typeof e.date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(e.date.trim()) ? e.date.trim() : new Date().toISOString().slice(0, 10);
    const description = typeof e.description === 'string' ? e.description.trim() : '';
    if (description.length > 1000) throw new CatalogError('Açıklama en fazla 1000 karakter olabilir.');
    const performedBy = typeof e.performedBy === 'string' ? e.performedBy.trim().slice(0, 100) : '';
    const entry: ArmoryHistoryEntry = {
      id: `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`,
      type,
      date,
      title,
      ...(description ? { description } : {}),
      ...(performedBy ? { performedBy } : {}),
      ...(type === 'fault' ? { resolved: Boolean(e.resolved) } : {}),
      createdAt: new Date().toISOString(),
    };
    const nextStatus = typeof data.newStatus === 'string' && data.newStatus.trim() ? data.newStatus.trim().slice(0, 60) : undefined;
    return rows.map(row => row === existing ? {
      ...row,
      ...(nextStatus ? { status: nextStatus } : {}),
      history: [entry, ...sanitizeHistoryList(row.history)],
      revision: (row.revision ?? 0) + 1,
    } : row);
  }
  if (action === 'toggle_history_resolved') {
    const entryId = typeof data.entryId === 'string' ? data.entryId : '';
    if (!entryId) throw new CatalogError('Geçmiş kaydı bulunamadı.');
    const list = sanitizeHistoryList(existing?.history);
    if (!list.some(item => item.id === entryId)) throw new CatalogError('Geçmiş kaydı bulunamadı.', 404);
    const nextList = list.map(item => item.id === entryId ? { ...item, resolved: !item.resolved } : item);
    return rows.map(row => row === existing ? { ...row, history: nextList, revision: (row.revision ?? 0) + 1 } : row);
  }
  if (action === 'delete_history') {
    const entryId = typeof data.entryId === 'string' ? data.entryId : '';
    if (!entryId) throw new CatalogError('Geçmiş kaydı bulunamadı.');
    const list = sanitizeHistoryList(existing?.history);
    const nextList = list.filter(item => item.id !== entryId);
    if (nextList.length === list.length) throw new CatalogError('Geçmiş kaydı bulunamadı.', 404);
    return rows.map(row => row === existing ? { ...row, history: nextList, revision: (row.revision ?? 0) + 1 } : row);
  }
  if (!data.fields || typeof data.fields !== 'object' || Array.isArray(data.fields)) throw new CatalogError('Kayıt bilgilerini kontrol edin.');
  const fields = data.fields as Record<string, unknown>;
  const clean: Partial<Record<CatalogField, string>> = {};
  for (const [key] of catalogFields) {
    const value = fields[key];
    if (typeof value !== 'string' || value.length > 120) throw new CatalogError('Katalog alanları en fazla 120 karakter olabilir.');
    clean[key] = value.trim();
  }
  if (!clean.model) throw new CatalogError('Model alanı zorunludur.');
  const statusRaw = fields.status;
  const status = typeof statusRaw === 'string' && statusRaw.trim() ? statusRaw.trim().slice(0, 60) : (existing?.status || 'Faal');
  const notesRaw = fields.notes;
  if (notesRaw !== undefined && (typeof notesRaw !== 'string' || notesRaw.length > 1000)) {
    throw new CatalogError('Açıklama en fazla 1000 karakter olabilir.');
  }
  const notes = typeof notesRaw === 'string' ? notesRaw.trim() : (existing?.notes ?? '');
  const image = data.image === null ? {image: undefined} : typeof data.image === 'string' ? {image: data.image} : {};
  if (action === 'add') {
    return [...rows, { ...clean, status, ...(notes ? { notes } : {}), history: [], ...image, number: rows.reduce((max, row) => Math.max(max, row.number), 0) + 1, revision: 1 }];
  }
  if (existing?.archived) throw new CatalogError('Düzenlemek için önce kaydı geri alın.', 409);
  return rows.map(row => row === existing ? { ...row, ...clean, status, notes: notes || undefined, ...image, revision: (row.revision ?? 0) + 1 } : row);
}
