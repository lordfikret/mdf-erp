import { MessageSquare, Paperclip } from 'lucide-react'
import type { Task } from '@/lib/data'
import { readTaskComments } from '@/lib/task-comments-data'
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar'
import { cn } from '@/lib/utils'

export function TaskPeopleMeta({ task, className }: { task: Task; className?: string }) {
  const names = task.assigneeNames || []
  const legacyComments = readTaskComments(task.comments)
  const comments = legacyComments.length + (Number(task.commentCount) || 0)
  const attachments = (task.attachments?.length || 0) + (Number(task.commentAttachmentCount) || 0) + legacyComments.reduce((sum, comment) => sum + (comment.attachments?.length || 0), 0)
  return <span className={cn('inline-flex min-w-0 items-center gap-3 align-middle', className)}>
    <span className="inline-flex shrink-0 items-center gap-1 text-[11px] tabular-nums text-muted-foreground" aria-label={`${comments} yorum`} title={`${comments} yorum`}><MessageSquare className="h-3.5 w-3.5" aria-hidden="true" /><span>{comments}</span></span>
    {!!attachments && <span className="inline-flex shrink-0 items-center gap-1 text-[11px] tabular-nums text-muted-foreground" aria-label={`${attachments} dosya`} title={`${attachments} dosya`}><Paperclip className="h-3.5 w-3.5" aria-hidden="true" /><span>{attachments}</span></span>}
    {!!names.length && <span className="ml-auto inline-flex shrink-0 items-center -space-x-1.5" role="group" aria-label={`Atananlar: ${names.join(', ')}`} title={names.join(', ')}>
      {names.slice(0, 3).map((name, index) => {
        const words = (name || '').trim().split(/\s+/).filter(Boolean)
        const initials = [words[0]?.[0], words.length > 1 ? words.at(-1)?.[0] : ''].filter(Boolean).join('').toLocaleUpperCase('tr-TR') || '?'
        return <Avatar key={task.assigneeIds?.[index] || index} className="h-6 w-6 border-2 border-background" title={name}><AvatarImage src={task.assigneeAvatars?.[index]} alt={name} /><AvatarFallback className="bg-sky-100 text-[9px] font-semibold text-sky-800 dark:bg-sky-950 dark:text-sky-200">{initials}</AvatarFallback></Avatar>
      })}
      {names.length > 3 && <span className="flex h-6 min-w-6 items-center justify-center rounded-full border-2 border-background bg-muted px-1 text-[9px] font-semibold" aria-label={`${names.length - 3} kişi daha`}>+{names.length - 3}</span>}
    </span>}
  </span>
}
