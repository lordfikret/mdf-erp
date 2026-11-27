
"use client";

import * as React from "react";
import { useStore, type Task, type User } from "@/lib/store";
import { TaskChecklist } from "@/components/task-checklist";
import { TaskComments } from '@/components/task-comments';
import { TaskAttachments } from "@/components/task-attachments";
import { TaskFileLibrary } from '@/components/task-file-library';
import { TaskDetailInfo } from '@/components/task-detail-info';
import detailStyles from '@/components/task-detail.module.css';
import { TaskActivityLog } from '@/components/task-activity';
import { canEditTask, canParticipateInTask, taskCcNames } from '@/lib/task-access';
import { TaskStatusSelect } from "@/components/task-status-select";
import { taskChecklistProgress } from "@/lib/task-checklist";
import { taskDayKey, taskIsOverdue, taskMatchesSearch, TASK_STATUS_LABELS } from "@/lib/task-presentation";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogHeader, AlertDialogTitle, AlertDialogDescription, AlertDialogFooter } from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { 
  ChevronLeft, 
  ChevronRight, 
  Search, 
  Plus, 
  Kanban, 
  Calendar as CalendarIcon, 
  Clock,
  Send,
  Trash2
} from "lucide-react";
import { 
  format, 
  startOfMonth, 
  endOfMonth, 
  startOfWeek, 
  endOfWeek, 
  eachDayOfInterval, 
  isSameMonth, 
  addDays,
  addMonths
} from "date-fns";
import { tr } from 'date-fns/locale';
import { cn } from "@/lib/utils";
import { Input } from "@/components/ui/input";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import Link from "next/link";
import { Badge } from "@/components/ui/badge";
import { ScrollArea } from "@/components/ui/scroll-area";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { useToast } from "@/hooks/use-toast";
import { formatDistanceToNow } from "date-fns";

