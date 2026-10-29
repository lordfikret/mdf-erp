
"use client";

import * as React from "react";
import { filterTaskUsers, saveTaskGroup, applyTaskGroup } from "@/lib/task-editor";
import { TaskAttachments } from "@/components/task-attachments";
import { TaskChecklist } from "@/components/task-checklist";
import { TaskStatusSelect } from "@/components/task-status-select";
import { taskChecklistProgress } from "@/lib/task-checklist";
import { taskDayKey, taskIsOverdue, taskMatchesSearch, TASK_STATUS_LABELS } from "@/lib/task-presentation";
import { useStore, type Task, type User } from "@/lib/store";
import { Button } from "@/components/ui/button";
import { 
  PlusCircle, 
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
  Check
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

const TaskCard = ({ task, onCardClick }: { task: Task, onCardClick: () => void }) => {
  const { hasPermission } = useStore();
  const canManage = hasPermission('manage_tasks');
  const { attributes, listeners, setNodeRef, transform, transition } = useSortable({ id: task.id, disabled: !canManage, data: { status: task.status } });
  const progress = taskChecklistProgress(task);
  const overdue = taskIsOverdue(task);
  return <article ref={setNodeRef} style={{ transform: CSS.Transform.toString(transform), transition }} className={cn("group min-w-0 rounded-xl border bg-card p-3 shadow-sm transition-shadow hover:shadow-md", overdue && "border-red-200 dark:border-red-900")}>
    <div className="mb-2 flex items-center justify-between gap-2"><span className={cn("rounded-md px-2 py-1 text-[11px] font-semibold", task.priority === 'Yüksek' ? 'bg-red-50 text-red-700 dark:bg-red-950 dark:text-red-300' : task.priority === 'Orta' ? 'bg-amber-50 text-amber-700 dark:bg-amber-950 dark:text-amber-300' : 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300')}>{task.priority} öncelik</span>{canManage && <button type="button" {...attributes} {...listeners} className="touch-none rounded p-1.5 text-muted-foreground hover:bg-muted focus-visible:ring-2 focus-visible:ring-primary cursor-grab" aria-label={task.title + ' görevini taşı'} onClick={event => event.stopPropagation()}><GripVertical className="h-4 w-4" /></button>}</div>
    <button type="button" onClick={onCardClick} className="w-full rounded text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"><h3 className={cn("break-words text-sm font-semibold leading-6", task.status === 'Done' && "text-muted-foreground line-through")}>{task.title}</h3>{task.description && <p className="mt-1 line-clamp-2 text-xs leading-5 text-muted-foreground">{task.description}</p>}</button>
    {!!progress.total && <div className="mt-3 space-y-1.5"><div className="flex justify-between text-xs text-muted-foreground"><span>Yapılacaklar</span><span>{progress.completed}/{progress.total}</span></div><div className="h-1.5 overflow-hidden rounded-full bg-muted"><div className="h-full rounded-full bg-emerald-500" style={{ width: progress.percent + '%' }} /></div></div>}
    <div className="my-3 flex flex-wrap items-center justify-between gap-2"><span className={cn("flex items-center gap-1 text-xs", overdue ? "font-semibold text-red-600" : "text-muted-foreground")}><Clock className="h-3.5 w-3.5" />{task.dueDate && taskDayKey(task.dueDate) ? format(new Date(taskDayKey(task.dueDate) + 'T12:00:00'), 'd MMM', { locale: tr }) : 'Tarihsiz'}{overdue && ' · Gecikti'}</span><div className="flex items-center gap-2 text-xs text-muted-foreground">{!!task.comments?.length && <span title="Yorum">{task.comments.length} yorum</span>}{!!task.attachments?.length && <span>{task.attachments.length} görsel</span>}</div></div>
    {!!task.assigneeNames?.length && <div className="mb-3 flex items-center gap-2"><div className="flex -space-x-2">{task.assigneeNames.slice(0,3).map((name,index) => <Avatar key={index} className="h-6 w-6 border-2 border-background"><AvatarImage src={task.assigneeAvatars?.[index]} /><AvatarFallback className="text-[9px]">{name?.slice(0,1)}</AvatarFallback></Avatar>)}</div><span className="min-w-0 truncate text-[11px] text-muted-foreground">{task.assigneeNames.join(', ')}</span></div>}
    <TaskStatusSelect task={task} />
  </article>;
};

const TaskColumn = ({ id, title, tasks, onCardClick }: { id: ColumnId, title: string, tasks: Task[], onCardClick: (task: Task) => void }) => {
  const { setNodeRef, isOver } = useDroppable({ id });
  const colors: Record<ColumnId,string> = { 'Yapılacak': 'bg-slate-400', 'Devam Ediyor': 'bg-blue-500', 'İncelemede': 'bg-amber-500', 'Tamamlandı': 'bg-emerald-500' };
  return <section ref={setNodeRef} className={cn("min-w-0 rounded-2xl border bg-muted/35 p-3 transition-colors", isOver && "border-primary bg-primary/5")} aria-label={title}>
    <header className="mb-3 flex items-center justify-between gap-2 px-1 py-1"><h2 className="flex items-center gap-2 text-sm font-semibold"><span className={cn('h-2 w-2 rounded-full',colors[id])} />{title}</h2><span className="rounded-md border bg-background px-2 py-0.5 text-xs font-semibold tabular-nums">{tasks.length}</span></header>
    <SortableContext items={tasks.map(task => task.id)} strategy={verticalListSortingStrategy}><div className="min-h-32 space-y-3">{tasks.map(task => <TaskCard key={task.id} task={task} onCardClick={() => onCardClick(task)} />)}{!tasks.length && <div className="rounded-xl border border-dashed p-6 text-center text-xs text-muted-foreground">Bu aşamada görev yok.</div>}</div></SortableContext>
  </section>;
};


export default function TasksPage() {
  const { tasks, fetchTasks, fetchUsers, addTask, updateTask, updateTaskStatus, deleteTask, addComment, dataLoaded, users, currentUser, hasPermission } = useStore();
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
  const [view, setView] = React.useState<'board' | 'list'>('board');
  const [focus, setFocus] = React.useState<'all' | 'today' | 'overdue'>('all');
  const deepLinkHandled = React.useRef(false);
  
  const [isDeleteDialogOpen, setDeleteDialogOpen] = React.useState(false);
  const [taskToDelete, setTaskToDelete] = React.useState<Task | null>(null);

  const canManageTasks = hasPermission('manage_tasks');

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
    if (!canManageTasks) {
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
    const thirtyDaysAgo = new Date();
    thirtyDaysAgo.setDate(thirtyDaysAgo.getDate() - 30);

    const filtered = tasks.filter(task => {
        const matchesSearch = taskMatchesSearch(task, searchTerm);

        const matchesPriority = priorityFilter === "Tümü" || task.priority === priorityFilter;

        if (!matchesSearch || !matchesPriority) return false;
        if (focus === 'today' && (!task.dueDate || taskDayKey(task.dueDate) !== taskDayKey())) return false;
        if (focus === 'overdue' && !taskIsOverdue(task)) return false;

        if (task.status === 'Done' && !showArchived) {
            return task.completedAt && new Date(task.completedAt) > thirtyDaysAgo;
        }
        return true;
    });

    const priorityOrder: Record<Task['priority'], number> = { Yüksek: 0, Orta: 1, Düşük: 2 };
    return [...filtered].sort((a, b) => {
      if (sortBy === "dueDate") {
        return (a.dueDate ? new Date(a.dueDate).getTime() : Number.MAX_SAFE_INTEGER) -
          (b.dueDate ? new Date(b.dueDate).getTime() : Number.MAX_SAFE_INTEGER);
      }
      if (sortBy === "priority") return priorityOrder[a.priority] - priorityOrder[b.priority];
      return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
    });
  }, [tasks, showArchived, searchTerm, priorityFilter, sortBy, focus]);

  React.useEffect(() => {
    if (!dataLoaded.tasks || !dataLoaded.users || deepLinkHandled.current) return;
    const params = new URLSearchParams(window.location.search);
    const target = tasks.find(task => task.id === params.get('task'));
    deepLinkHandled.current = true;
    if (canManageTasks && (params.get('new') === '1' || (target && params.get('edit') === '1'))) { setEditingTask(target || null); setNewTaskDialogOpen(true); }
    else if (target) { setSelectedTask(target); setTaskDetailOpen(true); }
  }, [tasks, dataLoaded.tasks, dataLoaded.users, canManageTasks]);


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
    <div className="min-w-0 space-y-4 pb-8">
      <header className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between"><h1 className="flex items-center gap-2 text-2xl font-bold"><CheckCircle2 className="h-6 w-6 text-primary" />Görevlerim</h1><div className="flex gap-2"><Button asChild variant="outline"><Link href="/tasks/calendar"><LucideCalendar className="mr-2 h-4 w-4" />Takvimim</Link></Button>{canManageTasks && <Button onClick={() => { setEditingTask(null); setNewTaskDialogOpen(true); }}><PlusCircle className="mr-2 h-4 w-4" />Yeni Görev</Button>}</div></header>
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">{[
        ['Açık Görev', tasks.filter(task => task.status !== 'Done').length, 'text-blue-600'],
        ['Bugün', tasks.filter(task => task.dueDate && taskDayKey(task.dueDate) === taskDayKey() && task.status !== 'Done').length, 'text-amber-600'],
        ['Geciken', tasks.filter(task => taskIsOverdue(task)).length, 'text-red-600'],
        ['Tamamlanan', tasks.filter(task => task.status === 'Done').length, 'text-emerald-600'],
      ].map(([label,value,color]) => <div key={label} className="rounded-xl border bg-card p-4"><div className="text-xs font-medium text-muted-foreground">{label}</div><div className={cn('mt-1 text-2xl font-bold tabular-nums',color)}>{value}</div></div>)}</div>
      <div className="space-y-3 rounded-xl border bg-card p-3">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center"><div className="relative min-w-0 flex-1"><Search className="absolute left-3 top-3 h-4 w-4 text-muted-foreground" /><Input className="pl-9" aria-label="Görevlerde ara" placeholder="Görev, kişi veya yapılacak madde ara…" value={searchTerm} onChange={event => setSearchTerm(event.target.value)} /></div><div className="flex rounded-lg bg-muted p-1"><Button size="sm" variant={view === 'board' ? 'default' : 'ghost'} aria-pressed={view === 'board'} onClick={() => setView('board')}><Kanban className="mr-2 h-4 w-4" />Pano</Button><Button size="sm" variant={view === 'list' ? 'default' : 'ghost'} aria-pressed={view === 'list'} onClick={() => setView('list')}><List className="mr-2 h-4 w-4" />Liste</Button></div></div>
        <div className="flex flex-wrap items-center gap-2">{([['all','Tüm Görevler'],['today','Bugün'],['overdue','Gecikenler']] as const).map(([value,label]) => <Button key={value} size="sm" variant={focus === value ? 'secondary' : 'ghost'} aria-pressed={focus === value} onClick={() => setFocus(value)}>{label}</Button>)}<Select value={priorityFilter} onValueChange={value => setPriorityFilter(value as typeof priorityFilter)}><SelectTrigger className="h-9 w-40" aria-label="Öncelik filtresi"><SelectValue /></SelectTrigger><SelectContent>{(['Tümü','Yüksek','Orta','Düşük'] as const).map(value => <SelectItem key={value} value={value}>{value === 'Tümü' ? 'Tüm öncelikler' : value}</SelectItem>)}</SelectContent></Select><Select value={sortBy} onValueChange={value => setSortBy(value as typeof sortBy)}><SelectTrigger className="h-9 w-48" aria-label="Görev sıralaması"><SelectValue /></SelectTrigger><SelectContent><SelectItem value="createdAt">En yeni görevler</SelectItem><SelectItem value="dueDate">Son teslim tarihi</SelectItem><SelectItem value="priority">Öncelik</SelectItem></SelectContent></Select><label className="flex cursor-pointer items-center gap-2 px-2 text-xs text-muted-foreground"><input type="checkbox" checked={showArchived} onChange={event => setShowArchived(event.target.checked)} />Eski tamamlananlar</label><span className="ml-auto text-xs text-muted-foreground">{filteredTasks.length} görev</span></div>
      </div>
      {view === 'board' ? <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={handleDragEnd}><div className="grid items-start gap-4 md:grid-cols-2 xl:grid-cols-4">{Object.entries(columns).map(([id,tasks]) => <TaskColumn key={id} id={id as ColumnId} title={id} tasks={tasks} onCardClick={handleCardClick} />)}</div></DndContext>
      : <div className="overflow-hidden rounded-xl border bg-card">{filteredTasks.map(task => { const progress = taskChecklistProgress(task); return <div key={task.id} className="flex flex-col gap-3 border-b p-4 last:border-0 sm:flex-row sm:items-center"><button className="min-w-0 flex-1 text-left" onClick={() => handleCardClick(task)}><span className="block break-words text-sm font-semibold">{task.title}</span><span className="mt-1 block text-xs text-muted-foreground">{task.assigneeNames?.join(', ') || 'Atama yok'}{progress.total ? ' · Yapılacaklar ' + progress.completed + '/' + progress.total : ''}</span></button><span className={cn('text-xs',taskIsOverdue(task) ? 'font-semibold text-red-600' : 'text-muted-foreground')}>{task.dueDate && taskDayKey(task.dueDate) ? format(new Date(taskDayKey(task.dueDate) + 'T12:00:00'),'dd.MM.yyyy') : 'Tarihsiz'}</span><Badge variant="outline">{task.priority}</Badge><div className="min-w-36"><TaskStatusSelect task={task} />{!canManageTasks && <span className="text-xs">{TASK_STATUS_LABELS[task.status]}</span>}</div></div>; })}{!filteredTasks.length && <p className="p-8 text-center text-sm text-muted-foreground">Filtrelere uygun görev bulunamadı.</p>}</div>}
      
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
        canAssignToAnyone={canManageTasks}
      />
      
      <TaskDetailDialog 
        task={selectedTask}
        isOpen={isTaskDetailOpen}
        onOpenChange={setTaskDetailOpen}
        onAddComment={addComment}
        currentUser={currentUser!}
        onDelete={handleDeleteClick}
        canDelete={canManageTasks}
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
    onSave: (data: Omit<Task, 'id' | 'createdAt' | 'creatorId' | 'creatorName' | 'assigneeNames' | 'assigneeAvatars'| 'comments' | 'completedAt'>) => Promise<void>;
    users: User[];
    currentUser: User;
    canAssignToAnyone: boolean;
};

