import type { QuarantineItem, QuarantineHistoryEntry, QuarantineReleaseRequest } from './data';

export type QuarantineHistoryChange = { action: 'edit'; note: string; quantity: number | null } | { action: 'delete' | 'restore' };

export function approvedQuarantineDecisions(items: readonly QuarantineItem[]) {
  return items
    .filter(item => !item.deletedAt && !item.releaseRequest?.removedFromApprovalsAt && (item.releaseRequest?.status === 'approved' || !!item.releaseRequest?.generalManagerDecision))
    .sort((a, b) => (b.releaseRequest?.reviewedAt || '').localeCompare(a.releaseRequest?.reviewedAt || ''));
}

export function quarantineReleaseVersion(request?: QuarantineReleaseRequest | null) {
  return request ? JSON.stringify([request.requestedAt, request.status, request.reviewedAt, request.generalManagerDecision?.reviewedAt, request.completedAt, request.removedFromApprovalsAt]) : '';
}

export function isOpenQuarantineRelease(item: QuarantineItem) {
  const request = item.releaseRequest;
  return item.status === 'active' && !!request && !request.completedAt && (request.status === 'pending' || request.status === 'approved');
}

export function removeQuarantineReleaseFromApprovals(
  item: QuarantineItem, expectedVersion: string,
  actor: { role: string; name: string; id: string }, now: string, historyId: string,
) {
  if (actor.role !== 'Admin') throw new Error('Talepleri yalnızca Admin kaldırabilir.');
  const request = item.releaseRequest;
  if (item.deletedAt || !request || request.removedFromApprovalsAt || quarantineReleaseVersion(request) !== expectedVersion) {
    throw new Error('Talep değişti veya listeden kaldırılmış. Listeyi yenileyin.');
  }
  const cancel = isOpenQuarantineRelease(item);
  const entry: QuarantineHistoryEntry = {
    id: historyId, action: 'release_request_removed', timestamp: now, userId: actor.id, userName: actor.name,
    quantity: request.quantity,
    note: cancel ? 'Çıkış talebi Admin tarafından iptal edildi. Ürün karantinada kaldı.' : 'Karar Admin tarafından Çıkış Onayları listesinden kaldırıldı.',
    ...(cancel ? { releaseRequestSnapshot: request } : {}),
  };
  return { releaseRequest: cancel ? null : { ...request, removedFromApprovalsAt: now }, history: [...quarantineHistory(item), entry] };
}

export const isQuarantineGeneralManager = (role?: string) => role?.trim().toUpperCase() === 'CEO' || role?.trim().toLocaleLowerCase('tr-TR') === 'genel müdür';
export const awaitsQuarantineGeneralManager = (item: QuarantineItem) =>
  !item.deletedAt && item.status === 'active' && item.releaseRequest?.status === 'approved' &&
  !item.releaseRequest.completedAt && !item.releaseRequest.generalManagerDecision;
export const hasFinalQuarantineApproval = (request?: QuarantineReleaseRequest | null) =>
  request?.status === 'approved' && request.generalManagerDecision?.status === 'approved' && !request.completedAt;

export function reviewQuarantineAsGeneralManager(
  item: QuarantineItem, expectedRequestDate: string, status: 'approved' | 'rejected', note: string,
  actor: { role: string; name: string; id: string; hasGmPermission?: boolean }, now: string, historyId: string,
) {
  const isAdmin = actor.role === 'Admin';
  if (!isAdmin && !actor.hasGmPermission && !isQuarantineGeneralManager(actor.role)) {
    throw new Error('Bu kararı yalnızca Genel Müdür veya yetkili kullanıcı verebilir.');
  }
  if (status !== 'approved' && status !== 'rejected') throw new Error('Geçersiz karar.');
  if (typeof note !== 'string' || note.trim().length > 2000) throw new Error('Karar notu en fazla 2.000 karakter olabilir.');
  const request = item.releaseRequest;
  if (!request || !awaitsQuarantineGeneralManager(item) || request.requestedAt !== expectedRequestDate) {
    throw new Error('Talep değişti veya artık Genel Müdür onayı beklemiyor.');
  }
  if (!isAdmin && request.reviewedById === actor.id) throw new Error('Direktör kararı ve Genel Müdür kararı farklı kişilerce verilmelidir.');
  const releaseRequest: QuarantineReleaseRequest = {
    ...request,
    status: status === 'rejected' ? 'rejected' : 'approved',
    generalManagerDecision: { status, reviewedAt: now, reviewedById: actor.id, reviewedByName: actor.name, note: note.trim() },
  };
  const entry: QuarantineHistoryEntry = {
    id: historyId, action: status === 'approved' ? 'general_manager_approved' : 'general_manager_rejected',
    timestamp: now, userId: actor.id, userName: actor.name, quantity: request.quantity,
    note: note.trim() || (status === 'approved' ? 'Genel Müdür onayladı.' : 'Genel Müdür reddetti. Yeni çıkış talebi gerekli.'),
  };
  return { releaseRequest, entry };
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
