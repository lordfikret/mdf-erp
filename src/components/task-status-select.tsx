"use client"
import * as React from 'react'
import { useStore, type Task } from '@/lib/store'
import { TASK_STATUSES, TASK_STATUS_LABELS } from '@/lib/task-presentation'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { useToast } from '@/hooks/use-toast'

export function TaskStatusSelect({ task, labelled = false }: { task: Task; labelled?: boolean }) {
  const { currentUser, updateTaskStatus, hasPermission } = useStore()
  const { toast } = useToast()
  const [busy, setBusy] = React.useState(false)
  const lock = React.useRef(false)
  if (!hasPermission('update_task_status') || !currentUser || (task.creatorId !== currentUser.id && !task.assigneeIds.includes(currentUser.id))) return null
  return <div className={labelled ? 'flex items-center gap-2' : undefined} onClick={event => event.stopPropagation()}>{labelled && <span className="text-xs font-medium text-muted-foreground">Durumu değiştir</span>}<Select value={task.status} disabled={busy} onValueChange={async value => {
    if (lock.current) return
    lock.current = true; setBusy(true)
    try { await updateTaskStatus(task.id, value as Task['status']) }
    catch (error) { toast({ title: 'Görev güncellenemedi', description: error instanceof Error ? error.message : 'Tekrar deneyin.', variant: 'destructive' }) }
    finally { lock.current = false; setBusy(false) }
  }}><SelectTrigger className={labelled ? 'h-9 w-auto min-w-28 text-xs' : 'h-8 text-xs'} aria-label={`${task.title} görev durumunu değiştir`}><SelectValue /></SelectTrigger><SelectContent>{TASK_STATUSES.map(status => <SelectItem key={status} value={status}>{TASK_STATUS_LABELS[status]}</SelectItem>)}</SelectContent></Select></div>
}
