import type { Task } from './data'

export const TASK_STATUS_LABELS: Record<Task['status'], string> = { 'To-do': 'Yapılacak', 'In Progress': 'Devam Ediyor', 'In Review': 'İncelemede', 'Done': 'Tamamlandı' }
export const TASK_STATUSES = Object.keys(TASK_STATUS_LABELS) as Task['status'][]
export function taskDayKey(value: Date | string = new Date()) {
  if (typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value)) return value
  const date = new Date(value)
  if (!Number.isFinite(date.getTime())) return ''
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Famagusta', year: 'numeric', month: '2-digit', day: '2-digit' }).format(date)
}
export const taskIsOverdue = (task: Task, today = taskDayKey()) => task.status !== 'Done' && !!task.dueDate && !!taskDayKey(task.dueDate) && taskDayKey(task.dueDate) < today
export const taskMatchesSearch = (task: Task, query: string) => `${task.title} ${task.description || ''} ${(task.assigneeNames || []).join(' ')} ${(task.checklist || []).map(item => item.text).join(' ')}`.toLocaleLowerCase('tr-TR').includes(query.trim().toLocaleLowerCase('tr-TR'))
