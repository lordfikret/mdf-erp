import type { GkkProduct } from './data';

export type GkkProductGroup = { id: string; name: string };
export const ALL_GKK_PRODUCTS = '__all';
export const UNGROUPED_GKK_PRODUCTS = '__ungrouped';

export function gkkProductSearch(value: string) {
  return value.toLocaleLowerCase('tr-TR').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/ı/g, 'i').trim();
}

export function readGkkProductGroups(value: unknown): GkkProductGroup[] {
  if (!Array.isArray(value)) return [];
  const seen = new Set<string>();
  return value.filter((group): group is GkkProductGroup => {
    if (!group || typeof group.id !== 'string' || typeof group.name !== 'string' || !group.name.trim() || !group.id || group.id.startsWith('__') || seen.has(group.id)) return false;
    seen.add(group.id);
    return true;
  }).map(group => ({ id: group.id, name: group.name.trim() })).sort((a, b) => a.name.localeCompare(b.name, 'tr'));
}

export function changeGkkProductGroup(groups: GkkProductGroup[], id: string, name: string, creating: boolean): GkkProductGroup[] {
  name = name.trim().replace(/\s+/g, ' ');
  if (!name || name.length > 80) throw new Error('Grup adı 1–80 karakter olmalı.');
  if (!id || id.startsWith('__')) throw new Error('Geçersiz grup kimliği.');
  if (groups.some(group => group.id !== id && gkkProductSearch(group.name) === gkkProductSearch(name))) throw new Error('Bu isimde bir grup zaten var.');
  const exists = groups.some(group => group.id === id);
  if (creating === exists) throw new Error(creating ? 'Grup zaten var.' : 'Grup bulunamadı. Listeyi yenileyin.');
  return readGkkProductGroups(creating ? [...groups, { id, name }] : groups.map(group => group.id === id ? { id, name } : group));
}

export function gkkProductGroupId(product: Pick<GkkProduct, 'groupId'>, groups: GkkProductGroup[]) {
  return groups.some(group => group.id === product.groupId) ? product.groupId! : UNGROUPED_GKK_PRODUCTS;
}

export function filterGkkProducts(products: GkkProduct[], groups: GkkProductGroup[], group: string, search: string) {
  const query = gkkProductSearch(search);
  // Search deliberately spans all groups; clearing it restores the chosen group.
  return products.filter(product => query
    ? gkkProductSearch(`${product.code} ${product.name}`).includes(query)
    : group === ALL_GKK_PRODUCTS || gkkProductGroupId(product, groups) === group
  ).sort((a, b) => a.name.localeCompare(b.name, 'tr') || a.code.localeCompare(b.code, 'tr', { numeric: true }));
}
