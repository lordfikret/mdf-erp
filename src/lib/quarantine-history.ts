import type { QuarantineItem, QuarantineHistoryEntry } from './data';

export type QuarantineHistoryChange = { action: 'edit'; note: string; quantity: number | null } | { action: 'delete' | 'restore' };

export function approvedQuarantineDecisions(items: readonly QuarantineItem[]) {
  return items
    .filter(item => !item.deletedAt && item.releaseRequest?.status === 'approved')
    .sort((a, b) => (b.releaseRequest?.reviewedAt || '').localeCompare(a.releaseRequest?.reviewedAt || ''));
}

export function quarantineHistory(item: QuarantineItem): QuarantineHistoryEntry[] {
  if (item.history?.length) return item.history;
  return [
    { id: `${item.id}-entry`, action: 'entry', timestamp: item.entryDate, userName: item.enteredBy, note: item.reason, quantity: item.approxQuantity },
    ...(item.status === 'released' && item.releaseDate ? [{ id: `${item.id}-release`, action: 'released' as const, timestamp: item.releaseDate, userName: item.releasedBy || '—', note: item.releaseReason || '', quantity: item.approxQuantity }] : []),
  ];
}

export function changeQuarantineHistory(item: QuarantineItem, entryId: string, change: QuarantineHistoryChange, actor: { id: string; name: string; role: string }, now: string): QuarantineHistoryEntry[] {
  if (actor.role !== 'Admin') throw new Error('İşlem geçmişini yalnızca Admin düzenleyebilir veya silebilir.');
  if (!['edit', 'delete', 'restore'].includes(change.action)) throw new Error('Geçersiz geçmiş işlemi.');
  const entries = quarantineHistory(item);
  const entry = entries.find(row => row.id === entryId);
  if (!entry) throw new Error('İşlem geçmişi kaydı bulunamadı.');
  if (change.action === 'edit' && entry.deletedAt) throw new Error('Önce silinen kaydı geri alın.');
  if (change.action === 'edit' && change.quantity !== null && (!Number.isSafeInteger(change.quantity) || change.quantity < 0)) throw new Error('Miktar sıfır veya pozitif bir tam sayı olmalıdır.');
  if ((change.action === 'delete' && entry.deletedAt) || (change.action === 'restore' && !entry.deletedAt)) return entries;
  const revision = { action: change.action, timestamp: now, userId: actor.id, userName: actor.name, note: entry.note || '', quantity: entry.quantity ?? null };
  return entries.map(row => {
    if (row.id !== entryId) return row;
    const { quantity: _previousQuantity, ...withoutQuantity } = row;
    return {
      ...(change.action === 'edit' ? withoutQuantity : row),
      ...(change.action === 'edit' ? { note: change.note.trim(), ...(change.quantity !== null ? { quantity: change.quantity } : {}), editedAt: now, editedBy: actor.name } : { deletedAt: change.action === 'delete' ? now : null, deletedBy: change.action === 'delete' ? actor.name : null }),
      revisions: [...(row.revisions || []), revision],
    };
  });
}
