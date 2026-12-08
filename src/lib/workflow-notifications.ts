import { normalizeIncomingQualityPermissions } from './incoming-quality-permissions';
import type { Permission } from './permissions';
import type { NotificationKind } from './notification-preferences';
import { isQuarantineGeneralManager } from './quarantine-history';

export type WorkflowModule = 'cup' | 'gkk' | 'quarantine' | 'overtime' | 'shipment' | 'issue';
export type WorkflowRecord = Record<string, any>;
export type WorkflowEvent = { module: WorkflowModule; sourceId: string; kind: NotificationKind; status: string; created: boolean; previousStatus: string; title: string; body: string; url: string; actorId: string; actorName: string; createdAt: string; pushDispatchHash: string; overtimeRevision?: number; overtimeRowIds?: string[]; auditId?: string; palletId?: string; palletTransitionAt?: string };
export const workflowCollections = { cup: 'cupShipments', gkk: 'gkkItems', quarantine: 'quarantineItems', overtime: 'overtimeRequests', shipment: 'shipments', issue: 'issueTickets' } as const;
export const workflowViews: Record<WorkflowModule, Permission> = { cup: 'view_shipments', gkk: 'view_gkk_tracking', quarantine: 'view_quarantine', overtime: 'view_overtime', shipment: 'view_general_shipments', issue: 'view_issue_tickets' };
const shipmentTransitions = [
  { kind: 'shipment_production', status: 'Üretim Tamamlandı', label: 'Palet üretimi tamamlandı', previous: ['Hazırlanıyor', 'Kalite Reddedildi'], date: 'productionCompletedAt', actor: 'productionCompletedBy', permission: 'complete_shipment_production' },
  { kind: 'shipment_warehouse', status: 'Depoya Sevk Edildi', label: 'Palet depoya sevk edildi', previous: ['Kalite Onaylandı'], date: 'warehouseDispatchedAt', actor: 'warehouseDispatchedBy', permission: 'dispatch_shipments_to_warehouse' },
] as const;
function shipmentSignal(before: WorkflowRecord | null, after: WorkflowRecord) {
  if (!Array.isArray(before?.pallets) || !Array.isArray(after.pallets)) return null;
  const previous = new Map(before.pallets.map(pallet => [pallet.id, pallet]));
  for (const pallet of after.pallets) {
    const old = previous.get(pallet.id);
    if (!old) continue;
    const previousStatus = String(old.workflowStatus || 'Hazırlanıyor');
    const rule = shipmentTransitions.find(rule => rule.status === pallet.workflowStatus && rule.previous.some(status => status === previousStatus));
    if (rule && typeof pallet[rule.date] === 'string' && pallet[rule.date] !== old[rule.date]) return { ...rule, pallet, previousStatus };
  }
  return null;
}
export function shipmentNoticeMatches(event: WorkflowEvent, shipment: WorkflowRecord) {
  const rule = shipmentTransitions.find(item => item.kind === event.kind && item.status === event.status && item.previous.some(status => status === event.previousStatus));
  const pallet = Array.isArray(shipment.pallets) ? shipment.pallets.find(item => item.id === event.palletId) : null;
  return Boolean(rule && pallet && event.palletTransitionAt && pallet[rule.date] === event.palletTransitionAt && pallet[rule.actor] === event.actorName);
}
export function workflowSignal(module: WorkflowModule, before: WorkflowRecord | null, after: WorkflowRecord): { kind: NotificationKind; status: string; label: string } | null {
  if (module === 'issue') {
    const status = String(after.status || 'Açık');
    if (!before) return { kind: 'issue_created', status, label: 'Yeni sorun bildirimi' };
    if (before.status === after.status) return null;
    return { kind: 'issue_updated', status, label: `Sorun bildirimi · ${status}` };
  }
  if (module === 'shipment') return shipmentSignal(before, after);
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
  if (module === 'shipment') {
    const signal = shipmentSignal(before, after);
    if (!signal) return null;
    return { module, sourceId, kind: signal.kind, status: signal.status, created: false, previousStatus: signal.previousStatus, title: signal.label, body: [after.workOrderNumber, signal.pallet.name, actor.name].filter(Boolean).join(' · ').slice(0, 240), url: '/shipments', actorId: actor.id, actorName: actor.name, createdAt: new Date().toISOString(), pushDispatchHash: hash, palletId: signal.pallet.id, palletTransitionAt: signal.pallet[signal.date] };
  }
  const signal = workflowSignal(module, before, after); if (!signal) return null;
  if (module === 'overtime') {
    const rows = after.rows.filter((row: any) => before ? before.rows.some((old: any) => old.id === row.id && old.decision === 'pending') && ['approved', 'rejected'].includes(row.decision) : row.decision === 'pending');
    const actorName = String(after.notificationActorName || actor.name);
    return { module, sourceId, kind: signal.kind, status: signal.status, created: !before, previousStatus: '', title: signal.label, body: `${after.number || 'Mesai talebi'} · ${rows.length} satır · ${actorName}`.slice(0, 240), url: '/mesailerim', actorId: actor.id, actorName, createdAt: new Date().toISOString(), pushDispatchHash: hash, overtimeRevision: after.revision, overtimeRowIds: rows.map((row: any) => row.id), auditId: after.notificationAuditId };
  }
  const text = module === 'issue' ? `${after.ticketNo || 'Talep'} · ${after.title || 'Sorun bildirimi'}` : module === 'cup' ? `${after.productName || 'Ürün'} · Lot ${after.lotNumber || '—'}` : module === 'gkk' ? `${after.product || 'Ürün'} · Lot ${after.rawMaterialLot || '—'}` : `${after.quarantineCode || 'Karantina'} · Lot ${after.lotNumber || '—'}`;
  const path = module === 'issue' ? '/issue-tickets' : module === 'cup' ? '/cup-ors-sevkiyat' : module === 'gkk' ? '/kalite-kontrol/gkk-takip' : '/karantina';
  return { module, sourceId, kind: signal.kind, status: signal.status, created: before === null, previousStatus: String(before?.status || ''), title: signal.label, body: `${actor.name}: ${text}`.slice(0, 240), url: `${path}?notificationRecord=${encodeURIComponent(sourceId)}`, actorId: actor.id, actorName: actor.name, createdAt: new Date().toISOString(), pushDispatchHash: hash };
}
export function workflowPermissions(role: string, permissions: Partial<Record<Permission, boolean>>) {
  const normalized = normalizeIncomingQualityPermissions(permissions);
  return (permission: Permission) => role === 'Admin' || normalized[permission] === true;
}
export function workflowRecipient(event: Pick<WorkflowEvent, 'module' | 'kind' | 'status'>, role: string, permissions: Partial<Record<Permission, boolean>>) {
  const has = workflowPermissions(role, permissions);
  if (event.module === 'issue') {
    if (event.kind === 'issue_created') return has('manage_issue_tickets');
    return has('view_issue_tickets') || has('manage_issue_tickets');
  }
  if (event.module === 'shipment') return has('view_general_shipments') || has('manage_shipments');
  if (event.module === 'overtime') return has('view_overtime') || has('view_own_overtime');
  if (!has(workflowViews[event.module])) return false;
  if (event.module === 'cup') {
    if (event.kind === 'cup_conditional') return has('review_cup_shipment_conditional');
    if (event.kind === 'cup_pending') return has(event.status === 'Kapsül Fabrikası Onayı Bekliyor' ? 'review_cup_shipment_kf' : 'review_cup_shipment_qc');
    return ['create_cup_shipment', 'review_cup_shipment_qc', 'review_cup_shipment_kf', 'review_cup_shipment_conditional'].some(key => has(key as Permission));
  }
  if (event.module === 'gkk') return has('edit_gkk_reports') || has('edit_gkk_item') || (event.kind === 'gkk_result' && has('create_gkk_item'));
  const director = role.toLocaleLowerCase('tr-TR').includes('üretim direktör');
  const gm = has('approve_quarantine_gm') || isQuarantineGeneralManager(role);
  if (event.kind === 'quarantine_request') return has('approve_quarantine_release') || director;
  return has('manage_quarantine') || has('approve_quarantine_release') || director || gm;
}
export function workflowPublisher(event: WorkflowEvent, role: string, permissions: Partial<Record<Permission, boolean>>) {
  const has = workflowPermissions(role, permissions);
  if (event.module === 'issue') return has(event.kind === 'issue_created' ? 'create_issue_ticket' : 'manage_issue_tickets') || has('view_issue_tickets');
  if (event.module === 'shipment') {
    const rule = shipmentTransitions.find(item => item.kind === event.kind);
    return !!rule && (has(rule.permission) || (permissions[rule.permission] === undefined && has('manage_shipments')));
  }
  if (event.module === 'overtime') return has('view_overtime') && has(event.kind === 'overtime_pending' ? 'create_overtime' : 'approve_overtime');
  if (event.module === 'cup') {
    if (event.created) return has('create_cup_shipment');
    if (has('edit_cup_shipment') || has('revert_cup_shipment_status') || has('override_cup_shipment_status')) return true;
    return has(event.previousStatus.includes('Şartlı Kabul') ? 'review_cup_shipment_conditional' : event.previousStatus === 'Kapsül Fabrikası Onayı Bekliyor' ? 'review_cup_shipment_kf' : 'review_cup_shipment_qc');
  }
  if (event.module === 'gkk') return has(event.kind === 'gkk_created' ? 'create_gkk_item' : 'edit_gkk_item');
  const director = has('approve_quarantine_release') || role.toLocaleLowerCase('tr-TR').includes('üretim direktör');
  const gm = has('approve_quarantine_gm') || isQuarantineGeneralManager(role);
  if (event.kind === 'quarantine_result') return director || gm;
  if (event.kind === 'quarantine_released') return has('manage_quarantine') || gm;
  return has('manage_quarantine');
}
export function workflowCandidatePermissions(module: WorkflowModule): Permission[] {
  if (module === 'issue') return ['view_issue_tickets', 'manage_issue_tickets'];
  if (module === 'shipment') return ['view_general_shipments', 'manage_shipments'];
  if (module === 'overtime') return ['view_overtime', 'view_own_overtime'];
  return module === 'cup' ? ['view_shipments', 'create_cup_shipment', 'review_cup_shipment_qc', 'review_cup_shipment_kf', 'review_cup_shipment_conditional'] : module === 'gkk' ? ['view_gkk_tracking', 'view_quality_control', 'create_gkk_item', 'edit_gkk_item', 'edit_gkk_reports', 'manage_gkk_definitions'] : ['view_quarantine', 'manage_quarantine', 'approve_quarantine_release', 'approve_quarantine_gm'];
}
export function hasNotificationAccess(role: string, permissions: Partial<Record<Permission, boolean>>) {
  const has = workflowPermissions(role, permissions);
  return ['view_tasks', 'view_shipments', 'view_general_shipments', 'manage_shipments', 'view_gkk_tracking', 'view_quarantine', 'view_overtime', 'view_own_overtime', 'view_issue_tickets', 'manage_issue_tickets'].some(key => has(key as Permission));
}
