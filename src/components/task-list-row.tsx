"use client"

import * as React from 'react'
import { ChevronRight, ExternalLink } from 'lucide-react'
import type { Task } from '@/lib/data'
import { useStore } from '@/lib/store'
import { taskChecklistProgress } from '@/lib/task-checklist'
import { taskDayKey, taskIsOverdue, taskRowTone, TASK_STATUS_LABELS } from '@/lib/task-presentation'
import { TaskChecklist } from '@/components/task-checklist'
import { TaskStatusSelect } from '@/components/task-status-select'
import { TaskPeopleMeta } from '@/components/task-people-meta'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'

export function TaskListRow({ task, onOpenDetails, completedDate = false }: { task: Task; onOpenDetails: () => void; completedDate?: boolean }) {
  const [expanded, setExpanded] = React.useState(false)
  const { hasPermission } = useStore()
  const canManage = hasPermission('update_task_status')
  const progress = taskChecklistProgress(task)
  const panelId = React.useId()
  const sourceDate = completedDate ? task.completedAt : task.dueDate
  const day = sourceDate ? taskDayKey(sourceDate) : ''
  const date = day ? `${completedDate ? 'Tamamlanma: ' : ''}${day.split('-').reverse().join('.')}` : completedDate ? 'Tamamlanma tarihi yok' : 'Tarihsiz'
  return <article className={cn('overflow-hidden rounded-lg border border-l-4 transition-colors', taskRowTone(task))}>
    <div className="flex items-center gap-2 px-2 py-1.5 sm:px-3">
      <button type="button" aria-expanded={expanded} aria-controls={panelId} onClick={() => setExpanded(value => !value)} className="flex min-w-0 flex-1 items-center gap-2 rounded py-1 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary">
        <ChevronRight className={cn('h-4 w-4 shrink-0 text-muted-foreground transition-transform', expanded && 'rotate-90')} />
        <span className="min-w-0 flex-1"><span className={cn('block truncate text-sm font-semibold', task.status === 'Done' && 'text-emerald-800 dark:text-emerald-300')}>{task.title}</span><span className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-muted-foreground"><TaskPeopleMeta task={task} />{progress.total > 0 && <span>{progress.completed}/{progress.total} madde</span>}<span className="sm:hidden">{date}</span></span></span>
        <span className="hidden shrink-0 text-right sm:block"><span className={cn('block text-xs', taskIsOverdue(task) ? 'font-semibold text-red-700 dark:text-red-300' : 'text-muted-foreground')}>{date}{taskIsOverdue(task) && ' · Gecikti'}</span><span className="text-[10px] text-muted-foreground">{task.priority} öncelik</span></span>
        <span className="hidden w-28 shrink-0 text-right text-[11px] font-medium lg:block">{TASK_STATUS_LABELS[task.status]}</span>
      </button>
      {canManage ? <div className="w-28 shrink-0 sm:w-36"><TaskStatusSelect task={task} /></div> : <span className="shrink-0 text-[11px] lg:hidden">{TASK_STATUS_LABELS[task.status]}</span>}
    </div>
    {expanded && <div id={panelId} className="space-y-3 border-t border-black/5 px-3 pb-3 pt-3 sm:px-5 dark:border-white/10">
      <h3 className="whitespace-pre-wrap break-words text-sm font-semibold">{task.title}</h3>
      {task.description && <p className="whitespace-pre-wrap break-words text-sm text-muted-foreground">{task.description}</p>}
      <TaskChecklist key={task.id} task={task} />
      <Button variant="outline" size="sm" onClick={onOpenDetails}><ExternalLink className="mr-2 h-3.5 w-3.5" />Görev Detayını Aç</Button>
    </div>}
  </article>
}
