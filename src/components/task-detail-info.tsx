import type { Task } from '@/lib/data';
import { taskDayKey } from '@/lib/task-presentation';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';

export function TaskDetailInfo({ task }: { task: Task }) {
  const date = task.dueDate ? taskDayKey(task.dueDate) : '';
  return <div className="rounded-xl border bg-card p-3 sm:p-4">
    <section className="space-y-3" aria-label="Görev bilgileri">
      <h3 className="text-sm font-semibold">Görev Bilgileri</h3>
      <div className="flex flex-wrap items-center gap-1.5"><span className="mr-1 text-xs text-muted-foreground">Atananlar</span>{task.assigneeNames.map((name, index) => <span key={index} className="inline-flex items-center gap-1 rounded-full bg-muted px-1 py-0.5"><Avatar className="h-5 w-5"><AvatarImage src={task.assigneeAvatars[index]} /><AvatarFallback>{name.charAt(0)}</AvatarFallback></Avatar><span className="pr-1 text-xs">{name}</span></span>)}{!task.assigneeNames.length && <span className="text-xs">Atanmamış</span>}</div>
      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs"><span><span className="text-muted-foreground">Son teslim tarihi: </span><strong className="font-semibold">{date ? date.split('-').reverse().join('.') : 'Belirtilmemiş'}</strong></span><span><span className="text-muted-foreground">Öncelik: </span><strong className={task.priority === 'Yüksek' ? 'text-red-600' : task.priority === 'Orta' ? 'text-orange-600' : 'text-blue-600'}>{task.priority}</strong></span></div>
    </section>
    <section className="mt-3 space-y-1.5 border-t pt-3"><h3 className="text-xs font-semibold text-muted-foreground">Açıklama</h3><p className="whitespace-pre-wrap break-words text-sm leading-relaxed">{task.description || 'Açıklama girilmemiş.'}</p></section>
  </div>;
}
