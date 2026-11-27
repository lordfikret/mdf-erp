import type { Task } from './data';

export type TaskNotification = { id: string; taskId?: string; recipientId: string; title: string; body: string; url: string; createdAt: string; read: boolean; kind?: import('./notification-preferences').NotificationKind };
export const taskNotificationUrl = (taskId: string) => `/tasks?task=${encodeURIComponent(taskId)}`;
export function notificationDestination(item: TaskNotification) {
  if ((item.kind === 'shipment_production' || item.kind === 'shipment_warehouse') && item.url === '/shipments') return item.url;
  if ((item.kind === 'overtime_result' || item.kind === 'overtime_pending') && (item.url === '/mesailerim' || /^\/mesailer\?notificationRecord=[\w-]{1,128}$/.test(item.url))) return item.url;
  if (typeof item.url === 'string' && /^\/(tasks\?task=|cup-ors-sevkiyat\?notificationRecord=|kalite-kontrol\/gkk-takip\?notificationRecord=|karantina\?notificationRecord=)/.test(item.url)) return item.url;
  return item.taskId ? taskNotificationUrl(item.taskId) : '/notification-settings';
}
export function taskNotificationRecipients(task: Pick<Task, 'assigneeIds' | 'creatorId'>) {
  return [...new Set(task.assigneeIds)].filter(id => id && id !== task.creatorId);
}
export function taskNotification(task: Task, recipientId: string): TaskNotification {
  return { id: task.id, taskId: task.id, recipientId, title: 'Yeni görev', body: `${task.creatorName}: ${task.title}`.slice(0, 240), url: taskNotificationUrl(task.id), createdAt: task.createdAt, read: false };
}

/** Only known browser push services; never allow the server to fetch arbitrary subscription URLs. */
export function validPushEndpoint(endpoint: unknown): endpoint is string {
  if (typeof endpoint !== 'string' || endpoint.length > 4096) return false;
  try {
    const url = new URL(endpoint);
    return url.protocol === 'https:' && !url.username && !url.password && (!url.port || url.port === '443') && !url.hash &&
      (url.hostname === 'fcm.googleapis.com' || url.hostname === 'updates.push.services.mozilla.com' || url.hostname === 'web.push.apple.com' || url.hostname.endsWith('.push.apple.com'));
  } catch { return false; }
}

export function notificationDeviceSupport(userAgent: string, standalone: boolean, touchPoints: number, secure: boolean, supported: boolean) {
  const ios = /iPhone|iPad|iPod/.test(userAgent) || (/Macintosh/.test(userAgent) && touchPoints > 1);
  if (ios && !standalone) return 'install' as const;
  if (!secure) return 'https' as const;
  return supported ? 'supported' as const : 'unsupported' as const;
}
