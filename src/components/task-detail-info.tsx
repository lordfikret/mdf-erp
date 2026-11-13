import type { Task } from '@/lib/data';
import { taskDayKey } from '@/lib/task-presentation';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';

export function TaskDetailInfo({ task }: { task: Task }) {
  const date = task.dueDate ? taskDayKey(task.dueDate) : '';
  return <div className="space-y-3">
    <section className="space-y-2 rounded-xl border bg-muted/20 p-3">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b pb-2 text-xs"><span className="rounded-full border bg-background px-2 py-1 font-semibold">{{ 'To-do': 'Yapılacak', 'In Progress': 'Devam Ediyor', 'In Review': 'İncelemede', 'Done': 'Tamamlandı' }[task.status] || task.status}</span><span className="text-muted-foreground">Oluşturan: <strong className="font-medium text-foreground">{task.creatorName || '—'}</strong></span></div>
      <div className="flex flex-wrap items-center gap-1.5"><span className="mr-1 text-xs text-muted-foreground">Atananlar</span>{task.assigneeNames.map((name, index) => <span key={index} className="inline-flex items-center gap-1 rounded-full bg-muted px-1 py-0.5"><Avatar className="h-5 w-5"><AvatarImage src={task.assigneeAvatars[index]} /><AvatarFallback>{name.charAt(0)}</AvatarFallback></Avatar><span className="pr-1 text-xs">{name}</span></span>)}{!task.assigneeNames.length && <span className="text-xs">Atanmamış</span>}</div>
      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 border-t pt-2 text-xs"><span><span className="text-muted-foreground">Son teslim tarihi: </span><strong className="font-semibold">{date ? date.split('-').reverse().join('.') : 'Belirtilmemiş'}</strong></span><span><span className="text-muted-foreground">Öncelik: </span><strong className={task.priority === 'Yüksek' ? 'text-red-600' : task.priority === 'Orta' ? 'text-orange-600' : 'text-blue-600'}>{task.priority}</strong></span></div>
    </section>
    <section className="space-y-1.5"><h3 className="text-xs font-semibold text-muted-foreground">Açıklama</h3><p className="whitespace-pre-wrap break-words rounded-xl border bg-muted/20 p-3 text-sm leading-6">{task.description || 'Açıklama girilmemiş.'}</p></section>
  </div>;
}
