import type { Task } from './data'

export const TASK_STATUS_LABELS: Record<Task['status'], string> = { 'To-do': 'Yapılacak', 'In Progress': 'Devam Ediyor', 'In Review': 'İncelemede', 'Done': 'Tamamlandı' }
export const TASK_STATUSES = Object.keys(TASK_STATUS_LABELS) as Task['status'][]
export function compareTaskStage(a: Pick<Task, 'status'>, b: Pick<Task, 'status'>) {
  const order: Record<Task['status'], number> = { 'To-do': 0, 'In Progress': 1, 'In Review': 2, Done: 3 };
  return (order[a.status] ?? 2) - (order[b.status] ?? 2);
}
export function taskDayKey(value: Date | string = new Date()) {
  if (typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value)) return value
  const date = new Date(value)
  if (!Number.isFinite(date.getTime())) return ''
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Famagusta', year: 'numeric', month: '2-digit', day: '2-digit' }).format(date)
}
export const taskIsOverdue = (task: Task, today = taskDayKey()) => task.status !== 'Done' && !!task.dueDate && !!taskDayKey(task.dueDate) && taskDayKey(task.dueDate) < today
export type TaskFocus = 'all' | 'today' | 'overdue' | 'completed';
export function taskMatchesFocus(task: Task, focus: TaskFocus, today = taskDayKey()) {
  if (focus === 'completed') return task.status === 'Done';
  if (focus === 'today') return !!task.dueDate && taskDayKey(task.dueDate) === today;
  if (focus === 'overdue') return taskIsOverdue(task, today);
  return true;
}
export function taskCompletionVisible(task: Task, archived: boolean, today = taskDayKey()) {
  if (task.status !== 'Done' || archived) return true;
  if (!task.completedAt || !taskDayKey(task.completedAt)) return false;
  const first = new Date(today + 'T12:00:00Z'); first.setUTCDate(first.getUTCDate() - 6);
  const completed = taskDayKey(task.completedAt);
  return completed >= first.toISOString().slice(0, 10) && completed <= today;
}
export function taskRowTone(task: Task) {
  if (task.status === 'Done') return 'border-l-emerald-500 bg-emerald-50/80 dark:bg-emerald-950/30'
  if (taskIsOverdue(task)) return 'border-l-red-500 bg-red-50/80 dark:bg-red-950/30'
  if (task.status === 'In Review') return 'border-l-amber-500 bg-amber-50/80 dark:bg-amber-950/30'
  if (task.status === 'In Progress') return 'border-l-blue-500 bg-blue-50/80 dark:bg-blue-950/30'
  return 'border-l-slate-400 bg-slate-50/80 dark:bg-slate-900/40'
}
export const taskMatchesSearch = (task: Task, query: string, extraFileNames: string[] = [], includeFiles = true) => `${task.title} ${task.description || ''} ${(task.assigneeNames || []).join(' ')} ${(task.checklist || []).map(item => item.text).join(' ')} ${includeFiles ? (Array.isArray(task.attachments) ? task.attachments : []).map(file => file.name).join(' ') + ' ' + extraFileNames.join(' ') : ''}`.toLocaleLowerCase('tr-TR').includes(query.trim().toLocaleLowerCase('tr-TR'))
