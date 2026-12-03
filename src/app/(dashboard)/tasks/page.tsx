
"use client";

import * as React from "react";
import './tasks-mobile.css';
import { filterTaskUsers, saveTaskGroup, applyTaskGroup } from "@/lib/task-editor";
import { TaskArchive } from '@/components/task-archive';
import { TaskComments } from '@/components/task-comments';
import { TaskAttachments } from "@/components/task-attachments";
import { TaskFileLibrary } from '@/components/task-file-library';
import { useTaskFileSearch } from '@/hooks/use-task-file-search';
import { TaskDetailInfo } from '@/components/task-detail-info';
import detailStyles from '@/components/task-detail.module.css';
import { TaskActivityLog } from '@/components/task-activity';
import { taskCompletionVisible, taskMatchesFocus, type TaskFocus } from '@/lib/task-presentation';
import { canEditTask, canParticipateInTask, isTaskCcOnly, taskCcNames } from '@/lib/task-access';
import { TASK_FILE_ACCEPT, taskFileType } from '@/lib/task-files';
import { discardTaskFiles, uploadTaskFile } from '@/lib/task-file-upload';
import { normalizeTaskAttachmentDescription, TASK_ATTACHMENT_DESCRIPTION_LIMIT } from '@/lib/task-attachment-description';
import { TaskChecklist } from "@/components/task-checklist";
import { TaskPolls } from "@/components/task-polls";
import { initialTaskPoll, type InitialTaskPoll } from '@/lib/task-polls';
import { TaskStatusSelect } from "@/components/task-status-select";
import { TaskListRow } from "@/components/task-list-row";
import { TaskPeopleMeta } from "@/components/task-people-meta";
import { taskChecklistProgress } from "@/lib/task-checklist";
import { taskDayKey, taskIsOverdue, taskMatchesSearch, compareTaskStage, TASK_STATUS_LABELS } from "@/lib/task-presentation";
import { useStore, type Task, type User } from "@/lib/store";
import { Button } from "@/components/ui/button";
import { 
  PlusCircle, 
  ChevronDown,
  Loader2, 
  GripVertical, 
  Trash2, 
  Send, 
  Clock, 
  Calendar as CalendarIcon, 
  CheckCircle2, 
  List, 
  Kanban, 
  Calendar as LucideCalendar,
  Search,
  Settings,
  X,
  Check,
  Users,
  Paperclip,
  ListChecks,
  BarChart2,
  FileText,
  UserPlus
} from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { useToast } from "@/hooks/use-toast"
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { format, formatDistanceToNow } from "date-fns";
import { tr } from 'date-fns/locale';
import { cn } from "@/lib/utils";
import { DndContext, closestCenter, KeyboardSensor, PointerSensor, useSensor, useSensors, useDroppable, type DragEndEvent } from '@dnd-kit/core';
import { SortableContext, sortableKeyboardCoordinates, useSortable, verticalListSortingStrategy } from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import { Badge } from "@/components/ui/badge";
import { ScrollArea } from "@/components/ui/scroll-area";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog"
import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from "@/components/ui/command"
import { Calendar } from "@/components/ui/calendar"
import Link from "next/link";

type ColumnId = 'Yapılacak' | 'Devam Ediyor' | 'İncelemede' | 'Tamamlandı';

const TaskCard = ({ task, onCardClick, onEdit, onDelete }: { task: Task, onCardClick: () => void, onEdit?: () => void, onDelete?: () => void }) => {
  const { hasPermission, currentUser } = useStore();
  const canManage = hasPermission('update_task_status') && canParticipateInTask(task, currentUser?.id);
  const ccOnly = isTaskCcOnly(task, currentUser?.id);
  const canEdit = canEditTask(task, currentUser?.id, hasPermission('edit_own_tasks'));
  const canDelete = canEditTask(task, currentUser?.id, hasPermission('delete_own_tasks'));
  const { attributes, listeners, setNodeRef, transform, transition } = useSortable({ id: task.id, disabled: !canManage, data: { status: task.status } });
  const progress = taskChecklistProgress(task);
  const overdue = taskIsOverdue(task);
  return <article ref={setNodeRef} onClick={event => { if (event.currentTarget.contains(event.target as Node) && !(event.target as Element).closest('button,a,input,[role="combobox"]')) onCardClick(); }} style={{ transform: CSS.Transform.toString(transform), transition }} className={cn("group min-w-0 cursor-pointer rounded-xl border bg-card px-3 py-1.5 shadow-sm transition-shadow hover:shadow-md", ccOnly ? 'border-sky-300 bg-sky-50 dark:border-sky-900 dark:bg-sky-950/40' : task.status === 'Done' ? 'border-emerald-200 bg-emerald-50/70 dark:border-emerald-900 dark:bg-emerald-950/30' : overdue && "border-red-200 dark:border-red-900")}>
    <div className="flex items-start gap-2"><button type="button" onClick={onCardClick} aria-label={`${task.title} görev bilgilerini aç`} className="flex min-w-0 flex-1 items-start gap-2 rounded text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"><h3 className={cn("min-w-0 flex-1 break-words text-sm font-semibold leading-5 line-clamp-2", task.status === 'Done' && "text-emerald-800 dark:text-emerald-300")}>{task.title}</h3>{ccOnly && <Badge variant="secondary" className="shrink-0 bg-sky-100 text-sky-900">Bilgi</Badge>}</button>{canManage && <button type="button" {...attributes} {...listeners} className="touch-none rounded p-1 text-muted-foreground hover:bg-muted focus-visible:ring-2 focus-visible:ring-primary cursor-grab" aria-label={task.title + ' görevini taşı'} onClick={event => event.stopPropagation()}><GripVertical className="h-3.5 w-3.5" /></button>}</div>
    <button type="button" onClick={onCardClick} className="mt-1.5 flex w-full min-w-0 flex-wrap items-center gap-x-3 gap-y-1 border-t pt-1.5 text-left text-xs" aria-label={task.title + ' ayrıntılarını aç'}><span className={cn('font-medium',task.priority === 'Yüksek' ? 'text-red-600' : task.priority === 'Orta' ? 'text-amber-600' : 'text-muted-foreground')}>{task.priority}</span><span className={cn(overdue ? 'font-semibold text-red-600' : 'text-muted-foreground')}>{task.dueDate && taskDayKey(task.dueDate) ? format(new Date(taskDayKey(task.dueDate) + 'T12:00:00'), 'd MMM', { locale: tr }) : 'Tarihsiz'}{overdue && ' · Gecikti'}</span>{!!progress.total && <span className="ml-auto font-semibold text-muted-foreground">{progress.completed}/{progress.total} madde</span>}</button>
    <TaskPeopleMeta task={task} className="mt-1 flex w-full" />
    {(canEdit || canDelete) && <div className="mt-1 flex justify-end gap-1 border-t pt-0.5">{canEdit && <Button size="sm" variant="ghost" className="h-8" onClick={onEdit || onCardClick}>Düzenle</Button>}{canDelete && <Button size="sm" variant="ghost" className="h-8 text-destructive" onClick={onDelete || onCardClick}>Sil</Button>}</div>}
  </article>;
};

