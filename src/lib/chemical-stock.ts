import type { ChemicalLog } from './data';

export const CHEMICAL_PRODUCTS: Record<string, string[]> = {
  '53': ['Kurşun Stifnat (Kova)', 'Tetrazen (Kova)'],
  '54': ['9mm Ecza (Şarj)', '5.56mm Ecza (Şarj)', '7.62mm Ecza (Şarj)'],
};
export type ChemicalStock = {
  version: 1;
  balances: Record<string, Record<string, number>>;
  dailyDeltas: Record<string, Record<string, number>>;
  movementCount: number;
  updatedAt: string;
};
export function chemicalDay(value: string | Date) {
  const date = new Date(value);
  if (!Number.isFinite(date.getTime())) throw new Error('Depo hareketinin tarihi geçersiz.');
  const parts = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Famagusta', year: 'numeric', month: '2-digit', day: '2-digit' }).formatToParts(date);
  return ['year', 'month', 'day'].map(type => parts.find(p => p.type === type)!.value).join('-');
}
export function chemicalDayOffset(day: string, offset: number) {
  const date = new Date(day + 'T12:00:00Z'); date.setUTCDate(date.getUTCDate() + offset);
  return date.toISOString().slice(0, 10);
}
export function chemicalRange(from: Date, to: Date) {
  // Resolve local midnights explicitly; independent of the browser's timezone and DST.
  const midnight = (day: string) => {
    let value = Date.parse(day + 'T00:00:00Z');
    for (let i = 0; i < 3; i++) {
      const parts = new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Famagusta', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23' }).formatToParts(new Date(value));
      const get = (key: string) => parts.find(p => p.type === key)!.value;
      const wall = Date.parse(`${get('year')}-${get('month')}-${get('day')}T${get('hour')}:${get('minute')}:${get('second')}Z`);
      value += Date.parse(day + 'T00:00:00Z') - wall;
    }
    return new Date(value).toISOString();
  };
  const fromDay = `${from.getFullYear()}-${String(from.getMonth() + 1).padStart(2, '0')}-${String(from.getDate()).padStart(2, '0')}`;
  const toDay = `${to.getFullYear()}-${String(to.getMonth() + 1).padStart(2, '0')}-${String(to.getDate()).padStart(2, '0')}`;
  if (fromDay > toDay) throw new Error('Başlangıç tarihi bitişten sonra olamaz.');
  return { from: midnight(fromDay), until: midnight(chemicalDayOffset(toDay, 1)) };
}
export function validateChemicalLog(log: Omit<ChemicalLog, 'id'>) {
  if (!CHEMICAL_PRODUCTS[log.warehouseId]?.includes(log.productName) || !['giriş', 'çıkış'].includes(log.type) || typeof log.quantity !== 'number' || !Number.isFinite(log.quantity) || log.quantity <= 0) throw new Error('Depo, ürün veya miktar geçersiz.');
  chemicalDay(log.timestamp);
}
export function chemicalFingerprint(log: Omit<ChemicalLog, 'id'>) {
  return JSON.stringify([log.warehouseId, log.productName, log.type, log.quantity, log.timestamp, log.userName]);
}
export function emptyChemicalStock(now = new Date()): ChemicalStock {
  return { version: 1, balances: Object.fromEntries(Object.entries(CHEMICAL_PRODUCTS).map(([id, products]) => [id, Object.fromEntries(products.map(p => [p, 0]))])), dailyDeltas: {}, movementCount: 0, updatedAt: now.toISOString() };
}
export function assertChemicalStock(stock: ChemicalStock) {
  if (stock?.version !== 1 || !Number.isSafeInteger(stock.movementCount) || stock.movementCount < 0 || !stock.dailyDeltas) throw new Error('Depo stok kurulumu veya doğrulaması gerekli.');
  for (const [id, products] of Object.entries(CHEMICAL_PRODUCTS)) for (const p of products) if (!Number.isFinite(stock.balances?.[id]?.[p]) || stock.balances[id][p] < 0) throw new Error('Depo stok bakiyesi doğrulanamadı.');
  const validKeys = new Set(Object.entries(CHEMICAL_PRODUCTS).flatMap(([id, products]) => products.map(p => id + ':' + p)));
  for (const [day, deltas] of Object.entries(stock.dailyDeltas)) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(day) || !deltas || typeof deltas !== 'object') throw new Error('Depo günlük stok özeti geçersiz.');
    for (const [key, delta] of Object.entries(deltas)) if (!validKeys.has(key) || typeof delta !== 'number' || !Number.isFinite(delta)) throw new Error('Depo günlük stok özeti geçersiz.');
  }
}
export function applyChemicalChange(stock: ChemicalStock, before: ChemicalLog | null, after: ChemicalLog | null, now = new Date()): ChemicalStock {
  assertChemicalStock(stock);
  const result: ChemicalStock = structuredClone(stock);
  const oldest = chemicalDayOffset(chemicalDay(now), -13);
  result.dailyDeltas = Object.fromEntries(Object.entries(result.dailyDeltas).filter(([day]) => day >= oldest));
  for (const [log, direction] of [[before, -1], [after, 1]] as const) {
    if (!log) continue;
    validateChemicalLog(log);
    const delta = direction * (log.type === 'giriş' ? log.quantity : -log.quantity);
    result.balances[log.warehouseId][log.productName] += delta;
    const day = chemicalDay(log.timestamp);
    if (day >= oldest) {
      const key = log.warehouseId + ':' + log.productName;
      const daily = result.dailyDeltas[day] ||= {};
      daily[key] = (daily[key] || 0) + delta;
    }
  }
  result.movementCount += Number(!!after) - Number(!!before);
  result.updatedAt = now.toISOString();
  if (Object.values(result.balances).some(products => Object.values(products).some(count => count < 0))) throw new Error('Bu işlem stoku eksiye düşürüyor. Güncel stok ve hareket miktarını kontrol edin.');
  assertChemicalStock(result);
  return result;
}
export function buildChemicalStock(logs: ChemicalLog[], now = new Date()) {
  const stock = emptyChemicalStock(now), oldest = chemicalDayOffset(chemicalDay(now), -13);
  const ids = new Set<string>();
  for (const log of logs) {
    validateChemicalLog(log);
    if (!log.id || ids.has(log.id)) throw new Error('Tekrarlanan veya eksik depo hareket kimliği.');
    ids.add(log.id);
    const delta = log.type === 'giriş' ? log.quantity : -log.quantity;
    stock.balances[log.warehouseId][log.productName] += delta;
    const day = chemicalDay(log.timestamp);
    if (day >= oldest) {
      const daily = stock.dailyDeltas[day] ||= {}, key = log.warehouseId + ':' + log.productName;
      daily[key] = (daily[key] || 0) + delta;
    }
  }
  stock.movementCount = logs.length;
  assertChemicalStock(stock);
  return stock;
}
export function chemicalWeeklyChart(stock: ChemicalStock, now = new Date()) {
  const today = chemicalDay(now), values: Record<string, number> = {};
  for (const [id, products] of Object.entries(stock.balances)) for (const [p, count] of Object.entries(products)) values[id + ':' + p] = count;
  // Future-dated imported records must not distort today's closing balance.
  for (const [day, deltas] of Object.entries(stock.dailyDeltas)) if (day > today) for (const [key, delta] of Object.entries(deltas)) values[key] -= delta;
  const rows = [];
  for (let i = 0; i < 7; i++) {
    const day = chemicalDayOffset(today, -i);
    rows.unshift({ name: i === 0 ? 'Bugün' : new Date(day + 'T12:00:00Z').toLocaleDateString('tr-TR', { weekday: 'short', timeZone: 'Asia/Famagusta' }), ...Object.fromEntries(Object.entries(values).map(([key, value]) => [key.slice(key.indexOf(':') + 1), value])) });
    for (const [key, delta] of Object.entries(stock.dailyDeltas[day] || {})) values[key] -= delta;
  }
  return rows;
}
