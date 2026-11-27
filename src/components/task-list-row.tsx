"use client"

import { ChevronRight } from 'lucide-react'
import type { Task } from '@/lib/data'
import { useStore } from '@/lib/store'
import { taskChecklistProgress } from '@/lib/task-checklist'
import { canParticipateInTask, isTaskCcOnly } from '@/lib/task-access'
import { taskDayKey, taskIsOverdue, taskRowTone, TASK_STATUS_LABELS } from '@/lib/task-presentation'
import { TaskStatusSelect } from '@/components/task-status-select'
import { TaskPeopleMeta } from '@/components/task-people-meta'
import { cn } from '@/lib/utils'

export function TaskListRow({ task, onOpenDetails, completedDate = false }: { task: Task; onOpenDetails: () => void; completedDate?: boolean }) {
  const { hasPermission, currentUser } = useStore()
  const canManage = hasPermission('update_task_status') && canParticipateInTask(task, currentUser?.id)
  const ccOnly = isTaskCcOnly(task, currentUser?.id)
  const progress = taskChecklistProgress(task)
  const sourceDate = completedDate ? task.completedAt : task.dueDate
  const day = sourceDate ? taskDayKey(sourceDate) : ''
  const date = day ? `${completedDate ? 'Tamamlanma: ' : ''}${day.split('-').reverse().join('.')}` : completedDate ? 'Tamamlanma tarihi yok' : 'Tarihsiz'
  return <article onClick={event => { if (event.currentTarget.contains(event.target as Node) && !(event.target as Element).closest('button,a,input,[role="combobox"]')) onOpenDetails(); }} className={cn('cursor-pointer overflow-hidden rounded-lg border border-l-4 transition-colors', ccOnly ? 'border-sky-200 border-l-sky-500 bg-sky-50 dark:border-sky-900 dark:bg-sky-950/40' : taskRowTone(task))}>
    <div className="flex items-center gap-2 px-2 py-0.5 sm:px-3">
      <button type="button" aria-label={`${task.title} görev bilgilerini aç`} onClick={onOpenDetails} className="flex min-w-0 flex-1 items-center gap-2 rounded py-1 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary">
        <ChevronRight className="h-4 w-4 shrink-0 text-muted-foreground" />
        {ccOnly && <span className="shrink-0 rounded bg-sky-100 px-1.5 py-0.5 text-[11px] font-semibold text-sky-900">Bilgi</span>}
        <span className="min-w-0 flex-1"><span className={cn('block truncate text-sm font-semibold', task.status === 'Done' && 'text-emerald-800 dark:text-emerald-300')}>{task.title}</span><span className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-muted-foreground"><TaskPeopleMeta task={task} />{progress.total > 0 && <span>{progress.completed}/{progress.total} madde</span>}<span className="sm:hidden">{date}</span></span></span>
        <span className="hidden shrink-0 text-right sm:block"><span className={cn('block text-xs', taskIsOverdue(task) ? 'font-semibold text-red-700 dark:text-red-300' : 'text-muted-foreground')}>{date}{taskIsOverdue(task) && ' · Gecikti'}</span><span className="text-[10px] text-muted-foreground">{task.priority} öncelik</span></span>
        <span className="hidden w-28 shrink-0 text-right text-[11px] font-medium lg:block">{TASK_STATUS_LABELS[task.status]}</span>
      </button>
      {canManage ? <div className="w-28 shrink-0 sm:w-36"><TaskStatusSelect task={task} /></div> : <span className="shrink-0 text-[11px] lg:hidden">{TASK_STATUS_LABELS[task.status]}</span>}
    </div>
  </article>
}