const TaskColumn = ({ id, title, tasks, onCardClick, onEdit, onDelete }: { id: ColumnId, title: string, tasks: Task[], onCardClick: (task: Task) => void, onEdit?: (task: Task) => void, onDelete?: (task: Task) => void }) => {
  const { setNodeRef, isOver } = useDroppable({ id });
  const [expanded, setExpanded] = React.useState(true);
  const [count, setCount] = React.useState(10);
  const complete = id === 'Tamamlandı';
  const visible = complete ? [...tasks].sort((a, b) => (b.completedAt || '').localeCompare(a.completedAt || '')).slice(0, count) : tasks;
  const colors: Record<ColumnId,string> = { 'Yapılacak': 'bg-slate-400', 'Devam Ediyor': 'bg-blue-500', 'İncelemede': 'bg-amber-500', 'Tamamlandı': 'bg-emerald-500' };
  return <section ref={setNodeRef} data-task-column={id} data-drag-over={isOver || undefined} className={cn("min-w-0 rounded-2xl border bg-muted/35 p-3 transition-colors", isOver && "border-primary bg-primary/5")} aria-label={title}>
    <header className="mb-3 flex items-center justify-between gap-2 px-1 py-1">{complete ? <button className="flex items-center gap-2 text-sm font-semibold" aria-expanded={expanded} onClick={() => setExpanded(value => !value)}><span className={cn('h-2 w-2 rounded-full', colors[id])} />{title}<ChevronDown className={cn('h-4 w-4 transition-transform', !expanded && '-rotate-90')} /></button> : <h2 className="flex items-center gap-2 text-sm font-semibold"><span className={cn('h-2 w-2 rounded-full',colors[id])} />{title}</h2>}<span className="rounded-md border bg-background px-2 py-0.5 text-xs font-semibold tabular-nums">{tasks.length}</span></header>
    {(!complete || expanded) && <SortableContext items={visible.map(task => task.id)} strategy={verticalListSortingStrategy}><div className="min-h-32 max-h-[70dvh] space-y-3 overflow-y-auto">{visible.map(task => <TaskCard key={task.id} task={task} onCardClick={() => onCardClick(task)} onEdit={onEdit ? () => onEdit(task) : undefined} onDelete={onDelete ? () => onDelete(task) : undefined} />)}{!tasks.length && <div className="rounded-xl border border-dashed p-6 text-center text-xs text-muted-foreground">Bu aşamada görev yok.</div>}{complete && tasks.length > count && <Button className="w-full" variant="outline" onClick={() => setCount(value => value + 10)}>10 görev daha göster</Button>}</div></SortableContext>}
  </section>;
};


