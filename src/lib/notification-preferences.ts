export const notificationKinds = ['assignment', 'comment'] as const;
export type NotificationKind = typeof notificationKinds[number];
export type NotificationChannel = 'site' | 'push' | 'email';
export type NotificationPreferences = Record<NotificationKind, Record<NotificationChannel, boolean>>;
export function normalizeNotificationPreferences(value: unknown): NotificationPreferences {
  const raw = value && typeof value === 'object' ? value as Record<string, unknown> : {};
  const output = {} as NotificationPreferences;
  for (const kind of notificationKinds) {
    const row = raw[kind] && typeof raw[kind] === 'object' ? raw[kind] as Record<string, unknown> : {};
    output[kind] = {
      site: typeof row.site === 'boolean' ? row.site : true,
      push: typeof row.push === 'boolean' ? row.push : true,
      email: typeof row.email === 'boolean' ? row.email : kind === 'assignment',
    };
  }
  return output;
}
export const notificationAllowed = (value: unknown, kind: NotificationKind, channel: NotificationChannel) => normalizeNotificationPreferences(value)[kind][channel];
export const notificationKind = (item: { id: string; kind?: string }): NotificationKind => item.kind === 'comment' || (!item.kind && item.id.includes('--')) ? 'comment' : 'assignment';
