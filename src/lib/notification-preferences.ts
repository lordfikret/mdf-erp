export const notificationKinds = ['assignment', 'comment', 'task_cc', 'task_due_soon', 'task_overdue', 'cup_pending', 'cup_conditional', 'cup_result', 'gkk_created', 'gkk_result', 'quarantine_created', 'quarantine_request', 'quarantine_result', 'quarantine_released', 'overtime_result', 'overtime_pending', 'shipment_production', 'shipment_warehouse', 'issue_created', 'issue_updated'] as const;
export const isTaskReminder = (kind: string) => kind === 'task_due_soon' || kind === 'task_overdue';
export const notificationGroups = [
  { label: 'Görevlerim', rows: [{ kind: 'assignment', label: 'Görev atama / düzenleme' }, { kind: 'comment', label: 'Görevime yorum eklendi' }, { kind: 'task_cc', label: 'CC (Bilgi) olarak eklendiğim görev ve yorumlar' }, { kind: 'task_due_soon', label: 'Süresi yaklaşan görev' }, { kind: 'task_overdue', label: 'Süresi geçen görev' }] },
  { label: 'Cup Örs Sevkiyat', rows: [{ kind: 'cup_pending', label: 'Onay bekleyen sevkiyat' }, { kind: 'cup_conditional', label: 'Şartlı kabul talebi' }, { kind: 'cup_result', label: 'Kabul / red sonucu' }] },
  { label: 'Sevkiyatlar', rows: [{ kind: 'shipment_production', label: 'Palet üretimi tamamlandı' }, { kind: 'shipment_warehouse', label: 'Palet depoya sevk edildi' }] },
  { label: 'GKK Takip', rows: [{ kind: 'gkk_created', label: 'Yeni GKK kaydı' }, { kind: 'gkk_result', label: 'Kabul / red / şartlı kabul sonucu' }] },
  { label: 'Karantina', rows: [{ kind: 'quarantine_created', label: 'Yeni karantina kaydı' }, { kind: 'quarantine_request', label: 'Çıkış onayı bekleyen talep' }, { kind: 'quarantine_result', label: 'Çıkış talebinin onay / red sonucu' }, { kind: 'quarantine_released', label: 'Karantinadan çıkış tamamlandı' }] },
  { label: 'Mesailer', rows: [{ kind: 'overtime_pending', label: 'Onay bekleyen mesai' }, { kind: 'overtime_result', label: 'Mesai onay / red sonucu' }] },
  { label: 'Sorun Bildirimleri', rows: [{ kind: 'issue_created', label: 'Yeni sorun bildirimi açıldı' }, { kind: 'issue_updated', label: 'Sorun bildirimi durumu güncellendi' }] },
] as const;
export type NotificationKind = typeof notificationKinds[number];
export type NotificationChannel = 'site' | 'push' | 'email';
export type NotificationPreferences = Record<NotificationKind, Record<NotificationChannel, boolean>>;
export function normalizeNotificationPreferences(value: unknown): NotificationPreferences {
  const raw = value && typeof value === 'object' ? value as Record<string, unknown> : {};
  // New defaults apply only to people who have never saved notification choices.
  // Also preserve the old fallback behavior of legacy, partially saved settings.
  const hasSavedPreferences = notificationKinds.some(kind => {
    if (kind === 'overtime_pending' || kind === 'task_cc' || kind.startsWith('shipment_') || kind.startsWith('issue_')) return false;
    const row = raw[kind];
    return row && typeof row === 'object' && ['site', 'push', 'email'].some(channel => typeof (row as Record<string, unknown>)[channel] === 'boolean');
  });
  const output = {} as NotificationPreferences;
  for (const kind of notificationKinds) {
    const row = raw[kind] && typeof raw[kind] === 'object' ? raw[kind] as Record<string, unknown> : {};
    const defaultEnabled = kind === 'assignment' || kind === 'comment' || (hasSavedPreferences && !isTaskReminder(kind) && kind !== 'task_cc' && kind !== 'overtime_result' && kind !== 'overtime_pending' && !kind.startsWith('shipment_') && !kind.startsWith('issue_'));
    output[kind] = {
      site: typeof row.site === 'boolean' ? row.site : defaultEnabled,
      push: typeof row.push === 'boolean' ? row.push : defaultEnabled,
      email: typeof row.email === 'boolean' ? row.email : kind === 'assignment',
    };
  }
  return output;
}
export const notificationAllowed = (value: unknown, kind: NotificationKind, channel: NotificationChannel) => normalizeNotificationPreferences(value)[kind][channel];
export const notificationKind = (item: { id: string; kind?: string }): NotificationKind => notificationKinds.includes(item.kind as NotificationKind) ? item.kind as NotificationKind : !item.kind && item.id.includes('--') ? 'comment' : 'assignment';
export function notificationVisible(kind: NotificationKind, has: (permission: import('./permissions').Permission) => boolean) {
  if (kind.startsWith('issue_')) return has('view_issue_tickets') || has('manage_issue_tickets');
  if (kind.startsWith('shipment_')) return has('view_general_shipments') || has('manage_shipments');
  if (kind === 'overtime_result' || kind === 'overtime_pending') return has('view_overtime') || has('view_own_overtime');
  return has(kind.startsWith('cup_') ? 'view_shipments' : kind.startsWith('gkk_') ? 'view_gkk_tracking' : kind.startsWith('quarantine_') ? 'view_quarantine' : 'view_tasks');
}
export const canUseNotifications = (has: (permission: import('./permissions').Permission) => boolean) => notificationKinds.some(kind => notificationVisible(kind, has));
