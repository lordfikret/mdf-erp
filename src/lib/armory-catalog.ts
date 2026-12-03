export const catalogFields = [
  ['brand', 'Marka'], ['model', 'Model'], ['type', 'Türü'], ['caliber', 'Kalibre'],
  ['barrelLength', 'Namlu Uzunluğu'], ['case', 'Silah Kutusu'], ['sling', 'Askı Kayışı'], ['maintenanceKit', 'Bakım Kiti'],
] as const;

export const ARMORY_STATUSES = ['Faal', 'Bakımda', 'Arızalı', 'Zimmetli', 'Kullanım Dışı'] as const;
export type ArmoryStatus = typeof ARMORY_STATUSES[number];

export const ARMORY_CHECKOUT_REASONS = [
  'Fonksiyon Testi',
  'Dağılım Testi',
  'Şartlandırma Testi',
  'Misafir',
  'Diğer',
] as const;
export type ArmoryCheckoutReason = typeof ARMORY_CHECKOUT_REASONS[number];

export type ArmoryCheckoutState = {
  checkedOutAt: string;
  takenBy: string;
  reasonType: string;
  reason: string;
  notes?: string;
};

export type ArmoryHistoryType = 'maintenance' | 'fault' | 'note' | 'checkout' | 'checkin';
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
  activeCheckout?: ArmoryCheckoutState;
  history?: ArmoryHistoryEntry[];
  archived?: boolean;
  revision?: number;
  image?: string;
};

export class CatalogError extends Error {
  constructor(message: string, public status = 400) { super(message); }
}

const VALID_ACTIONS = new Set([
  'add', 'edit', 'archive', 'restore',
  'add_history', 'toggle_history_resolved', 'delete_history', 'delete_movement',
  'checkout', 'checkin',
]);
const VALID_HISTORY_TYPES = new Set<ArmoryHistoryType>(['maintenance', 'fault', 'note', 'checkout', 'checkin']);