export default function TasksPage() {
  const { tasks, fetchTasks, fetchUsers, addTask, updateTask, updateTaskStatus, deleteTask, dataLoaded, users, currentUser, hasPermission } = useStore();
  const { toast } = useToast();

  React.useEffect(() => {
    void fetchUsers();
    void fetchTasks();
  }, [fetchUsers, fetchTasks]);

  const [isNewTaskDialogOpen, setNewTaskDialogOpen] = React.useState(false);
  const [isTaskDetailOpen, setTaskDetailOpen] = React.useState(false);
  const [editingTask, setEditingTask] = React.useState<Task | null>(null);
  const [selectedTask, setSelectedTask] = React.useState<Task | null>(null);
  const [showArchived, setShowArchived] = React.useState(false);
  const [searchTerm, setSearchTerm] = React.useState("");
  const [priorityFilter, setPriorityFilter] = React.useState<Task['priority'] | "Tümü">("Tümü");
  const [sortBy, setSortBy] = React.useState<"createdAt" | "dueDate" | "priority">("createdAt");
  const [view, setView] = React.useState<'board' | 'list' | 'archive'>('board');
  const [focus, setFocus] = React.useState<TaskFocus>('all');
  const fileSearch = useTaskFileSearch(tasks, view === 'archive' ? '' : searchTerm);
  const deepLinkHandled = React.useRef('');
  const [notificationTaskId, setNotificationTaskId] = React.useState('');
  const [notificationTaskVersion, setNotificationTaskVersion] = React.useState(0);
  React.useEffect(() => {
    const openTask = (event: Event) => { const id = (event as CustomEvent<string>).detail; if (typeof id === 'string') { deepLinkHandled.current = ''; setNotificationTaskId(id); setNotificationTaskVersion(previous => previous + 1); } };
    window.addEventListener('medef:open-task', openTask);
    return () => window.removeEventListener('medef:open-task', openTask);
  }, []);
  
  const [isDeleteDialogOpen, setDeleteDialogOpen] = React.useState(false);
  const [taskToDelete, setTaskToDelete] = React.useState<Task | null>(null);

  const canManageTasks = hasPermission('create_tasks');

  React.useEffect(() => {
    if (!selectedTask) return;
    const latestTask = tasks.find(task => task.id === selectedTask.id);
    if (!latestTask) { setSelectedTask(null); setTaskDetailOpen(false); return; }
    if (latestTask && latestTask !== selectedTask) {
      setSelectedTask(latestTask);
    }
  }, [tasks, selectedTask]);

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 6 } }),
    useSensor(KeyboardSensor, {
      coordinateGetter: sortableKeyboardCoordinates,
    })
  );

  const handleDragEnd = async (event: DragEndEvent) => {
    if (!hasPermission('update_task_status')) {
      toast({ title: "Yetkiniz yok", description: "Görev durumunu değiştirmek için görev yönetme yetkisi gerekir.", variant: "destructive" });
      return;
    }
    const { active, over } = event;

    if (over && active.id !== over.id) {
        const activeTask = tasks.find(t => t.id === active.id);
        
        let newStatus: Task['status'] | undefined = undefined;

        if(['Yapılacak', 'Devam Ediyor', 'İncelemede', 'Tamamlandı'].includes(over.id as string)) {
          const statusMap: Record<string, Task['status']> = {
              'Yapılacak': 'To-do',
              'Devam Ediyor': 'In Progress',
              'İncelemede': 'In Review',
              'Tamamlandı': 'Done',
          };
          newStatus = statusMap[over.id as string];
        } else {
            const overTask = tasks.find(t => t.id === over.id);
            if(overTask) newStatus = overTask.status;
        }
        
        if (activeTask && newStatus && activeTask.status !== newStatus) {
            try {
              await updateTaskStatus(activeTask.id, newStatus);
              toast({
                title: "Görev Güncellendi",
                description: `"${activeTask.title}" görevinin durumu güncellendi.`
              });
            } catch (error) {
              console.error("Görev durumu güncellenemedi:", error);
              toast({ title: "Güncelleme başarısız", description: "Görev durumu kaydedilemedi.", variant: "destructive" });
            }
        }
    }
  };
  
  const handleCardClick = (task: Task) => {
    setSelectedTask(task);
    setTaskDetailOpen(true);
  };

  const handleDeleteClick = (task: Task) => {
    setTaskToDelete(task);
    setDeleteDialogOpen(true);
  };
  
  const handleConfirmDelete = async () => {
    if (taskToDelete) {
        try {
          await deleteTask(taskToDelete.id);
          toast({ title: "Görev Silindi", description: `"${taskToDelete.title}" görevi kalıcı olarak silindi.` });
          setDeleteDialogOpen(false);
          setTaskToDelete(null);
          setTaskDetailOpen(false);
        } catch (error) {
          console.error("Görev silinemedi:", error);
          toast({ title: "Silme başarısız", description: "Görev silinemedi.", variant: "destructive" });
        }
    }
  };

  const filteredTasks = React.useMemo(() => {
    const today = taskDayKey();
    const filtered = tasks.filter(task => {
        const matchesSearch = taskMatchesSearch(task, searchTerm, fileSearch.names.get(task.id), fileSearch.allowed);

        const matchesPriority = priorityFilter === "Tümü" || task.priority === priorityFilter;

        if (!matchesSearch || !matchesPriority) return false;
        return taskMatchesFocus(task, focus, today) && taskCompletionVisible(task, showArchived, today);
    });

    const priorityOrder: Record<Task['priority'], number> = { Yüksek: 0, Orta: 1, Düşük: 2 };
    return [...filtered].sort((a, b) => {
      const stageOrder = view === 'list' ? compareTaskStage(a, b) : 0;
      if (stageOrder) return stageOrder;
      if (sortBy === "dueDate") {
        return (a.dueDate ? new Date(a.dueDate).getTime() : Number.MAX_SAFE_INTEGER) -
          (b.dueDate ? new Date(b.dueDate).getTime() : Number.MAX_SAFE_INTEGER);
      }
      if (sortBy === "priority") return priorityOrder[a.priority] - priorityOrder[b.priority];
      return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
    });
  }, [tasks, showArchived, searchTerm, priorityFilter, sortBy, focus, fileSearch.names, fileSearch.allowed, view]);

  React.useEffect(() => {
    if (!dataLoaded.tasks || !dataLoaded.users) return;
    const params = new URLSearchParams(window.location.search);
    const requested = notificationTaskId || params.get('task');
    const key = `${requested || ''}:${params.get('new') || ''}:${params.get('edit') || ''}`;
    if (deepLinkHandled.current === key) return;
    const target = tasks.find(task => task.id === requested);
    if (requested && !target) return;
    deepLinkHandled.current = key;
    if (!notificationTaskId && ((canManageTasks && params.get('new') === '1') || (target && params.get('edit') === '1' && canEditTask(target, currentUser?.id, hasPermission('edit_own_tasks'))))) { setEditingTask(target || null); setNewTaskDialogOpen(true); }
    else if (target) { setSelectedTask(target); setTaskDetailOpen(true); }
  }, [tasks, dataLoaded.tasks, dataLoaded.users, canManageTasks, hasPermission, currentUser?.id, notificationTaskId, notificationTaskVersion]);


  const columns: Record<ColumnId, Task[]> = {
    'Yapılacak': filteredTasks.filter(t => t.status === 'To-do'),
    'Devam Ediyor': filteredTasks.filter(t => t.status === 'In Progress'),
    'İncelemede': filteredTasks.filter(t => t.status === 'In Review'),
    'Tamamlandı': filteredTasks.filter(t => t.status === 'Done'),
  }

  if (!dataLoaded.tasks || !dataLoaded.users) {
    return (
      <div className="flex h-[calc(100vh-200px)] w-full items-center justify-center">
        <Loader2 className="h-8 w-8 animate-spin" />
      </div>
    );
  }

  return (
    <div className="tasks-page min-w-0 space-y-4 pb-8">
      <header className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between"><h1 className="flex items-center gap-2 text-2xl font-bold"><CheckCircle2 className="h-6 w-6 text-primary" />Görevlerim</h1><div className="flex gap-2">{hasPermission('view_task_calendar') && <Button asChild variant="outline"><Link href="/tasks/calendar"><LucideCalendar className="mr-2 h-4 w-4" />Takvimim</Link></Button>}{canManageTasks && <Button onClick={() => { setEditingTask(null); setNewTaskDialogOpen(true); }}><PlusCircle className="mr-2 h-4 w-4" />Yeni Görev</Button>}</div></header>
      <div className="tasks-summary grid grid-cols-2 gap-3 lg:grid-cols-4">{[
        ['Açık Görev', tasks.filter(task => task.status !== 'Done').length, 'text-blue-600'],
        ['Bugün', tasks.filter(task => task.dueDate && taskDayKey(task.dueDate) === taskDayKey() && task.status !== 'Done').length, 'text-amber-600'],
        ['Geciken', tasks.filter(task => taskIsOverdue(task)).length, 'text-red-600'],
        ['Tamamlanan', tasks.filter(task => task.status === 'Done').length, 'text-emerald-600'],
      ].map(([label,value,color]) => <div key={label} className="rounded-xl border bg-card p-4"><div className="text-xs font-medium text-muted-foreground">{label}</div><div className={cn('mt-1 text-2xl font-bold tabular-nums',color)}>{value}</div></div>)}</div>
      <div className="tasks-toolbar space-y-3 rounded-xl border bg-card p-3">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center">{view !== 'archive' && <div className="relative min-w-0 flex-1"><Search className="absolute left-3 top-3 h-4 w-4 text-muted-foreground" /><Input className="pl-9" aria-label="Görevlerde ara" placeholder="Görev, kişi veya yapılacak madde ara…" value={searchTerm} onChange={event => setSearchTerm(event.target.value)} /></div>}<div className="flex rounded-lg bg-muted p-1"><Button size="sm" variant={view === 'board' ? 'default' : 'ghost'} aria-pressed={view === 'board'} onClick={() => setView('board')}><Kanban className="mr-2 h-4 w-4" />Pano</Button><Button size="sm" variant={view === 'list' ? 'default' : 'ghost'} aria-pressed={view === 'list'} onClick={() => setView('list')}><List className="mr-2 h-4 w-4" />Liste</Button><Button size="sm" variant={view === 'archive' ? 'default' : 'ghost'} aria-pressed={view === 'archive'} onClick={() => setView('archive')}>Arşiv</Button></div></div>
        {view !== 'archive' && <div className="flex flex-wrap items-center gap-2">{([['all','Tüm Görevler'],['today','Bugün'],['overdue','Gecikenler'],['completed','Tamamlananlar']] as const).map(([value,label]) => <Button key={value} size="sm" variant={focus === value ? 'secondary' : 'ghost'} aria-pressed={focus === value} onClick={() => setFocus(value)}>{label}</Button>)}<Select value={priorityFilter} onValueChange={value => setPriorityFilter(value as typeof priorityFilter)}><SelectTrigger className="h-9 w-40" aria-label="Öncelik filtresi"><SelectValue /></SelectTrigger><SelectContent>{(['Tümü','Yüksek','Orta','Düşük'] as const).map(value => <SelectItem key={value} value={value}>{value === 'Tümü' ? 'Tüm öncelikler' : value}</SelectItem>)}</SelectContent></Select><Select value={sortBy} onValueChange={value => setSortBy(value as typeof sortBy)}><SelectTrigger className="h-9 w-48" aria-label="Görev sıralaması"><SelectValue /></SelectTrigger><SelectContent><SelectItem value="createdAt">En yeni görevler</SelectItem><SelectItem value="dueDate">Son teslim tarihi</SelectItem><SelectItem value="priority">Öncelik</SelectItem></SelectContent></Select><label className="flex cursor-pointer items-center gap-2 px-2 text-xs text-muted-foreground"><input type="checkbox" checked={showArchived} onChange={event => setShowArchived(event.target.checked)} />Eski tamamlananlar</label><span className="ml-auto text-xs text-muted-foreground">{filteredTasks.length} görev</span></div>}
      </div>
      {fileSearch.loading && <p role="status" className="text-xs text-muted-foreground">Yorum dosyalarının adları aranıyor…</p>}
      {fileSearch.error && <p role="alert" className="text-xs text-destructive">{fileSearch.error}</p>}
      {view === 'board' ? <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={handleDragEnd}><div data-task-board className={cn("grid items-start gap-4", focus !== "completed" && "md:grid-cols-2 xl:grid-cols-4")}>{Object.entries(columns).filter(([id]) => focus !== "completed" || id === "Tamamlandı").map(([id,tasks]) => <TaskColumn key={`${id}-${showArchived}`} id={id as ColumnId} title={id} tasks={tasks} onCardClick={handleCardClick} onEdit={task => { if (canEditTask(task, currentUser?.id, hasPermission('edit_own_tasks'))) { setEditingTask(task); setNewTaskDialogOpen(true); } }} onDelete={task => { if (canEditTask(task, currentUser?.id, hasPermission('delete_own_tasks'))) { setTaskToDelete(task); setDeleteDialogOpen(true); } }} />)}</div></DndContext>
      : view === 'archive' ? <TaskArchive tasks={tasks} onOpenDetails={handleCardClick} /> : <div className="max-h-[75dvh] space-y-2 overflow-y-auto pr-1" aria-label="Görev listesi">{filteredTasks.map(task => <TaskListRow key={task.id} task={task} onOpenDetails={() => handleCardClick(task)} />)}{!filteredTasks.length && <p className="rounded-xl border bg-card p-8 text-center text-sm text-muted-foreground">Filtrelere uygun görev bulunamadı.</p>}</div>}
      
      <NewTaskDialog
        isOpen={isNewTaskDialogOpen}
        task={editingTask}
        setOpen={open => { setNewTaskDialogOpen(open); if (!open) setEditingTask(null); }}
        onSave={async (data) => {
            if (editingTask) await updateTask(editingTask.id, data);
            else await addTask(data);
            toast({ title: editingTask ? "Görev güncellendi" : "Görev oluşturuldu" });
            setNewTaskDialogOpen(false); setEditingTask(null);
        }}
        users={users}
        currentUser={currentUser!}
        canAssignToAnyone={canManageTasks || hasPermission('edit_own_tasks')}
      />
      
      <TaskDetailDialog 
        task={selectedTask}
        isOpen={isTaskDetailOpen}
        onOpenChange={setTaskDetailOpen}
        currentUser={currentUser!}
        onDelete={handleDeleteClick}
        canDelete={!!selectedTask && canEditTask(selectedTask, currentUser?.id, hasPermission('delete_own_tasks'))}
        onEdit={task => { setTaskDetailOpen(false); setEditingTask(task); setNewTaskDialogOpen(true); }}
      />

      <AlertDialog open={isDeleteDialogOpen} onOpenChange={setDeleteDialogOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Emin misiniz?</AlertDialogTitle>
            <AlertDialogDescription>
              Bu görev kalıcı olarak silinecektir. Bu işlem geri alınamaz.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>İptal</AlertDialogCancel>
            <AlertDialogAction onClick={handleConfirmDelete}>Sil</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}


type NewTaskDialogProps = {
    isOpen: boolean;
    setOpen: (isOpen: boolean) => void;
    task?: Task | null;
    onSave: (data: Omit<Task, 'id' | 'createdAt' | 'creatorId' | 'creatorName' | 'assigneeNames' | 'assigneeAvatars'| 'comments' | 'completedAt'> & { initialPoll?: InitialTaskPoll }) => Promise<void>;
    users: User[];
    currentUser: User;
    canAssignToAnyone: boolean;
};

function NewTaskDialog({ task, isOpen, setOpen, onSave, users, currentUser, canAssignToAnyone }: NewTaskDialogProps) {
    const { hasPermission } = useStore();
    const [title, setTitle] = React.useState("");
    const [description, setDescription] = React.useState("");
    const [status, setStatus] = React.useState<Task['status']>('To-do');
    const [priority, setPriority] = React.useState<Task['priority']>('Orta');
    const [dueDate, setDueDate] = React.useState<Date | undefined>();
    const [assigneeIds, setAssigneeIds] = React.useState<string[]>([]);
    const [ccIds, setCcIds] = React.useState<string[]>([]);
    const [ccOpen, setCcOpen] = React.useState(false);
    const [ccSearch, setCcSearch] = React.useState("");
    const [openCombobox, setOpenCombobox] = React.useState(false);

    const { saveTaskAssigneeGroups } = useStore();
    const [groupName, setGroupName] = React.useState("");
    const [editingGroupId, setEditingGroupId] = React.useState<string | null>(null);
    const [groupSaving, setGroupSaving] = React.useState(false);
    const [editingGroups, setEditingGroups] = React.useState(false);
    const [draftChecklist, setDraftChecklist] = React.useState<{ id: string; text: string }[]>([]);
    const [checklistText, setChecklistText] = React.useState('');
    const [pollEnabled, setPollEnabled] = React.useState(false);
    const [pollQuestion, setPollQuestion] = React.useState('');
    const [pollOptions, setPollOptions] = React.useState(['', '']);
    const groupLock = React.useRef(false);
    const groups = currentUser?.taskAssigneeGroups || [];
    const [userSearch, setUserSearch] = React.useState("");
    const [saving, setSaving] = React.useState(false);
    const [files, setFiles] = React.useState<{ file: File; description: string }[]>([]);
    const [existingAttachments, setExistingAttachments] = React.useState<NonNullable<Task['attachments']>>([]);
    const [removedAttachments, setRemovedAttachments] = React.useState<NonNullable<Task['attachments']>>([]);
    const saveLock = React.useRef(false);
    const { toast } = useToast();
    const canManageAttachments = hasPermission('manage_task_attachments') && (!task || canEditTask(task, currentUser.id, true));
    React.useEffect(() => {
        if (isOpen) {
            setTitle(task?.title || ""); setDescription(task?.description || "");
            setStatus(task?.status || "To-do"); setPriority(task?.priority || "Orta");
            setDueDate(task?.dueDate ? new Date(task.dueDate) : undefined);
            setAssigneeIds(task?.assigneeIds || []); setUserSearch(""); setOpenCombobox(false); setGroupName(""); setEditingGroupId(null);
            setCcIds([]); setCcOpen(false); setCcSearch("");
            setFiles([]); setExistingAttachments(task?.attachments || []); setRemovedAttachments([]);
            setDraftChecklist([]); setChecklistText(''); setEditingGroups(false);
            setPollEnabled(false); setPollQuestion(''); setPollOptions(['', '']);
        }
    }, [isOpen, task?.id]);

    const handleSubmit = async () => {
        if (saveLock.current || !title.trim()) return;
        saveLock.current = true; setSaving(true);
        const uploadedAttachments: NonNullable<Task['attachments']> = [];
        let taskWriteStarted = false;
        try {
            const poll = !task && pollEnabled ? initialTaskPoll({ question: pollQuestion, options: pollOptions }, hasPermission('manage_task_polls')) : null;
            const checklistItems = checklistText.trim() ? [...draftChecklist, { id: crypto.randomUUID(), text: checklistText.trim() }] : draftChecklist;
            if (checklistItems.length > 100) throw new Error('En fazla 100 madde eklenebilir.');
            const folder = task ? task.id : `draft-${crypto.randomUUID()}`;
            files.forEach(pending => normalizeTaskAttachmentDescription(pending.description));
            const normalizedExisting = existingAttachments.map(item => {
                const desc = normalizeTaskAttachmentDescription(item.description || '');
                return desc ? { ...item, description: desc } : { ...item, description: '' };
            });
            if (canManageAttachments) {
                for (const pending of files) {
                    uploadedAttachments.push(await uploadTaskFile(pending.file, folder, currentUser.name, pending.description));
                }
            }
            const finalAttachments = task ? [...normalizedExisting, ...uploadedAttachments] : uploadedAttachments;
            taskWriteStarted = true;
            await onSave({
                title: title.trim(),
                description,
                status,
                priority,
                ...(dueDate ? { dueDate: dueDate.toISOString() } : {}),
                assigneeIds,
                ...(!task ? { ccIds: ccIds.filter(id => !assigneeIds.includes(id)) } : {}),
                ...(poll ? { initialPoll: { question: poll.question, options: poll.options.map(option => option.text) } } : {}),
                ...(task ? (canManageAttachments ? { attachments: finalAttachments } : {}) : (uploadedAttachments.length ? { attachments: uploadedAttachments } : {})),
                ...(!task && checklistItems.length ? { checklist: checklistItems.map(item => ({ ...item, completed: false, createdAt: new Date().toISOString(), createdBy: currentUser.name })) } : {}),
            });
            if (task && removedAttachments.length > 0) {
                void discardTaskFiles(removedAttachments);
            }
        } catch (error) {
            // A commit may succeed even when its response is lost. Never delete
            // files that could already belong to the saved task.
            if (!taskWriteStarted) await discardTaskFiles(uploadedAttachments);
            toast({ title: "Görev kaydedilemedi", description: error instanceof Error ? error.message : "Tekrar deneyin.", variant: "destructive" });
        } finally { saveLock.current = false; setSaving(false); }
    };

    const assignableUsers = React.useMemo(() => {
        const list = canAssignToAnyone ? users : [currentUser];
        return [...list].sort((a, b) => a.name.localeCompare(b.name, 'tr'));
    }, [canAssignToAnyone, users, currentUser]);

    const filteredUsers = filterTaskUsers(assignableUsers, userSearch);
    const selectedUsers = users.filter(user => assigneeIds.includes(user.id));
    const ccCandidates = assignableUsers.filter(user => user.id !== currentUser.id && !assigneeIds.includes(user.id));
    const toggleCc = (id: string) => setCcIds(previous => previous.includes(id) ? previous.filter(value => value !== id) : [...previous, id]);
    
    const persistGroup = async (removeId?: string) => {
        if (groupLock.current || !hasPermission('manage_task_groups')) return;
        groupLock.current = true; setGroupSaving(true);
        try {
            const next = removeId ? groups.filter(group => group.id !== removeId) : saveTaskGroup(groups, groupName, assigneeIds.filter(id => assignableUsers.some(user => user.id === id)), editingGroupId || crypto.randomUUID());
            await saveTaskAssigneeGroups(next);
            setGroupName(""); setEditingGroupId(null);
            toast({ title: removeId ? "Grup kaldırıldı" : "Grup kaydedildi" });
        } catch (error) {
            toast({ title: "Grup kaydedilemedi", description: error instanceof Error ? error.message : "Tekrar deneyin.", variant: "destructive" });
        } finally { groupLock.current = false; setGroupSaving(false); }
    };

    const toggleUserSelection = (userId: string) => {
        setAssigneeIds(prev =>
            prev.includes(userId)
                ? prev.filter(id => id !== userId)
                : [...prev, userId]
        );
    };

    const selectedCcUsers = ccCandidates.filter(user => ccIds.includes(user.id));

    return (
        <Dialog open={isOpen} onOpenChange={open => { if (!saving && !groupSaving) setOpen(open); }}>
            <DialogContent className="flex max-h-[92dvh] w-[calc(100%-1rem)] flex-col gap-0 overflow-hidden rounded-2xl bg-slate-50/95 p-0 dark:bg-background sm:max-w-3xl">
                <DialogHeader className="shrink-0 border-b bg-white px-5 py-4 dark:bg-card sm:px-6">
                    <div className="flex items-center gap-3">
                        <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary">
                            {task ? <FileText className="h-4 w-4" /> : <PlusCircle className="h-4 w-4" />}
                        </div>
                        <div className="min-w-0 text-left">
                            <DialogTitle className="text-base sm:text-lg">{task ? "Görevi Düzenle" : "Yeni Görev Oluştur"}</DialogTitle>
                            <DialogDescription className="text-xs sm:text-sm">
                                {task ? "Görev detaylarını, atanan kişileri veya önceliği güncelleyin." : "Görev bilgilerini girin, ekip üyelerine atayın ve gerekirse ek içerik ekleyin."}
                            </DialogDescription>
                        </div>
                    </div>
                </DialogHeader>

                <div className="min-h-0 flex-1 space-y-4 overflow-y-auto px-4 py-4 sm:px-6 sm:py-5">
                    {/* Temel Bilgiler */}
                    <section className="space-y-3.5 rounded-xl border border-slate-200/80 bg-white p-4 shadow-sm dark:border-border dark:bg-card">
                        <div className="space-y-1.5">
                            <Label htmlFor="title" className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                                Görev Başlığı <span className="text-destructive">*</span>
                            </Label>
                            <Input
                                id="title"
                                className="h-10 bg-slate-50/60 text-sm font-medium focus-visible:bg-white dark:bg-background"
                                placeholder="Örn: Kalite kontrol raporu hazırlanacak"
                                value={title}
                                disabled={saving}
                                onChange={(e) => setTitle(e.target.value)}
                            />
                        </div>
                        <div className="space-y-1.5">
                            <Label htmlFor="description" className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                                Açıklama
                            </Label>
                            <Textarea
                                id="description"
                                rows={3}
                                className="resize-y bg-slate-50/60 text-sm focus-visible:bg-white dark:bg-background"
                                placeholder="Görev kapsamı, beklentiler veya önemli notlar..."
                                value={description}
                                disabled={saving}
                                onChange={(e) => setDescription(e.target.value)}
                            />
                        </div>
                    </section>

                    {/* Planlama & Durum */}
                    <section className="grid grid-cols-1 gap-3.5 rounded-xl border border-slate-200/80 bg-white p-4 shadow-sm dark:border-border dark:bg-card sm:grid-cols-3">
                        <div className="space-y-1.5">
                            <Label htmlFor="dueDate" className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                                <CalendarIcon className="h-3.5 w-3.5 text-blue-600 dark:text-blue-400" />
                                Son Teslim Tarihi
                            </Label>
                            <Input
                                id="dueDate"
                                type="date"
                                className="h-9 bg-slate-50/60 text-sm focus-visible:bg-white dark:bg-background"
                                value={dueDate ? taskDayKey(dueDate) : ''}
                                disabled={saving}
                                onChange={event => setDueDate(event.target.value ? new Date(event.target.value + 'T12:00:00') : undefined)}
                            />
                        </div>
                        <div className="space-y-1.5">
                            <Label htmlFor="status" className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">Durum</Label>
                            <Select disabled={!!task && !hasPermission('update_task_status')} value={status} onValueChange={(v) => setStatus(v as Task['status'])}>
                                <SelectTrigger id="status" className="h-9 bg-slate-50/60 text-sm dark:bg-background">
                                    <SelectValue />
                                </SelectTrigger>
                                <SelectContent>
                                    <SelectItem value="To-do">Yapılacak</SelectItem>
                                    <SelectItem value="In Progress">Devam Ediyor</SelectItem>
                                    <SelectItem value="In Review">İncelemede</SelectItem>
                                    <SelectItem value="Done">Tamamlandı</SelectItem>
                                </SelectContent>
                            </Select>
                        </div>
                        <div className="space-y-1.5">
                            <Label htmlFor="priority" className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">Öncelik</Label>
                            <Select value={priority} onValueChange={(v) => setPriority(v as Task['priority'])}>
                                <SelectTrigger id="priority" className="h-9 bg-slate-50/60 text-sm dark:bg-background">
                                    <SelectValue />
                                </SelectTrigger>
                                <SelectContent>
                                    <SelectItem value="Düşük">
                                        <span className="flex items-center gap-2"><span className="h-2 w-2 rounded-full bg-emerald-500" />Düşük</span>
                                    </SelectItem>
                                    <SelectItem value="Orta">
                                        <span className="flex items-center gap-2"><span className="h-2 w-2 rounded-full bg-amber-500" />Orta</span>
                                    </SelectItem>
                                    <SelectItem value="Yüksek">
                                        <span className="flex items-center gap-2"><span className="h-2 w-2 rounded-full bg-rose-500" />Yüksek</span>
                                    </SelectItem>
                                </SelectContent>
                            </Select>
                        </div>
                    </section>

                    {/* Kişiler ve Atama Grupları */}
                    <section className={cn("grid gap-4 rounded-xl border border-slate-200/80 bg-white p-4 shadow-sm dark:border-border dark:bg-card", hasPermission('manage_task_groups') && "sm:grid-cols-12")}>
                        <div className={cn("min-w-0 space-y-4", hasPermission('manage_task_groups') && "sm:col-span-7")}>
                            <div className="space-y-2">
                                <div className="flex items-center justify-between gap-2">
                                    <Label className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                                        <Users className="h-3.5 w-3.5 text-blue-600 dark:text-blue-400" />
                                        Atanan Kişiler
                                    </Label>
                                    {selectedUsers.length > 0 && (
                                        <Badge variant="secondary" className="h-5 px-1.5 text-[11px] font-medium">
                                            {selectedUsers.length} kişi
                                        </Badge>
                                    )}
                                </div>
                                <Popover open={openCombobox} onOpenChange={setOpenCombobox}>
                                    <PopoverTrigger asChild>
                                        <Button
                                            type="button"
                                            variant="outline"
                                            className="h-auto min-h-[42px] w-full justify-between gap-2 bg-slate-50/60 px-3 py-2 text-left font-normal hover:bg-slate-50 dark:bg-background"
                                        >
                                            <div className="flex flex-1 flex-wrap items-center gap-1.5">
                                                {selectedUsers.length > 0 ? selectedUsers.map(user => (
                                                    <Badge
                                                        key={user.id}
                                                        variant="secondary"
                                                        className="rounded-md px-2 py-0.5 text-xs font-normal"
                                                    >
                                                        {user.name}
                                                        <div
                                                            role="button"
                                                            tabIndex={0}
                                                            className="ml-1 rounded-full outline-none ring-offset-background focus:ring-2 focus:ring-ring focus:ring-offset-2"
                                                            onMouseDown={(e) => {
                                                                e.preventDefault();
                                                                e.stopPropagation();
                                                            }}
                                                            onClick={(e) => {
                                                                e.preventDefault();
                                                                e.stopPropagation();
                                                                toggleUserSelection(user.id);
                                                            }}
                                                        >
                                                            <X className="h-3 w-3 text-muted-foreground hover:text-foreground" />
                                                        </div>
                                                    </Badge>
                                                )) : <span className="text-sm text-muted-foreground">Kullanıcı seçin...</span>}
                                            </div>
                                            <ChevronDown className="h-4 w-4 shrink-0 text-muted-foreground" />
                                        </Button>
                                    </PopoverTrigger>
                                    <PopoverContent className="w-[300px] max-w-[calc(100vw-2rem)] p-0" align="start">
                                        <Command shouldFilter={false}>
                                            <CommandInput placeholder="Kullanıcı ara..." value={userSearch} onValueChange={setUserSearch} />
                                            <CommandList>
                                                <CommandEmpty>Kullanıcı bulunamadı.</CommandEmpty>
                                                <CommandGroup>
                                                    {filteredUsers.map((user) => {
                                                        const isSelected = assigneeIds.includes(user.id);
                                                        return (
                                                            <CommandItem key={user.id} value={user.id} onSelect={() => toggleUserSelection(user.id)} className="min-h-10 cursor-pointer" disabled={saving || groupSaving}>
                                                                <div className={cn("mr-2 flex h-4 w-4 items-center justify-center rounded-sm border border-primary", isSelected ? "bg-primary text-primary-foreground" : "opacity-50 [&_svg]:invisible")}>
                                                                    <Check className="h-4 w-4" />
                                                                </div>
                                                                <span>{user.name}</span>
                                                            </CommandItem>
                                                        );
                                                    })}
                                                </CommandGroup>
                                            </CommandList>
                                        </Command>
                                    </PopoverContent>
                                </Popover>
                            </div>

                            {!task && (
                                <div className="space-y-2 border-t border-slate-100 pt-3.5 dark:border-border">
                                    <div className="flex items-center justify-between gap-2">
                                        <Label htmlFor="task-cc" className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                                            <UserPlus className="h-3.5 w-3.5 text-sky-600 dark:text-sky-400" />
                                            CC · Bilgi
                                        </Label>
                                        {selectedCcUsers.length > 0 && (
                                            <Badge variant="outline" className="h-5 border-sky-200 bg-sky-50 px-1.5 text-[11px] font-medium text-sky-700 dark:border-sky-800 dark:bg-sky-950/50 dark:text-sky-300">
                                                {selectedCcUsers.length} kişi
                                            </Badge>
                                        )}
                                    </div>
                                    <Popover open={ccOpen} onOpenChange={open => { setCcOpen(open); if (!open) setCcSearch(""); }}>
                                        <PopoverTrigger asChild>
                                            <Button
                                                id="task-cc"
                                                type="button"
                                                variant="outline"
                                                role="combobox"
                                                aria-expanded={ccOpen}
                                                disabled={saving}
                                                className="h-10 w-full justify-between bg-slate-50/60 px-3 text-left text-sm font-normal hover:bg-slate-50 dark:bg-background"
                                            >
                                                <span className={cn("truncate", !selectedCcUsers.length && "text-muted-foreground")}>
                                                    {selectedCcUsers.length > 0 ? `${selectedCcUsers.length} bilgi kişisi seçildi` : "Bilgi verilecek kişileri seçin..."}
                                                </span>
                                                <ChevronDown className="h-4 w-4 shrink-0 text-muted-foreground" />
                                            </Button>
                                        </PopoverTrigger>
                                        <PopoverContent className="w-[300px] max-w-[calc(100vw-2rem)] p-0" align="start">
                                            <Command shouldFilter={false}>
                                                <CommandInput placeholder="Kullanıcı ara..." value={ccSearch} onValueChange={setCcSearch} />
                                                <CommandList>
                                                    <CommandEmpty>Kullanıcı bulunamadı.</CommandEmpty>
                                                    <CommandGroup>
                                                        {filterTaskUsers(ccCandidates, ccSearch).map(user => (
                                                            <CommandItem key={user.id} value={user.id} onSelect={() => toggleCc(user.id)} className="min-h-10 cursor-pointer" disabled={saving}>
                                                                <div className={cn("mr-2 flex h-4 w-4 items-center justify-center rounded-sm border border-primary", ccIds.includes(user.id) ? "bg-primary text-primary-foreground" : "opacity-50 [&_svg]:invisible")}>
                                                                    <Check className="h-4 w-4" />
                                                                </div>
                                                                {user.name}
                                                            </CommandItem>
                                                        ))}
                                                    </CommandGroup>
                                                </CommandList>
                                            </Command>
                                        </PopoverContent>
                                    </Popover>
                                    {selectedCcUsers.length > 0 && (
                                        <div className="flex flex-wrap gap-1.5 pt-0.5">
                                            {selectedCcUsers.map(user => (
                                                <Button
                                                    key={user.id}
                                                    type="button"
                                                    size="sm"
                                                    variant="outline"
                                                    disabled={saving}
                                                    className="h-7 rounded-full border-sky-200 bg-sky-50 px-2.5 text-xs text-sky-800 hover:bg-sky-100 dark:border-sky-800 dark:bg-sky-950/40 dark:text-sky-200"
                                                    onClick={() => toggleCc(user.id)}
                                                    aria-label={`${user.name} kişisini bilgi listesinden çıkar`}
                                                >
                                                    {user.name}
                                                    <X className="ml-1 h-3 w-3 opacity-70" />
                                                </Button>
                                            ))}
                                        </div>
                                    )}
                                </div>
                            )}
                        </div>

                        {hasPermission('manage_task_groups') && (
                            <div className="min-w-0 space-y-2.5 rounded-xl border border-slate-200/70 bg-slate-50/70 p-3 dark:border-border dark:bg-muted/25 sm:col-span-5">
                                <div className="flex items-center justify-between gap-2">
                                    <Label className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">Atama Gruplarım</Label>
                                    {assigneeIds.length > 0 && (
                                        <Button
                                            type="button"
                                            variant="ghost"
                                            size="sm"
                                            className="h-6 px-2 text-[11px] text-muted-foreground hover:text-foreground"
                                            disabled={saving || groupSaving}
                                            onClick={() => { setAssigneeIds([]); setEditingGroupId(null); setGroupName(""); }}
                                        >
                                            Temizle
                                        </Button>
                                    )}
                                </div>
                                <div className="grid grid-cols-2 gap-1 rounded-lg bg-slate-200/60 p-0.5 dark:bg-muted">
                                    <Button type="button" size="sm" className={cn("h-7 text-xs", !editingGroups && "bg-white shadow-sm hover:bg-white dark:bg-background")} variant="ghost" onClick={() => setEditingGroups(false)}>Gruplarım</Button>
                                    <Button type="button" size="sm" className={cn("h-7 text-xs", editingGroups && "bg-white shadow-sm hover:bg-white dark:bg-background")} variant="ghost" onClick={() => setEditingGroups(true)}>Düzenle</Button>
                                </div>
                                <div className="max-h-40 space-y-1 overflow-y-auto pr-0.5">
                                    {!groups.length && <p className="py-3 text-center text-xs text-muted-foreground">Kayıtlı grup yok.</p>}
                                    {groups.map(group => (
                                        <div key={group.id} className="flex items-center rounded-lg border border-slate-200/80 bg-white transition-colors hover:border-primary/40 dark:border-border dark:bg-background">
                                            <Button
                                                type="button"
                                                size="sm"
                                                variant="ghost"
                                                className="h-8 min-w-0 flex-1 justify-between gap-2 px-2.5 text-xs"
                                                disabled={saving || groupSaving}
                                                onClick={() => setAssigneeIds(previous => applyTaskGroup(previous, group.memberIds, assignableUsers.map(user => user.id)))}
                                            >
                                                <span className="min-w-0 truncate">{group.name}</span>
                                                <Badge variant="secondary" className="h-4 shrink-0 px-1.5 text-[10px]">
                                                    {group.memberIds.filter(id => assignableUsers.some(user => user.id === id)).length}
                                                </Badge>
                                            </Button>
                                            {editingGroups && (
                                                <>
                                                    <Button type="button" size="icon" variant="ghost" className="h-7 w-7 shrink-0" aria-label={group.name + " grubunu düzenle"} disabled={saving || groupSaving} onClick={() => { setGroupName(group.name); setEditingGroupId(group.id); setAssigneeIds(group.memberIds.filter(id => assignableUsers.some(user => user.id === id))); }}>
                                                        <Settings className="h-3.5 w-3.5" />
                                                    </Button>
                                                    <Button type="button" size="icon" variant="ghost" className="h-7 w-7 shrink-0 text-destructive" aria-label={group.name + " grubunu sil"} disabled={saving || groupSaving} onClick={() => void persistGroup(group.id)}>
                                                        <X className="h-3.5 w-3.5" />
                                                    </Button>
                                                </>
                                            )}
                                        </div>
                                    ))}
                                </div>
                                {editingGroups && (
                                    <div className="space-y-1.5 border-t pt-2">
                                        <Input aria-label="Atama grubu adı" className="h-8 bg-white text-xs dark:bg-background" placeholder="Grup adı · Örn. Kalite Kontrol" maxLength={60} value={groupName} disabled={saving || groupSaving} onChange={event => setGroupName(event.target.value)} />
                                        <div className="flex gap-1.5">
                                            <Button type="button" size="sm" variant="outline" className="h-8 flex-1 bg-white text-xs dark:bg-background" disabled={saving || groupSaving || !groupName.trim() || !assigneeIds.length} onClick={() => void persistGroup()}>
                                                {groupSaving ? "Kaydediliyor…" : editingGroupId ? "Güncelle" : "Grup Kaydet"}
                                            </Button>
                                            {editingGroupId && (
                                                <Button type="button" size="sm" variant="ghost" className="h-8 px-2 text-xs" disabled={groupSaving} onClick={() => { setEditingGroupId(null); setGroupName(""); }}>
                                                    Vazgeç
                                                </Button>
                                            )}
                                        </div>
                                    </div>
                                )}
                            </div>
                        )}
                    </section>

                    {/* Ek İçerikler: Yapılacaklar, Dosyalar, Anket */}
                    {!task && hasPermission('manage_task_checklist') && (
                        <section className="space-y-3 rounded-xl border border-slate-200/80 bg-white p-4 shadow-sm dark:border-border dark:bg-card" aria-label="Yeni görev yapılacakları">
                            <div className="flex items-center justify-between gap-2 border-b border-slate-100 pb-2.5 dark:border-border">
                                <div className="flex items-center gap-2">
                                    <ListChecks className="h-4 w-4 text-blue-600 dark:text-blue-400" />
                                    <span className="text-sm font-semibold text-foreground">Yapılacaklar</span>
                                </div>
                                <span className="text-xs font-medium text-muted-foreground">
                                    {draftChecklist.length > 0 ? `${draftChecklist.length} madde` : "Henüz madde yok"}
                                </span>
                            </div>
                            <div className="flex gap-2">
                                <Input
                                    aria-label="Yeni yapılacak madde"
                                    className="h-9 bg-slate-50/70 text-sm focus-visible:bg-white dark:bg-background"
                                    placeholder="Yapılacak madde yazıp Enter'a basın..."
                                    maxLength={300}
                                    value={checklistText}
                                    disabled={saving}
                                    onChange={event => setChecklistText(event.target.value)}
                                    onKeyDown={event => {
                                        if (event.key === 'Enter' && checklistText.trim() && draftChecklist.length < 100) {
                                            event.preventDefault();
                                            setDraftChecklist(previous => [...previous, { id: crypto.randomUUID(), text: checklistText.trim() }]);
                                            setChecklistText('');
                                        }
                                    }}
                                />
                                <Button
                                    type="button"
                                    size="sm"
                                    className="h-9 shrink-0 gap-1.5 px-3.5"
                                    disabled={saving || !checklistText.trim() || draftChecklist.length >= 100}
                                    onClick={() => {
                                        setDraftChecklist(previous => [...previous, { id: crypto.randomUUID(), text: checklistText.trim() }]);
                                        setChecklistText('');
                                    }}
                                >
                                    <PlusCircle className="h-3.5 w-3.5" />
                                    Ekle
                                </Button>
                            </div>
                            {draftChecklist.length > 0 && (
                                <ul className="max-h-52 divide-y divide-slate-100 overflow-y-auto rounded-lg border border-slate-100 bg-slate-50/40 dark:divide-border dark:border-border dark:bg-muted/20">
                                    {draftChecklist.map(item => (
                                        <li key={item.id} className="group flex items-center gap-3 px-3 py-2.5 transition-colors hover:bg-white dark:hover:bg-background/80">
                                            <span
                                                aria-hidden="true"
                                                className="h-4 w-4 shrink-0 rounded-[4px] border-2 border-slate-300 bg-white dark:border-slate-600 dark:bg-background"
                                            />
                                            <span className="min-w-0 flex-1 break-words text-sm text-foreground">{item.text}</span>
                                            <Button
                                                type="button"
                                                size="icon"
                                                variant="ghost"
                                                className="h-7 w-7 shrink-0 text-slate-400 hover:bg-rose-50 hover:text-rose-600 dark:hover:bg-rose-950/40"
                                                disabled={saving}
                                                aria-label={`${item.text} maddesini kaldır`}
                                                onClick={() => setDraftChecklist(previous => previous.filter(row => row.id !== item.id))}
                                            >
                                                <Trash2 className="h-3.5 w-3.5" />
                                            </Button>
                                        </li>
                                    ))}
                                </ul>
                            )}
                        </section>
                    )}

                    {canManageAttachments && (
                        <section className="space-y-2.5 rounded-xl border border-slate-200/80 bg-white p-4 shadow-sm dark:border-border dark:bg-card">
                            <div className="flex items-center justify-between gap-2">
                                <Label htmlFor="task-files" className="flex items-center gap-2 text-sm font-semibold text-foreground">
                                    <Paperclip className="h-4 w-4 text-blue-600 dark:text-blue-400" />
                                    {task ? 'Başlangıç Dosyaları ve Görseller' : 'Dosyalar ve Görseller'}
                                </Label>
                                <span className="text-xs text-muted-foreground">{existingAttachments.length + files.length}/10 · Maks. 20 MB</span>
                            </div>
                            <Input
                                id="task-files"
                                type="file"
                                multiple
                                accept={TASK_FILE_ACCEPT}
                                disabled={saving || existingAttachments.length + files.length >= 10}
                                className="h-10 cursor-pointer bg-slate-50/70 text-xs file:mr-3 file:rounded-md file:border-0 file:bg-primary/10 file:px-2.5 file:py-1 file:text-xs file:font-medium file:text-primary hover:file:bg-primary/20 dark:bg-background"
                                onChange={event => {
                                    try {
                                        const selected = Array.from(event.target.files || []);
                                        selected.forEach(taskFileType);
                                        if (existingAttachments.length + files.length + selected.length > 10) throw Error('En fazla 10 dosya eklenebilir.');
                                        setFiles(previous => [...previous, ...selected.map(file => ({ file, description: '' }))]);
                                    } catch (error) {
                                        toast({ title: 'Dosya eklenemedi', description: error instanceof Error ? error.message : '', variant: 'destructive' });
                                    }
                                    event.target.value = '';
                                }}
                            />
                            {(existingAttachments.length > 0 || files.length > 0) && (
                                <div className="grid grid-cols-1 gap-2.5 pt-1 sm:grid-cols-2 lg:grid-cols-3">
                                    {existingAttachments.map((att) => (
                                        <div key={att.id} className="min-w-0 space-y-2 rounded-lg border border-blue-200/70 bg-blue-50/30 p-2.5 dark:border-blue-900/50 dark:bg-blue-950/20">
                                            <div className="flex min-w-0 items-center gap-1 text-xs font-medium">
                                                <a href={att.url} target="_blank" rel="noopener noreferrer" className="min-w-0 flex-1 truncate text-foreground hover:text-primary hover:underline" title={att.name}>
                                                    {att.name}
                                                </a>
                                                <label className="inline-flex h-6 cursor-pointer items-center rounded px-1.5 text-[11px] font-medium text-blue-600 hover:bg-blue-100/70 dark:text-blue-400 dark:hover:bg-blue-900/40" title="Dosyayı değiştir">
                                                    Değiştir
                                                    <input
                                                        type="file"
                                                        accept={TASK_FILE_ACCEPT}
                                                        disabled={saving}
                                                        className="sr-only"
                                                        onChange={event => {
                                                            try {
                                                                const replacement = event.target.files?.[0];
                                                                if (!replacement) return;
                                                                taskFileType(replacement);
                                                                setRemovedAttachments(prev => [...prev, att]);
                                                                setExistingAttachments(prev => prev.filter(item => item.id !== att.id));
                                                                setFiles(prev => [...prev, { file: replacement, description: att.description || '' }]);
                                                            } catch (error) {
                                                                toast({ title: 'Dosya değiştirilemedi', description: error instanceof Error ? error.message : '', variant: 'destructive' });
                                                            }
                                                            event.target.value = '';
                                                        }}
                                                    />
                                                </label>
                                                <Button
                                                    type="button"
                                                    size="icon"
                                                    className="h-6 w-6 shrink-0 text-slate-400 hover:text-rose-600"
                                                    variant="ghost"
                                                    aria-label={`${att.name} kaldır`}
                                                    disabled={saving}
                                                    onClick={() => {
                                                        setRemovedAttachments(prev => [...prev, att]);
                                                        setExistingAttachments(prev => prev.filter(item => item.id !== att.id));
                                                    }}
                                                >
                                                    <Trash2 className="h-3.5 w-3.5" />
                                                </Button>
                                            </div>
                                            <Textarea
                                                rows={2}
                                                className="bg-white text-xs dark:bg-background"
                                                maxLength={TASK_ATTACHMENT_DESCRIPTION_LIMIT}
                                                value={att.description || ''}
                                                disabled={saving}
                                                aria-label={`${att.name} açıklaması`}
                                                placeholder="Dosya açıklaması (opsiyonel)"
                                                onChange={event => setExistingAttachments(prev => prev.map(item => item.id === att.id ? { ...item, description: event.target.value } : item))}
                                            />
                                        </div>
                                    ))}
                                    {files.map(({ file, description }, index) => (
                                        <div key={`${file.name}-${index}`} className="min-w-0 space-y-2 rounded-lg border border-slate-200/80 bg-slate-50/50 p-2.5 dark:border-border dark:bg-muted/20">
                                            <div className="flex min-w-0 items-center gap-1.5 text-xs font-medium">
                                                <span className="min-w-0 flex-1 truncate" title={file.name}>{file.name}</span>
                                                <Button type="button" size="icon" className="h-6 w-6 shrink-0 text-slate-400 hover:text-rose-600" variant="ghost" aria-label={`${file.name} kaldır`} disabled={saving} onClick={() => setFiles(previous => previous.filter((_, i) => i !== index))}>
                                                    <Trash2 className="h-3.5 w-3.5" />
                                                </Button>
                                            </div>
                                            <Textarea
                                                rows={2}
                                                className="bg-white text-xs dark:bg-background"
                                                maxLength={TASK_ATTACHMENT_DESCRIPTION_LIMIT}
                                                value={description}
                                                disabled={saving}
                                                aria-label={`${file.name} açıklaması`}
                                                placeholder="Dosya açıklaması (opsiyonel)"
                                                onChange={event => setFiles(previous => previous.map((item, i) => i === index ? { ...item, description: event.target.value } : item))}
                                            />
                                        </div>
                                    ))}
                                </div>
                            )}
                        </section>
                    )}

                    {!task && hasPermission('manage_task_polls') && (
                        <section className="space-y-3 rounded-xl border border-slate-200/80 bg-white p-4 shadow-sm dark:border-border dark:bg-card" aria-label="Yeni görev anketi">
                            <label className="flex cursor-pointer items-center justify-between gap-2 text-sm font-semibold text-foreground">
                                <span className="flex items-center gap-2">
                                    <BarChart2 className="h-4 w-4 text-blue-600 dark:text-blue-400" />
                                    <span>Anket ekle</span>
                                </span>
                                <input type="checkbox" className="size-4 accent-primary" checked={pollEnabled} disabled={saving} onChange={e => setPollEnabled(e.target.checked)} />
                            </label>
                            {pollEnabled && (
                                <div className="space-y-2 border-t border-slate-100 pt-3 dark:border-border">
                                    <Input aria-label="Yeni görev anket sorusu" className="h-9 bg-slate-50/70 text-sm focus-visible:bg-white dark:bg-background" placeholder="Anket sorusu" maxLength={300} value={pollQuestion} disabled={saving} onChange={e => setPollQuestion(e.target.value)} />
                                    <div className="space-y-1.5">
                                        {pollOptions.map((option, index) => (
                                            <div key={index} className="flex gap-1.5">
                                                <Input aria-label={`Anket seçeneği ${index + 1}`} className="h-9 bg-slate-50/70 text-sm focus-visible:bg-white dark:bg-background" placeholder={`Seçenek ${index + 1}`} maxLength={150} value={option} disabled={saving} onChange={e => setPollOptions(old => old.map((v, i) => i === index ? e.target.value : v))} />
                                                {pollOptions.length > 2 && (
                                                    <Button type="button" size="icon" variant="ghost" className="h-9 w-9 shrink-0 text-slate-400 hover:text-rose-600" disabled={saving} aria-label={`Seçenek ${index + 1} kaldır`} onClick={() => setPollOptions(old => old.filter((_, i) => i !== index))}>
                                                        <Trash2 className="size-4" />
                                                    </Button>
                                                )}
                                            </div>
                                        ))}
                                    </div>
                                    {pollOptions.length < 10 && (
                                        <Button type="button" size="sm" variant="outline" disabled={saving} onClick={() => setPollOptions(old => [...old, ''])}>
                                            + Seçenek ekle
                                        </Button>
                                    )}
                                </div>
                            )}
                        </section>
                    )}

                    {task && hasPermission('manage_task_polls') && task.creatorId === currentUser.id && (
                        <div className="rounded-xl border border-slate-200/80 bg-white p-4 shadow-sm dark:border-border dark:bg-card">
                            <TaskPolls key={`edit-polls-${task.id}`} task={task} editing />
                        </div>
                    )}
                </div>

                <DialogFooter className="shrink-0 flex-row items-center justify-end gap-2 border-t bg-white px-5 py-3.5 dark:bg-card sm:px-6">
                    <Button type="button" variant="outline" disabled={saving || groupSaving} onClick={() => setOpen(false)}>İptal</Button>
                    <Button type="button" onClick={() => void handleSubmit()} disabled={saving || groupSaving || !title.trim()}>
                        {saving && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                        {saving ? "Kaydediliyor…" : task ? "Değişiklikleri Kaydet" : "Görevi Oluştur"}
                    </Button>
                </DialogFooter>
            </DialogContent>
        </Dialog>
    );
}

type TaskDetailDialogProps = {
    isOpen: boolean;
    onOpenChange: (isOpen: boolean) => void;
    task: Task | null;
    currentUser: User;
    onDelete: (task: Task) => void;
    canDelete: boolean;
    onEdit: (task: Task) => void;
};

function TaskDetailDialog({ isOpen, onOpenChange, task, currentUser, onDelete, canDelete, onEdit }: TaskDetailDialogProps) {
    const { hasPermission, users } = useStore();
    if (!task) return null;

    const ccOnly = isTaskCcOnly(task, currentUser.id);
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
                        {ccOnly && <Badge variant="secondary" className="bg-sky-100 text-sky-900">Bilgi · CC</Badge>}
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
                        {!ccOnly && <TaskPolls key={`polls-${task.id}`} task={task} />}
                        <TaskFileLibrary key={task.id} task={task} />
                    </div>
                    <div className={detailStyles.discussion}>
                        <TaskComments key={task.id} task={task} active={isOpen} />
                    </div>
                </div>
                <TaskActivityLog taskId={task.id} />
                <DialogFooter className="flex-wrap gap-2 border-t pt-3">
                    {canEditTask(task, currentUser.id, hasPermission('edit_own_tasks')) && <Button variant="outline" size="sm" onClick={() => onEdit(task)}>Görevi Düzenle</Button>}
                    {canDelete && <Button variant="destructive" size="sm" onClick={() => onDelete(task)}><Trash2 className="mr-2 h-4 w-4" /> Görevi Sil</Button>}
                    <Button variant="outline" size="sm" onClick={() => onOpenChange(false)}>Kapat</Button>
                </DialogFooter>
            </DialogContent>
        </Dialog>
    );
}