function NewTaskDialog({ task, isOpen, setOpen, onSave, users, currentUser, canAssignToAnyone }: NewTaskDialogProps) {
    const [title, setTitle] = React.useState("");
    const [description, setDescription] = React.useState("");
    const [status, setStatus] = React.useState<Task['status']>('To-do');
    const [priority, setPriority] = React.useState<Task['priority']>('Orta');
    const [dueDate, setDueDate] = React.useState<Date | undefined>();
    const [assigneeIds, setAssigneeIds] = React.useState<string[]>([]);
    const [openCombobox, setOpenCombobox] = React.useState(false);

    const { saveTaskAssigneeGroups } = useStore();
    const [groupName, setGroupName] = React.useState("");
    const [editingGroupId, setEditingGroupId] = React.useState<string | null>(null);
    const [groupSaving, setGroupSaving] = React.useState(false);
    const groupLock = React.useRef(false);
    const groups = currentUser?.taskAssigneeGroups || [];
    const [userSearch, setUserSearch] = React.useState("");
    const [saving, setSaving] = React.useState(false);
    const saveLock = React.useRef(false);
    const { toast } = useToast();
    React.useEffect(() => {
        if (isOpen) {
            setTitle(task?.title || ""); setDescription(task?.description || "");
            setStatus(task?.status || "To-do"); setPriority(task?.priority || "Orta");
            setDueDate(task?.dueDate ? new Date(task.dueDate) : undefined);
            setAssigneeIds(task?.assigneeIds || []); setUserSearch(""); setOpenCombobox(false); setGroupName(""); setEditingGroupId(null);
        }
    }, [isOpen, task?.id]);

    const handleSubmit = async () => {
        if (saveLock.current || !title.trim()) return;
        saveLock.current = true; setSaving(true);
        try {
            await onSave({ title: title.trim(), description, status, priority, ...(dueDate ? { dueDate: dueDate.toISOString() } : {}), assigneeIds });
        } catch (error) {
            toast({ title: "Görev kaydedilemedi", description: error instanceof Error ? error.message : "Tekrar deneyin.", variant: "destructive" });
        } finally { saveLock.current = false; setSaving(false); }
    };

    const assignableUsers = React.useMemo(() => {
        const list = canAssignToAnyone ? users : [currentUser];
        return [...list].sort((a, b) => a.name.localeCompare(b.name, 'tr'));
    }, [canAssignToAnyone, users, currentUser]);

    const filteredUsers = filterTaskUsers(assignableUsers, userSearch);
    const selectedUsers = users.filter(user => assigneeIds.includes(user.id));
    
    const persistGroup = async (removeId?: string) => {
        if (groupLock.current || !canAssignToAnyone) return;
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

    return (
        <Dialog open={isOpen} onOpenChange={open => { if (!saving && !groupSaving) setOpen(open); }}>
            <DialogContent className="sm:max-w-xl max-h-[90dvh] overflow-y-auto">
                <DialogHeader>
                    <DialogTitle>{task ? "Görevi Düzenle" : "Yeni Görev Oluştur"}</DialogTitle>
                    <DialogDescription>Görev detaylarını girin ve bir veya daha fazla kullanıcıya atayın.</DialogDescription>
                </DialogHeader>
                <div className="grid gap-4 py-4">
                     <div className="space-y-2">
                        <Label htmlFor="title">Görev Başlığı</Label>
                        <Input id="title" value={title} onChange={(e) => setTitle(e.target.value)} />
                    </div>
                     <div className="space-y-2">
                        <Label htmlFor="description">Açıklama</Label>
                        <Textarea id="description" value={description} onChange={(e) => setDescription(e.target.value)} />
                    </div>
                    <div className="grid grid-cols-2 gap-4">
                       <div className="space-y-2">
                            <Label>Atanan Kişiler</Label>
                            <Popover open={openCombobox} onOpenChange={setOpenCombobox}>
                              <PopoverTrigger asChild>
                                <Button
                                  variant="outline"
                                  className="w-full justify-start overflow-hidden min-h-[40px] h-auto"
                                >
                                  <div className="flex gap-2 items-center flex-wrap">
                                    {selectedUsers.length > 0 ? selectedUsers.map(user => (
                                        <Badge
                                            key={user.id}
                                            variant="secondary"
                                            className="rounded-sm px-1 font-normal"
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
                                    )) : "Kullanıcı seçin"}
                                  </div>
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
                                          <CommandItem key={user.id} value={user.id} onSelect={() => toggleUserSelection(user.id)} className="cursor-pointer min-h-10" disabled={saving || groupSaving}>
                                            <div className={cn( "mr-2 flex h-4 w-4 items-center justify-center rounded-sm border border-primary", isSelected ? "bg-primary text-primary-foreground" : "opacity-50 [&_svg]:invisible" )}>
                                              <Check className={cn("h-4 w-4")} />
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
                        <div className="space-y-2">
                            <Label htmlFor="dueDate">Son Teslim Tarihi</Label>
                             <Popover>
                                <PopoverTrigger asChild>
                                <Button id="dueDate" variant={"outline"} className={cn("w-full justify-start text-left font-normal", !dueDate && "text-muted-foreground")}>
                                    <CalendarIcon className="mr-2 h-4 w-4" />
                                    {dueDate ? format(dueDate, "d MMMM yyyy", { locale: tr }) : <span>Tarih seçin</span>}
                                </Button>
                                </PopoverTrigger>
                                <PopoverContent className="w-auto p-0" align="start">
                                    <Calendar 
                                        mode="single" 
                                        selected={dueDate} 
                                        onSelect={setDueDate} 
                                        initialFocus 
                                        locale={tr}
                                    />
                                </PopoverContent>
                            </Popover>
                        </div>
                    </div>
                    {canAssignToAnyone && <section className="space-y-3 rounded-lg border bg-muted/20 p-3">
                        <div className="flex items-center justify-between gap-2"><Label>Atama Gruplarım</Label><Button variant="ghost" size="sm" disabled={saving || groupSaving} onClick={() => { setAssigneeIds([]); setEditingGroupId(null); setGroupName(""); }}>Seçimi Temizle</Button></div>
                        <div className="flex flex-wrap gap-2">{groups.map(group => <div key={group.id} className="flex items-center rounded-md border bg-background">
                            <Button size="sm" variant="ghost" disabled={saving || groupSaving} onClick={() => setAssigneeIds(previous => applyTaskGroup(previous, group.memberIds, assignableUsers.map(user => user.id)))}>{group.name} · {group.memberIds.filter(id => assignableUsers.some(user => user.id === id)).length}</Button>
                            <Button size="icon" variant="ghost" className="h-8 w-8" aria-label={group.name + " grubunu düzenle"} disabled={saving || groupSaving} onClick={() => { setGroupName(group.name); setEditingGroupId(group.id); setAssigneeIds(group.memberIds.filter(id => assignableUsers.some(user => user.id === id))); }}><Settings className="h-3.5 w-3.5" /></Button>
                            <Button size="icon" variant="ghost" className="h-8 w-8 text-destructive" aria-label={group.name + " grubunu sil"} disabled={saving || groupSaving} onClick={() => void persistGroup(group.id)}><X className="h-3.5 w-3.5" /></Button>
                        </div>)}</div>
                        <div className="flex flex-col gap-2 sm:flex-row">
                            <Input aria-label="Atama grubu adı" placeholder="Grup adı · Örn. Kalite Kontrol" maxLength={60} value={groupName} disabled={saving || groupSaving} onChange={event => setGroupName(event.target.value)} />
                            <Button variant="outline" disabled={saving || groupSaving || !groupName.trim() || !assigneeIds.length} onClick={() => void persistGroup()}>{groupSaving ? "Kaydediliyor…" : editingGroupId ? "Grubu Güncelle" : "Grup Kaydet"}</Button>
                            {editingGroupId && <Button variant="ghost" disabled={groupSaving} onClick={() => { setEditingGroupId(null); setGroupName(""); }}>Vazgeç</Button>}
                        </div>
                    </section>}
                     <div className="grid grid-cols-2 gap-4">
                         <div className="space-y-2">
                            <Label htmlFor="status">Durum</Label>
                            <Select value={status} onValueChange={(v) => setStatus(v as Task['status'])}>
                                <SelectTrigger id="status">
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
                        <div className="space-y-2">
                            <Label htmlFor="priority">Öncelik</Label>
                            <Select value={priority} onValueChange={(v) => setPriority(v as Task['priority'])}>
                                <SelectTrigger id="priority">
                                    <SelectValue />
                                </SelectTrigger>
                                <SelectContent>
                                    <SelectItem value="Düşük">Düşük</SelectItem>
                                    <SelectItem value="Orta">Orta</SelectItem>
                                    <SelectItem value="Yüksek">Yüksek</SelectItem>
                                </SelectContent>
                            </Select>
                        </div>
                    </div>
                </div>
                <DialogFooter>
                     <Button variant="outline" disabled={saving || groupSaving} onClick={() => setOpen(false)}>İptal</Button>
                     <Button onClick={() => void handleSubmit()} disabled={saving || groupSaving || !title.trim()}>{saving ? "Kaydediliyor…" : task ? "Değişiklikleri Kaydet" : "Görevi Oluştur"}</Button>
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
    onAddComment: (taskId: string, commentText: string) => Promise<void>;
    onDelete: (task: Task) => void;
    canDelete: boolean;
    onEdit: (task: Task) => void;
};

function TaskDetailDialog({ isOpen, onOpenChange, task, currentUser, onAddComment, onDelete, canDelete, onEdit }: TaskDetailDialogProps) {
    const [newComment, setNewComment] = React.useState("");
    const [isCommenting, setIsCommenting] = React.useState(false);
    const { toast } = useToast();

    React.useEffect(() => {
        if (!isOpen) setNewComment("");
    }, [isOpen]);

    const handleAddComment = async () => {
        if (!task || !newComment.trim()) return;
        setIsCommenting(true);
        try {
          await onAddComment(task.id, newComment.trim());
          setNewComment("");
          toast({ title: "Yorum eklendi", description: "Yorumunuz göreve kaydedildi." });
        } catch (error) {
          console.error("Yorum eklenemedi:", error);
          toast({ title: "Yorum eklenemedi", description: "Yorum kaydedilirken bir hata oluştu.", variant: "destructive" });
        } finally {
          setIsCommenting(false);
        }
    };

    if (!task) return null;

    const statusMap: Record<string, string> = {
        'To-do': 'Yapılacak',
        'In Progress': 'Devam Ediyor',
        'In Review': 'İncelemede',
        'Done': 'Tamamlandı'
    };

    return (
        <Dialog open={isOpen} onOpenChange={onOpenChange}>
            <DialogContent className="max-w-2xl max-h-[90dvh] overflow-y-auto">
                <DialogHeader>
                    <div className="flex items-center gap-3 mb-2">
                        <Badge variant={task.status === 'Done' ? 'default' : 'secondary'} className={cn(task.status === 'In Progress' && "bg-amber-100 text-amber-700")}>
                            {statusMap[task.status]}
                        </Badge>
                        <span className="text-slate-400 dark:text-slate-500 text-xs flex items-center gap-1">
                            <Clock className="h-3 w-3" /> Oluşturan: {task.creatorName}
                        </span>
                    </div>
                    <DialogTitle className="text-2xl font-bold">{task.title}</DialogTitle>
                </DialogHeader>
                <div className="space-y-5 py-2">
                    <div className="grid grid-cols-2 gap-4">
                        <div className="bg-slate-50 dark:bg-slate-800/50 p-3 rounded-lg border">
                            <p className="text-xs text-slate-500 mb-1">Son Tarih</p>
                            <p className="font-semibold">{task.dueDate && taskDayKey(task.dueDate) ? format(new Date(taskDayKey(task.dueDate) + 'T12:00:00'), 'd MMMM yyyy', { locale: tr }) : 'Belirtilmemiş'}</p>
                        </div>
                        <div className="bg-slate-50 dark:bg-slate-800/50 p-3 rounded-lg border">
                            <p className="text-xs text-slate-500 mb-1">Öncelik</p>
                            <p className={cn("font-semibold", task.priority === 'Yüksek' ? "text-red-600" : task.priority === 'Orta' ? "text-orange-600" : "text-blue-600")}>{task.priority}</p>
                        </div>
                    </div>

                    <div>
                        <Label className="text-xs font-semibold uppercase tracking-wider text-slate-500">Açıklama</Label>
                        <p className="text-sm p-3 bg-muted/50 rounded-md whitespace-pre-wrap mt-2">{task.description || 'Açıklama girilmemiş.'}</p>
                    </div>

                    <TaskAttachments task={task} />
                    <TaskChecklist key={task.id} task={task} />
                    <TaskStatusSelect task={task} />
                    <div>
                        <Label className="text-xs font-semibold uppercase tracking-wider text-slate-500">Atananlar</Label>
                        <div className="flex flex-wrap gap-2 mt-2">
                            {task.assigneeNames.map((name, index) => (
                                <div key={index} className="flex items-center gap-2 p-1.5 bg-slate-100 dark:bg-slate-800 rounded-full">
                                    <Avatar className="h-6 w-6">
                                        <AvatarImage src={task.assigneeAvatars[index]} />
                                        <AvatarFallback>{name.charAt(0)}</AvatarFallback>
                                    </Avatar>
                                    <span className="text-xs font-medium pr-2">{name}</span>
                                </div>
                            ))}
                        </div>
                    </div>

                    <div>
                        <Label className="text-xs font-semibold uppercase tracking-wider text-slate-500">Yorumlar</Label>
                        <ScrollArea className="h-48 mt-2 border rounded-md">
                            <div className="p-4 space-y-4">
                                {task.comments && task.comments.length > 0 ? (
                                    task.comments.map(comment => (
                                        <div key={comment.id} className="flex items-start gap-3">
                                            <Avatar className="h-8 w-8">
                                                <AvatarImage src={comment.authorAvatar} />
                                                <AvatarFallback>{comment.authorName.charAt(0)}</AvatarFallback>
                                            </Avatar>
                                            <div className="flex-1">
                                                <div className="flex items-center justify-between">
                                                    <p className="font-semibold text-sm">{comment.authorName}</p>
                                                    <p className="text-xs text-muted-foreground">{formatDistanceToNow(new Date(comment.timestamp), { addSuffix: true, locale: tr })}</p>
                                                </div>
                                                <p className="text-sm mt-1">{comment.text}</p>
                                            </div>
                                        </div>
                                    ))
                                ) : (
                                    <p className="text-sm text-center text-muted-foreground py-4">Henüz yorum yok.</p>
                                )}
                            </div>
                        </ScrollArea>
                    </div>
                     {canDelete ? <div className="space-y-2">
                        <Label htmlFor="new-comment">Yorum Yap</Label>
                        <div className="flex gap-2">
                            <Textarea
                                id="new-comment"
                                value={newComment}
                                onChange={(e) => setNewComment(e.target.value)}
                                placeholder="Yorumunuzu buraya yazın..."
                                rows={2}
                            />
                            <Button onClick={handleAddComment} disabled={!newComment.trim() || isCommenting}>
                                {isCommenting ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
                            </Button>
                        </div>
                    </div> : <p className="text-xs text-muted-foreground">Yorum eklemek için görev yönetme yetkisi gerekir.</p>}
                </div>
                <DialogFooter>
                    {canDelete && <Button variant="outline" size="sm" onClick={() => onEdit(task)}>Görevi Düzenle</Button>}
                    {canDelete && <Button variant="destructive" size="sm" onClick={() => onDelete(task)}><Trash2 className="mr-2 h-4 w-4" /> Görevi Sil</Button>}
                    <Button variant="outline" size="sm" onClick={() => onOpenChange(false)}>Kapat</Button>
                </DialogFooter>
            </DialogContent>
        </Dialog>
    );
}