export function sanitizeCheckoutState(raw: unknown): ArmoryCheckoutState | undefined {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return undefined;
  const c = raw as Record<string, unknown>;
  if (typeof c.checkedOutAt !== 'string' || !c.checkedOutAt) return undefined;
  if (typeof c.reason !== 'string' || !c.reason.trim()) return undefined;
  return {
    checkedOutAt: c.checkedOutAt.slice(0, 40),
    takenBy: typeof c.takenBy === 'string' && c.takenBy.trim() ? c.takenBy.trim().slice(0, 100) : 'Personel',
    reasonType: typeof c.reasonType === 'string' && c.reasonType.trim() ? c.reasonType.trim().slice(0, 60) : c.reason.trim().slice(0, 60),
    reason: c.reason.trim().slice(0, 160),
    ...(typeof c.notes === 'string' && c.notes.trim() ? { notes: c.notes.trim().slice(0, 500) } : {}),
  };
}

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
  if (action === 'delete_movement') {
    const rawIds = Array.isArray(data.entryIds) ? data.entryIds : [];
    const idSet = new Set(rawIds.filter((id): id is string => typeof id === 'string' && id.trim().length > 0));
    const clearActiveCheckout = Boolean(data.clearActiveCheckout);
    if (idSet.size === 0 && !clearActiveCheckout) throw new CatalogError('Silinecek kayıt bulunamadı.');
    const list = sanitizeHistoryList(existing?.history);
    const nextList = list.filter(item => !idSet.has(item.id));
    if (nextList.length === list.length && !(clearActiveCheckout && existing?.activeCheckout)) {
      throw new CatalogError('Hareket kaydı bulunamadı.', 404);
    }
    return rows.map(row => row === existing ? {
      ...row,
      ...(clearActiveCheckout ? { activeCheckout: undefined } : {}),
      history: nextList,
      revision: (row.revision ?? 0) + 1,
    } : row);
  }
  if (action === 'checkout') {
    if (existing?.archived) throw new CatalogError('Arşivdeki silah için çıkış yapılamaz.', 409);
    if (existing?.activeCheckout) throw new CatalogError('Bu silah zaten çıkış yapılmış durumda.', 409);
    const reasonType = typeof data.reasonType === 'string' ? data.reasonType.trim() : '';
    if (!reasonType || reasonType.length > 60) throw new CatalogError('Çıkış amacı seçilmelidir.');
    const customReason = typeof data.customReason === 'string' ? data.customReason.trim() : '';
    if (reasonType === 'Diğer' && !customReason) throw new CatalogError('Diğer seçeneği için açıklama girilmelidir.');
    const reason = reasonType === 'Diğer' ? `Diğer: ${customReason.slice(0, 140)}` : reasonType;
    const takenBy = typeof data.takenBy === 'string' && data.takenBy.trim() ? data.takenBy.trim().slice(0, 100) : 'Personel';
    const checkoutNotes = typeof data.notes === 'string' ? data.notes.trim().slice(0, 500) : '';
    const now = new Date().toISOString();
    const activeCheckout: ArmoryCheckoutState = {
      checkedOutAt: now,
      takenBy,
      reasonType,
      reason,
      ...(checkoutNotes ? { notes: checkoutNotes } : {}),
    };
    const entry: ArmoryHistoryEntry = {
      id: `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`,
      type: 'checkout',
      date: now.slice(0, 10),
      title: `Çıkış yapıldı · ${reason}`,
      ...(checkoutNotes ? { description: checkoutNotes } : {}),
      performedBy: takenBy,
      createdAt: now,
    };
    return rows.map(row => row === existing ? {
      ...row,
      activeCheckout,
      history: [entry, ...sanitizeHistoryList(row.history)],
      revision: (row.revision ?? 0) + 1,
    } : row);
  }
  if (action === 'checkin') {
    if (!existing?.activeCheckout) throw new CatalogError('Bu silah zaten silahlıkta (giriş yapılmış).', 409);
    const returnedBy = typeof data.returnedBy === 'string' && data.returnedBy.trim()
      ? data.returnedBy.trim().slice(0, 100)
      : existing.activeCheckout.takenBy;
    const checkinNotes = typeof data.notes === 'string' ? data.notes.trim().slice(0, 500) : '';
    const maintenanceDone = Boolean(data.maintenanceDone);
    const maintenanceNotes = typeof data.maintenanceNotes === 'string' ? data.maintenanceNotes.trim().slice(0, 500) : '';
    const nextStatus = typeof data.nextStatus === 'string' && data.nextStatus.trim() ? data.nextStatus.trim().slice(0, 60) : undefined;
    const now = new Date().toISOString();
    const today = now.slice(0, 10);
    const newEntries: ArmoryHistoryEntry[] = [];
    if (maintenanceDone) {
      newEntries.push({
        id: `${Date.now().toString(36)}-m-${Math.random().toString(36).slice(2, 6)}`,
        type: 'maintenance',
        date: today,
        title: `Giriş sonrası bakım yapıldı (${existing.activeCheckout.reason})`,
        ...(maintenanceNotes ? { description: maintenanceNotes } : {}),
        performedBy: returnedBy,
        createdAt: now,
      });
    }
    const summaryDesc = [
      `Çıkış amacı: ${existing.activeCheckout.reason}`,
      maintenanceDone ? 'Bakım yapıldı' : 'Bakım işaretlenmedi',
      checkinNotes,
    ].filter(Boolean).join(' · ');
    newEntries.push({
      id: `${Date.now().toString(36)}-i-${Math.random().toString(36).slice(2, 6)}`,
      type: 'checkin',
      date: today,
      title: `Giriş yapıldı · ${existing.activeCheckout.reason}`,
      description: summaryDesc,
      performedBy: returnedBy,
      createdAt: now,
    });
    return rows.map(row => row === existing ? {
      ...row,
      activeCheckout: undefined,
      ...(nextStatus ? { status: nextStatus } : {}),
      history: [...newEntries, ...sanitizeHistoryList(row.history)],
      revision: (row.revision ?? 0) + 1,
    } : row);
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
