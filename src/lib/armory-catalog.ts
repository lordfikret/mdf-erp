export const catalogFields = [
  ['brand', 'Marka'], ['model', 'Model'], ['type', 'Türü'], ['caliber', 'Kalibre'],
  ['barrelLength', 'Namlu Uzunluğu'], ['case', 'Silah Kutusu'], ['sling', 'Askı Kayışı'], ['maintenanceKit', 'Bakım Kiti'],
] as const;

export type CatalogField = typeof catalogFields[number][0];
export type CatalogRow = Partial<Record<CatalogField, string>> & {
  number: number; serial?: string; archived?: boolean; revision?: number; image?: string;
};

export class CatalogError extends Error {
  constructor(message: string, public status = 400) { super(message); }
}

export function updateCatalog(rows: CatalogRow[], input: unknown): CatalogRow[] {
  if (!input || typeof input !== 'object' || Array.isArray(input)) throw new CatalogError('Geçersiz işlem.');
  const data = input as Record<string, unknown>;
  const { action, number, revision } = data;
  if (action !== 'add' && action !== 'edit' && action !== 'archive' && action !== 'restore') throw new CatalogError('Geçersiz işlem.');
  const existing = rows.find(row => row.number === number);
  if (action !== 'add' && !existing) throw new CatalogError('Kayıt bulunamadı.', 404);
  if (existing && action !== 'add' && (existing.revision ?? 0) !== revision) {
    throw new CatalogError('Kayıt başka bir işlemle değişti. Listeyi yenileyip tekrar deneyin.', 409);
  }
  if (action === 'archive' || action === 'restore') {
    return rows.map(row => row === existing ? { ...row, archived: action === 'archive', revision: (row.revision ?? 0) + 1 } : row);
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
  const image = data.image === null ? {image: undefined} : typeof data.image === 'string' ? {image: data.image} : {};
  if (action === 'add') {
    return [...rows, { ...clean, ...image, number: rows.reduce((max, row) => Math.max(max, row.number), 0) + 1, revision: 1 }];
  }
  if (existing?.archived) throw new CatalogError('Düzenlemek için önce kaydı geri alın.', 409);
  return rows.map(row => row === existing ? { ...row, ...clean, ...image, revision: (row.revision ?? 0) + 1 } : row);
}