export default function CalendarTasksPage() {
  const { tasks, fetchTasks, fetchUsers, deleteTask, hasPermission, dataLoaded, currentUser } = useStore();
  const { toast } = useToast();
  const [currentDate, setCurrentDate] = React.useState(() => new Date(taskDayKey() + 'T12:00:00'));
  const [selectedDate, setSelectedDate] = React.useState(() => taskDayKey());
  const [calendarView, setCalendarView] = React.useState<'month' | 'week' | 'day'>('month');
  const [searchTerm, setSearchTerm] = React.useState('');
  const [showDone, setShowDone] = React.useState(true);
  const [showUndated, setShowUndated] = React.useState(false);
  const [selectedId, setSelectedId] = React.useState<string | null>(null);
  const [deleteTarget, setDeleteTarget] = React.useState<Task | null>(null);
  const [deleting, setDeleting] = React.useState(false);
  const canManage = hasPermission('delete_own_tasks');
  React.useEffect(() => { void fetchUsers(); void fetchTasks(); }, [fetchTasks, fetchUsers]);
  const filtered = React.useMemo(() => tasks.filter(task => taskMatchesSearch(task,searchTerm) && (showDone || task.status !== 'Done')), [tasks,searchTerm,showDone]);
  const byDate = React.useMemo(() => {
    const map = new Map<string,Task[]>();
    filtered.forEach(task => { const date = task.dueDate ? taskDayKey(task.dueDate) : ''; if (date) map.set(date,[...(map.get(date) || []),task]); });
    return map;
  },[filtered]);
  const undated = filtered.filter(task => !task.dueDate || !taskDayKey(task.dueDate));
  const first = calendarView === 'month' ? startOfWeek(startOfMonth(currentDate),{weekStartsOn:1}) : startOfWeek(currentDate,{weekStartsOn:1});
  const last = calendarView === 'month' ? endOfWeek(endOfMonth(currentDate),{weekStartsOn:1}) : addDays(first,6);
  const days = eachDayOfInterval({start:first,end:last});
  const selectedTask = tasks.find(task => task.id === selectedId) || null;
  const agenda = showUndated ? undated : byDate.get(selectedDate) || [];
  const today = taskDayKey();
  const chooseDate = (day: Date) => { setSelectedDate(format(day,'yyyy-MM-dd')); setCurrentDate(day); setShowUndated(false); };
  const move = (direction: number) => {
    const next = calendarView === 'month' ? addMonths(currentDate,direction) : addDays(currentDate,direction * (calendarView === 'week' ? 7 : 1));
    setCurrentDate(next); setSelectedDate(format(next,'yyyy-MM-dd')); setShowUndated(false);
  };
  const goToday = () => { setCurrentDate(new Date(today + 'T12:00:00')); setSelectedDate(today); setShowUndated(false); };
  const deleteConfirmed = async () => {
    if (!deleteTarget || deleting || !canManage) return;
    setDeleting(true);
    try { await deleteTask(deleteTarget.id); setDeleteTarget(null); setSelectedId(null); toast({title:'Görev silindi'}); }
    catch (error) { toast({title:'Görev silinemedi',description:error instanceof Error ? error.message : 'Tekrar deneyin.',variant:'destructive'}); }
    finally { setDeleting(false); }
  };
  if (!dataLoaded.tasks || !dataLoaded.users) return <div className="flex min-h-[50vh] items-center justify-center"><span className="h-7 w-7 animate-spin rounded-full border-2 border-primary border-t-transparent" /></div>;
  return <div className="min-w-0 space-y-3 pb-8">
    <header className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between"><h1 className="flex items-center gap-2 text-2xl font-bold"><CalendarIcon className="h-6 w-6 text-primary" />Takvimim</h1><div className="flex gap-2"><Button variant="outline" asChild><Link href="/tasks"><Kanban className="mr-2 h-4 w-4" />Pano</Link></Button>{hasPermission('create_tasks') && <Button asChild><Link href="/tasks?new=1"><Plus className="mr-2 h-4 w-4" />Yeni Görev</Link></Button>}</div></header>
    <div className="space-y-2 rounded-xl border bg-card p-2.5 sm:p-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="grid w-full min-w-0 grid-cols-[8rem_minmax(0,1fr)] items-center gap-2 sm:flex sm:w-auto" aria-label="Takvim tarih ve dönem seçimi" role="group">
          <div className="flex min-w-0 items-center gap-2">
            <Label htmlFor="task-calendar-date" className="sr-only md:not-sr-only md:whitespace-nowrap md:text-xs">Tarih seç</Label>
            <Input id="task-calendar-date" type="date" className="h-9 min-w-0 px-1.5 text-sm sm:w-36 sm:px-2" value={selectedDate} onChange={event => { if (event.target.value) chooseDate(new Date(event.target.value + 'T12:00:00')); }} />
          </div>
          <div className="flex min-w-0 items-center justify-between gap-0.5 sm:gap-1">
            <Button size="icon" className="h-9 w-7 shrink-0 sm:w-9" variant="outline" onClick={() => move(-1)} aria-label="Önceki dönem"><ChevronLeft className="h-4 w-4" /></Button>
            <h2 className="min-w-0 flex-1 truncate text-center text-xs font-semibold sm:min-w-32 sm:px-1 sm:text-sm">
              <span className="sm:hidden">{format(currentDate, calendarView === 'day' ? 'd MMM yy' : 'MMM yyyy', { locale: tr })}</span>
              <span className="hidden sm:inline">{format(currentDate, calendarView === 'day' ? 'd MMMM yyyy' : 'MMMM yyyy', { locale: tr })}</span>
            </h2>
            <Button size="icon" className="h-9 w-7 shrink-0 sm:w-9" variant="outline" onClick={() => move(1)} aria-label="Sonraki dönem"><ChevronRight className="h-4 w-4" /></Button>
          </div>
        </div>
        <div className="flex w-full items-center justify-between gap-2 sm:w-auto">
          <Button size="sm" variant="ghost" onClick={goToday}>Bugün</Button>
          <div className="flex rounded-lg bg-muted p-0.5">{([['month','Ay'],['week','Hafta'],['day','Gün']] as const).map(([view,label]) => <Button key={view} size="sm" variant={calendarView === view ? 'default' : 'ghost'} aria-pressed={calendarView === view} onClick={() => setCalendarView(view)}>{label}</Button>)}</div>
        </div>
      </div>
      <div className="flex flex-wrap items-center gap-2"><div className="relative min-w-40 flex-1"><Search className="absolute left-3 top-2.5 h-4 w-4 text-muted-foreground" /><Input className="h-9 pl-9" aria-label="Takvim görevlerinde ara" value={searchTerm} onChange={event => setSearchTerm(event.target.value)} placeholder="Görev veya kişi ara…" /></div><label className="flex items-center gap-2 text-xs text-muted-foreground"><input type="checkbox" checked={showDone} onChange={event => setShowDone(event.target.checked)} />Tamamlananları göster</label><Button size="sm" variant={showUndated ? 'secondary' : 'outline'} onClick={() => setShowUndated(value => !value)}>Tarihsiz Görevler · {undated.length}</Button></div>
    </div>
    <div className={cn('grid items-start gap-4',calendarView !== 'day' && 'xl:grid-cols-[minmax(0,1fr)_340px]')}>
      {calendarView !== 'day' && <section className="min-w-0 overflow-hidden rounded-xl border bg-card" aria-label="Görev takvimi">
        <div className="grid grid-cols-7 border-b bg-muted/40">{['Pzt','Sal','Çar','Per','Cum','Cmt','Paz'].map(day => <div key={day} className="py-3 text-center text-xs font-semibold text-muted-foreground">{day}</div>)}</div>
        <div className="grid grid-cols-7">{days.map(day => {
          const key = format(day,'yyyy-MM-dd'), dayTasks = byDate.get(key) || [], selected = selectedDate === key && !showUndated;
          return <div key={key} className={cn('min-w-0 border-b border-r p-1 sm:p-2',calendarView === 'month' ? 'min-h-[82px] sm:min-h-[130px]' : 'min-h-[180px]',!isSameMonth(day,currentDate) && 'bg-muted/30',selected && 'bg-primary/5 ring-1 ring-inset ring-primary/40')}>
            <button type="button" className="flex w-full items-center justify-between rounded px-0.5 py-1 focus-visible:ring-2 focus-visible:ring-primary" aria-label={format(day,'d MMMM yyyy',{locale:tr}) + ', ' + dayTasks.length + ' görev'} aria-pressed={selected} onClick={() => chooseDate(day)}><span className={cn('flex h-7 w-7 items-center justify-center rounded-full text-xs font-semibold',key === today ? 'bg-primary text-primary-foreground' : !isSameMonth(day,currentDate) ? 'text-muted-foreground' : 'text-foreground')}>{format(day,'d')}</span>{!!dayTasks.length && <span className="text-[10px] font-semibold text-muted-foreground">{dayTasks.length}</span>}</button>
            <div className="mt-1 hidden space-y-1 sm:block">{dayTasks.slice(0,calendarView === 'week' ? 5 : 2).map(task => <button type="button" key={task.id} onClick={() => setSelectedId(task.id)} className={cn('block w-full truncate rounded border-l-2 px-1.5 py-1 text-left text-[11px] transition hover:opacity-75',task.status === 'Done' ? 'border-emerald-500 bg-emerald-50 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300' : taskIsOverdue(task) || task.priority === 'Yüksek' ? 'border-red-500 bg-red-50 text-red-800 dark:bg-red-950 dark:text-red-300' : 'border-blue-500 bg-blue-50 text-blue-800 dark:bg-blue-950 dark:text-blue-300')}>{task.title}</button>)}</div>
            {!!dayTasks.length && <button type="button" onClick={() => chooseDate(day)} className="mt-1 block w-full rounded py-1 text-left text-[10px] text-primary sm:hidden">Göster</button>}
            {dayTasks.length > (calendarView === 'week' ? 5 : 2) && <button type="button" onClick={() => chooseDate(day)} className="mt-1 hidden w-full text-left text-[10px] font-medium text-primary sm:block">+{dayTasks.length - (calendarView === 'week' ? 5 : 2)} görev daha</button>}
          </div>;
        })}</div>
      </section>}
      <section className="min-w-0 space-y-3 rounded-xl border bg-card p-3 sm:p-4" aria-label="Günlük görev listesi"><div className="flex items-center justify-between gap-2 border-b pb-3"><h2 className="text-base font-semibold">{showUndated ? 'Tarihsiz Görevler' : format(new Date(selectedDate + 'T12:00:00'),'d MMMM EEEE',{locale:tr})}</h2><span className="rounded-md bg-muted px-2 py-1 text-xs font-semibold">{agenda.length}</span></div>
        {agenda.length ? agenda.map(task => {const progress = taskChecklistProgress(task);return <article key={task.id} className="space-y-2 rounded-xl border p-3"><button type="button" className="w-full text-left" onClick={() => setSelectedId(task.id)}><div className="mb-2 flex flex-wrap items-center gap-2"><Badge variant="outline" className="text-[10px]">{TASK_STATUS_LABELS[task.status]}</Badge>{taskIsOverdue(task) && <span className="text-[10px] font-semibold text-red-600">Gecikti</span>}</div><h3 className="break-words text-sm font-semibold">{task.title}</h3><p className="mt-1 truncate text-xs text-muted-foreground">{task.assigneeNames?.join(', ') || 'Atama yok'}</p>{!!progress.total && <p className="mt-2 text-xs text-muted-foreground">Yapılacaklar: {progress.completed}/{progress.total}</p>}</button><TaskStatusSelect task={task} /></article>;}) : <p className="py-8 text-center text-sm text-muted-foreground">Bu seçimde görev bulunmuyor.</p>}
      </section>
    </div>
    <TaskDetailDialog task={selectedTask} isOpen={!!selectedTask} onOpenChange={open => !open && setSelectedId(null)} currentUser={currentUser!} onDelete={setDeleteTarget} canDelete={!!selectedTask && canEditTask(selectedTask, currentUser?.id, canManage)} />
    <AlertDialog open={!!deleteTarget} onOpenChange={open => { if (!open && !deleting) setDeleteTarget(null); }}><AlertDialogContent><AlertDialogHeader><AlertDialogTitle>Görev silinsin mi?</AlertDialogTitle><AlertDialogDescription>{deleteTarget?.title} görevi kalıcı olarak silinecek.</AlertDialogDescription></AlertDialogHeader><AlertDialogFooter><AlertDialogCancel disabled={deleting}>Vazgeç</AlertDialogCancel><AlertDialogAction disabled={deleting} onClick={event => {event.preventDefault();void deleteConfirmed();}}>Sil</AlertDialogAction></AlertDialogFooter></AlertDialogContent></AlertDialog>
  </div>;
}

