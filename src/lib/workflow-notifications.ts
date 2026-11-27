import { normalizeIncomingQualityPermissions } from './incoming-quality-permissions';
import type { Permission } from './permissions';
import type { NotificationKind } from './notification-preferences';

export type WorkflowModule = 'cup' | 'gkk' | 'quarantine' | 'overtime';
export type WorkflowRecord = Record<string, any>;
export type WorkflowEvent = { module: WorkflowModule; sourceId: string; kind: NotificationKind; status: string; created: boolean; previousStatus: string; title: string; body: string; url: string; actorId: string; actorName: string; createdAt: string; pushDispatchHash: string; overtimeRevision?: number; overtimeRowIds?: string[]; auditId?: string };
export const workflowCollections = { cup: 'cupShipments', gkk: 'gkkItems', quarantine: 'quarantineItems', overtime: 'overtimeRequests' } as const;
export const workflowViews: Record<WorkflowModule, Permission> = { cup: 'view_shipments', gkk: 'view_gkk_tracking', quarantine: 'view_quarantine', overtime: 'view_overtime' };
export function workflowSignal(module: WorkflowModule, before: WorkflowRecord | null, after: WorkflowRecord): { kind: NotificationKind; status: string; label: string } | null {
  if (module === 'overtime') {
    if (!before && Array.isArray(after.rows) && after.rows.some((row: any) => row.decision === 'pending'))
      return { kind: 'overtime_pending', status: 'pending', label: 'Onay bekleyen mesai' };
    if (!before || !Array.isArray(before.rows) || !Array.isArray(after.rows)) return null;
    const changed = after.rows.filter((row: any) => before.rows.some((old: any) => old.id === row.id && old.decision === 'pending') && ['approved', 'rejected'].includes(row.decision));
    if (!changed.length) return null;
    const approved = changed.some((row: any) => row.decision === 'approved');
    return { kind: 'overtime_result', status: approved ? 'approved' : 'rejected', label: approved ? 'Mesai onayı verildi' : 'Mesai talebi reddedildi' };
  }
  if (module === 'cup') {
    if (before && before.status === after.status) return null;
    const status = String(after.status || '');
    if (!status) return null;
    return { kind: status.includes('Şartlı Kabul Bekliyor') ? 'cup_conditional' : ['Onaylandı', 'Reddedildi'].includes(status) ? 'cup_result' : 'cup_pending', status, label: `Cup Örs · ${status}` };
  }
  if (module === 'gkk') {
    if (before && before.status === after.status) return null;
    return { kind: before ? 'gkk_result' : 'gkk_created', status: String(after.status || ''), label: before ? `GKK · ${after.status}` : 'Yeni GKK kaydı' };
  }
  if (!before) return { kind: 'quarantine_created', status: 'active', label: 'Yeni karantina kaydı' };
  const previous = before.releaseRequest, next = after.releaseRequest;
  if ((!previous?.completedAt && next?.completedAt) || (before.status !== 'released' && after.status === 'released')) return { kind: 'quarantine_released', status: 'released', label: 'Karantina çıkışı tamamlandı' };
  if (next?.status === 'pending' && (previous?.status !== 'pending' || previous.requestedAt !== next.requestedAt)) return { kind: 'quarantine_request', status: 'pending', label: 'Karantina çıkış onayı bekliyor' };
  if (next && ['approved', 'rejected'].includes(next.status) && previous?.status !== next.status) return { kind: 'quarantine_result', status: next.status, label: next.status === 'approved' ? 'Karantina talebi Genel Müdür onayına sunuldu' : 'Karantina çıkışı reddedildi' };
  return null;
}
export function workflowEvent(module: WorkflowModule, sourceId: string, before: WorkflowRecord | null, after: WorkflowRecord, actor: { id: string; name: string }, hash: string): WorkflowEvent | null {
  const signal = workflowSignal(module, before, after); if (!signal) return null;
  if (module === 'overtime') {
    const rows = after.rows.filter((row: any) => before ? before.rows.some((old: any) => old.id === row.id && old.decision === 'pending') && ['approved', 'rejected'].includes(row.decision) : row.decision === 'pending');
    const actorName = String(after.notificationActorName || actor.name);
    return { module, sourceId, kind: signal.kind, status: signal.status, created: !before, previousStatus: '', title: signal.label, body: `${after.number || 'Mesai talebi'} · ${rows.length} satır · ${actorName}`.slice(0, 240), url: '/mesailerim', actorId: actor.id, actorName, createdAt: new Date().toISOString(), pushDispatchHash: hash, overtimeRevision: after.revision, overtimeRowIds: rows.map((row: any) => row.id), auditId: after.notificationAuditId };
  }
  const text = module === 'cup' ? `${after.productName || 'Ürün'} · Lot ${after.lotNumber || '—'}` : module === 'gkk' ? `${after.product || 'Ürün'} · Lot ${after.rawMaterialLot || '—'}` : `${after.quarantineCode || 'Karantina'} · Lot ${after.lotNumber || '—'}`;
  const path = module === 'cup' ? '/cup-ors-sevkiyat' : module === 'gkk' ? '/kalite-kontrol/gkk-takip' : '/karantina';
  return { module, sourceId, kind: signal.kind, status: signal.status, created: before === null, previousStatus: String(before?.status || ''), title: signal.label, body: `${actor.name}: ${text}`.slice(0, 240), url: `${path}?notificationRecord=${encodeURIComponent(sourceId)}`, actorId: actor.id, actorName: actor.name, createdAt: new Date().toISOString(), pushDispatchHash: hash };
}
export function workflowPermissions(role: string, permissions: Partial<Record<Permission, boolean>>) {
  const normalized = normalizeIncomingQualityPermissions(permissions);
  return (permission: Permission) => role === 'Admin' || normalized[permission] === true;
}
export function workflowRecipient(event: Pick<WorkflowEvent, 'module' | 'kind' | 'status'>, role: string, permissions: Partial<Record<Permission, boolean>>) {
  const has = workflowPermissions(role, permissions);
  if (event.module === 'overtime') return has('view_overtime') || has('view_own_overtime');
  if (!has(workflowViews[event.module])) return false;
  if (event.module === 'cup') {
    if (event.kind === 'cup_conditional') return has('review_cup_shipment_conditional');
    if (event.kind === 'cup_pending') return has(event.status === 'Kapsül Fabrikası Onayı Bekliyor' ? 'review_cup_shipment_kf' : 'review_cup_shipment_qc');
    return ['create_cup_shipment', 'review_cup_shipment_qc', 'review_cup_shipment_kf', 'review_cup_shipment_conditional'].some(key => has(key as Permission));
  }
  if (event.module === 'gkk') return has('edit_gkk_reports') || has('edit_gkk_item') || (event.kind === 'gkk_result' && has('create_gkk_item'));
  const director = role.toLocaleLowerCase('tr-TR').includes('üretim direktör');
  if (event.kind === 'quarantine_request') return has('approve_quarantine_release') || director;
  return has('manage_quarantine') || has('approve_quarantine_release') || director;
}
export function workflowPublisher(event: WorkflowEvent, role: string, permissions: Partial<Record<Permission, boolean>>) {
  const has = workflowPermissions(role, permissions);
  if (event.module === 'overtime') return has('view_overtime') && has(event.kind === 'overtime_pending' ? 'create_overtime' : 'approve_overtime');
  if (event.module === 'cup') {
    if (event.created) return has('create_cup_shipment');
    if (has('edit_cup_shipment') || has('revert_cup_shipment_status') || has('override_cup_shipment_status')) return true;
    return has(event.previousStatus.includes('Şartlı Kabul') ? 'review_cup_shipment_conditional' : event.previousStatus === 'Kapsül Fabrikası Onayı Bekliyor' ? 'review_cup_shipment_kf' : 'review_cup_shipment_qc');
  }
  if (event.module === 'gkk') return has(event.kind === 'gkk_created' ? 'create_gkk_item' : 'edit_gkk_item');
  return event.kind === 'quarantine_result' ? has('approve_quarantine_release') || role.toLocaleLowerCase('tr-TR').includes('üretim direktör') : has('manage_quarantine');
}
export function workflowCandidatePermissions(module: WorkflowModule): Permission[] {
  if (module === 'overtime') return ['view_overtime', 'view_own_overtime'];
  return module === 'cup' ? ['view_shipments', 'create_cup_shipment', 'review_cup_shipment_qc', 'review_cup_shipment_kf', 'review_cup_shipment_conditional'] : module === 'gkk' ? ['view_gkk_tracking', 'view_quality_control', 'create_gkk_item', 'edit_gkk_item', 'edit_gkk_reports', 'manage_gkk_definitions'] : ['view_quarantine', 'manage_quarantine', 'approve_quarantine_release'];
}
export function hasNotificationAccess(role: string, permissions: Partial<Record<Permission, boolean>>) {
  const has = workflowPermissions(role, permissions);
  return ['view_tasks', 'view_shipments', 'view_gkk_tracking', 'view_quarantine', 'view_overtime', 'view_own_overtime'].some(key => has(key as Permission));
}
