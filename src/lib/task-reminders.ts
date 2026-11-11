export const TASK_REMINDER_ACCOUNT = 'medef-drive@retim-takip.iam.gserviceaccount.com';
export const TASK_REMINDER_URL = 'https://studio--retim-takip.us-central1.hosted.app/api/notifications/task-reminders';
export const TASK_REMINDER_JOB = 'projects/retim-takip/locations/us-central1/jobs/task-deadline-reminders';
export const TASK_REMINDER_STATUSES = ['To-do', 'In Progress', 'In Review'];
export type TaskReminderKind = 'task_due_soon' | 'task_overdue';
export type ReminderTask = { title?: string; status?: string; dueDate?: unknown; creatorId?: string; assigneeIds?: unknown };
const formatter = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Famagusta', year: 'numeric', month: '2-digit', day: '2-digit' });
export function reminderDay(value: unknown): string | null {
  if (typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value)) {
    const date = new Date(value + 'T12:00:00Z');
    return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value ? value : null;
  }
  const candidate = value && typeof (value as any).toDate === 'function' ? (value as any).toDate() : value;
  const date = candidate instanceof Date ? candidate : typeof candidate === 'string' ? new Date(candidate) : null;
  if (!date || !Number.isFinite(date.getTime())) return null;
  const parts = formatter.formatToParts(date), get = (type: string) => parts.find(part => part.type === type)?.value;
  return `${get('year')}-${get('month')}-${get('day')}`;
}
export function taskReminder(task: ReminderTask, now: Date): { kind: TaskReminderKind; dueDay: string; day: string } | null {
  const dueDay = reminderDay(task.dueDate), day = reminderDay(now);
  if (!dueDay || !day || !TASK_REMINDER_STATUSES.includes(task.status || '')) return null;
  const tomorrow = new Date(day + 'T12:00:00Z'); tomorrow.setUTCDate(tomorrow.getUTCDate() + 1);
  if (dueDay < day) return { kind: 'task_overdue', dueDay, day };
  if (dueDay === day || dueDay === tomorrow.toISOString().slice(0, 10)) return { kind: 'task_due_soon', dueDay, day };
  return null;
}
export function reminderRecipients(task: ReminderTask): string[] {
  return [...new Set([task.creatorId, ...(Array.isArray(task.assigneeIds) ? task.assigneeIds : [])])].filter((id): id is string => typeof id === 'string' && /^[\w-]{1,128}$/.test(id));
}
export const reminderIdentity = (taskId: string, signal: NonNullable<ReturnType<typeof taskReminder>>) => `${taskId}|${signal.kind}|${signal.dueDay}|${signal.kind === 'task_overdue' ? signal.day : ''}`;