type TaskDetailDialogProps = {
    isOpen: boolean;
    onOpenChange: (isOpen: boolean) => void;
    task: Task | null;
    currentUser: User;
    onDelete: (task: Task) => void;
    canDelete: boolean;
};

function TaskDetailDialog({ isOpen, onOpenChange, task, currentUser, onDelete, canDelete }: TaskDetailDialogProps) {
    const { hasPermission, users } = useStore();
    if (!task) return null;

    const statusMap: Record<string, string> = {
        'To-do': 'Yapılacak',
        'In Progress': 'Devam Ediyor',
        'In Review': 'İncelemede',
        'Done': 'Tamamlandı'
    };

    return (
        <Dialog open={isOpen} onOpenChange={onOpenChange}>
            <DialogContent className={cn(detailStyles.dialog, "max-h-[90dvh] w-[calc(100%-1rem)] max-w-5xl overflow-y-auto")} aria-describedby={undefined}>
                <DialogHeader className="pr-6 text-left">
                    <DialogTitle className="break-words text-lg font-bold leading-6 sm:text-xl">{task.title}</DialogTitle>
                    <div className="mb-1 flex flex-wrap items-center gap-2">
                        <Badge variant={task.status === 'Done' ? 'default' : 'secondary'} className={cn(task.status === 'In Progress' && "bg-amber-100 text-amber-700")}>
                            {statusMap[task.status]}
                        </Badge>
                        <span className="text-slate-400 dark:text-slate-500 text-xs flex items-center gap-1">
                            <Clock className="h-3 w-3" /> Oluşturan: {task.creatorName}
                        </span>
                    </div>
                    <TaskStatusSelect task={task} labelled />
                </DialogHeader>
                <div className={detailStyles.body}>
                    <div className="min-w-0 space-y-3 py-1">
                        <TaskDetailInfo task={task} ccNames={taskCcNames(task, users, currentUser)} />
                        <TaskAttachments task={task} />
                        <TaskChecklist key={task.id} task={task} />
                        <TaskFileLibrary key={task.id} task={task} />
                    </div>
                    <div className={detailStyles.discussion}>
                        <TaskComments key={task.id} task={task} active={isOpen} />
                    </div>
                </div>
                <TaskActivityLog taskId={task.id} />
                <DialogFooter className="flex-wrap gap-2 border-t pt-3">
                    {canEditTask(task, currentUser.id, hasPermission('edit_own_tasks')) && <Button variant="outline" size="sm" asChild><Link href={'/tasks?task=' + encodeURIComponent(task.id) + '&edit=1'}>Görevi Düzenle</Link></Button>}
                    {canDelete && <Button variant="destructive" size="sm" onClick={() => onDelete(task)}><Trash2 className="mr-2 h-4 w-4" /> Görevi Sil</Button>}
                    <Button variant="outline" size="sm" onClick={() => onOpenChange(false)}>Kapat</Button>
                </DialogFooter>
            </DialogContent>
        </Dialog>
    );
}
