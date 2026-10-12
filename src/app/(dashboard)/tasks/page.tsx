
"use client";

import * as React from "react";
import { filterTaskUsers, saveTaskGroup, applyTaskGroup } from "@/lib/task-editor";
import { TaskAttachments } from "@/components/task-attachments";
import { useStore, type Task, type User } from "@/lib/store";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { 
  PlusCircle, 
  Loader2, 
  GripVertical, 
  Trash2, 
  Send, 
  Clock, 
  Calendar as CalendarIcon, 
  CheckCircle2, 
  ChevronDown, 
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
import { DndContext, closestCenter, KeyboardSensor, PointerSensor, useSensor, useSensors, type DragEndEvent } from '@dnd-kit/core';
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
  const { attributes, listeners, setNodeRef, transform, transition } = useSortable({ id: task.id, data: { status: task.status } });
  
  const style = {
    transform: CSS.Transform.toString(transform),
    transition,
  };

  const priorityConfig = {
    'Yüksek': { label: 'Yüksek', class: 'bg-red-50 dark:bg-red-900/20 text-red-600 dark:text-red-300' },
    'Orta': { label: 'Orta', class: 'bg-orange-50 dark:bg-orange-900/20 text-orange-600 dark:text-orange-300' },
    'Düşük': { label: 'Düşük', class: 'bg-blue-50 dark:bg-blue-900/20 text-blue-600 dark:text-blue-300' },
  };

  const config = priorityConfig[task.priority];

  return (
    <div ref={setNodeRef} style={style} {...attributes} className="group relative">
      <Card 
        className={cn(
            "bg-white dark:bg-[#1E293B] p-4 rounded-xl border border-slate-200 dark:border-slate-700 shadow-sm hover:shadow-md transition-all cursor-pointer",
            task.status === 'In Progress' && "ring-1 ring-primary/20"
        )} 
        onClick={onCardClick}
      >
        <div className="flex justify-between items-start mb-2">
            <span className={cn("px-2 py-1 rounded text-xs font-semibold", config.class)}>{config.label}</span>
            <Button variant="ghost" size="icon" className="opacity-0 group-hover:opacity-100 h-6 w-6 cursor-grab" {...listeners}>
                <GripVertical className="h-4 w-4" />
            </Button>
        </div>
        <h3 className={cn(
            "text-slate-800 dark:text-slate-100 font-semibold text-sm mb-3 leading-snug",
            task.status === 'Done' && "line-through text-slate-400"
        )}>
            {task.title}
        </h3>
        
        {task.status === 'In Progress' && (
            <div className="w-full bg-slate-100 dark:bg-slate-700 rounded-full h-1.5 mb-3">
                <div className="bg-primary h-1.5 rounded-full" style={{ width: '65%' }}></div>
            </div>
        )}

        <div className="flex items-center justify-between mt-auto">
            <div className="flex items-center gap-1.5 text-slate-400 dark:text-slate-500 text-xs font-medium">
                <Clock className="h-4 w-4" />
                <span>{task.dueDate ? format(new Date(task.dueDate), 'd MMM', { locale: tr }) : 'Tarih yok'}</span>
            </div>
            <div className="flex -space-x-2">
                {task.assigneeAvatars && task.assigneeAvatars.slice(0, 3).map((avatar, index) => (
                    <Avatar key={index} className="h-6 w-6 border-2 border-background shadow-sm">
                        <AvatarImage src={avatar} />
                        <AvatarFallback className="text-[10px]">{task.assigneeNames[index]?.[0]}</AvatarFallback>
                    </Avatar>
                ))}
                {task.assigneeAvatars && task.assigneeAvatars.length > 3 && (
                    <div className="flex items-center justify-center rounded-full size-6 border-2 border-white dark:border-slate-800 bg-slate-100 dark:bg-slate-700 text-[10px] font-bold text-slate-600 dark:text-slate-300">
                        +{task.assigneeAvatars.length - 3}
                    </div>
                )}
            </div>
        </div>
      </Card>
    </div>
  )
}

const TaskColumn = ({ id, title, tasks, onCardClick }: { id: ColumnId, title: string, tasks: Task[], onCardClick: (task: Task) => void }) => {
  const { setNodeRef } = useSortable({ id });

  return (
    <div ref={setNodeRef} className="flex flex-col w-80 shrink-0">
      <div className="flex items-center justify-between mb-4 px-1">
          <div className="flex items-center gap-2">
              <span className="text-slate-700 dark:text-slate-200 font-bold text-sm uppercase tracking-wide">{title}</span>
              <span className="flex items-center justify-center bg-slate-200 dark:bg-slate-700 text-slate-600 dark:text-slate-300 text-xs font-bold rounded-full h-5 px-2">
                  {tasks.length}
              </span>
          </div>
      </div>
      <SortableContext items={tasks.map(t => t.id)} strategy={verticalListSortingStrategy}>
        <div className="flex-1 flex flex-col gap-3 overflow-y-auto pr-2 min-h-[200px]">
          {tasks.map(task => <TaskCard key={task.id} task={task} onCardClick={() => onCardClick(task)} />)}
        </div>
      </SortableContext>
    </div>
  );
}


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
  
  const [isDeleteDialogOpen, setDeleteDialogOpen] = React.useState(false);
  const [taskToDelete, setTaskToDelete] = React.useState<Task | null>(null);

  const canManageTasks = hasPermission('manage_tasks');

  React.useEffect(() => {
    if (!selectedTask) return;
    const latestTask = tasks.find(task => task.id === selectedTask.id);
    if (latestTask && latestTask !== selectedTask) {
      setSelectedTask(latestTask);
    }
  }, [tasks, selectedTask]);

  const sensors = useSensors(
    useSensor(PointerSensor),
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
        const matchesSearch = searchTerm.trim() === "" || 
            task.title.toLowerCase().includes(searchTerm.toLowerCase()) || 
            (task.description && task.description.toLowerCase().includes(searchTerm.toLowerCase()));

        const matchesPriority = priorityFilter === "Tümü" || task.priority === priorityFilter;

        if (!matchesSearch || !matchesPriority) return false;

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
  }, [tasks, showArchived, searchTerm, priorityFilter, sortBy]);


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
    <div className="flex flex-col min-h-screen bg-[#f6f7f8] dark:bg-[#101922] -m-8">
      {/* Header */}
      <header className="flex flex-col md:flex-row items-start md:items-center justify-between border-b border-slate-200 dark:border-slate-700 px-6 py-3 bg-white dark:bg-[#1A2633] gap-4">
        <div className="flex items-center gap-4 w-full md:w-auto">
            <div className="flex items-center gap-3">
                <div className="size-8 rounded-lg bg-blue-100 dark:bg-blue-900/30 flex items-center justify-center text-primary">
                    <CheckCircle2 className="h-5 w-5" />
                </div>
                <h2 className="text-slate-900 dark:text-white text-lg font-bold leading-tight">Görevlerim</h2>
            </div>
        </div>
        <div className="flex items-center gap-4 w-full md:w-auto md:justify-end">
            <div className="hidden md:flex w-full md:w-64 relative">
                <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none text-slate-400">
                    <Search className="h-4 w-4" />
                </div>
                <Input 
                    className="w-full pl-10 h-10 rounded-lg bg-slate-100 dark:bg-slate-800 border-none text-sm" 
                    placeholder="Görevlerde ara..." 
                    value={searchTerm}
                    onChange={(e) => setSearchTerm(e.target.value)}
                />
            </div>
            <div className="flex items-center gap-2 shrink-0 ml-auto md:ml-0">
                <Button variant="outline" size="icon" className="relative" asChild>
                  <Link href="/tasks/calendar" aria-label="Görev takvimini aç"><LucideCalendar className="h-5 w-5" /></Link>
                </Button>
                <Popover>
                  <PopoverTrigger asChild>
                    <Button variant="outline" size="icon" aria-label="Görev görünümü ayarları"><Settings className="h-5 w-5" /></Button>
                  </PopoverTrigger>
                  <PopoverContent className="w-56 p-3" align="end">
                    <p className="text-sm font-semibold">Pano ayarları</p>
                    <p className="mt-1 text-xs text-muted-foreground">Arama, filtre ve sıralama tercihlerinizi buradan temizleyin.</p>
                    <Button variant="outline" size="sm" className="mt-3 w-full" onClick={() => { setSearchTerm(""); setPriorityFilter("Tümü"); setSortBy("createdAt"); setShowArchived(false); }}>
                      Filtreleri sıfırla
                    </Button>
                  </PopoverContent>
                </Popover>
            </div>
        </div>
      </header>

      {/* View Switcher & Filters */}
      <div className="flex flex-col border-b border-slate-200 dark:border-slate-700 bg-white dark:bg-[#1A2633]">
          <div className="flex flex-col sm:flex-row items-center justify-between px-6 pt-2 pb-0">
              <nav className="flex gap-6 w-full sm:w-auto border-b border-transparent">
                  <Link href="/tasks" className="flex items-center gap-2 pb-3 border-b-2 border-transparent hover:text-slate-900 dark:hover:text-white text-slate-500 font-medium text-sm transition-colors">
                      <List className="h-4 w-4" /> Liste
                  </Link>
                  <Link href="/tasks" className="flex items-center gap-2 pb-3 border-b-2 border-primary text-primary font-bold text-sm transition-colors">
                      <Kanban className="h-4 w-4" /> Pano
                  </Link>
                  <Link href="/tasks/calendar" className="flex items-center gap-2 pb-3 border-b-2 border-transparent hover:text-slate-900 dark:hover:text-white text-slate-500 font-medium text-sm transition-colors">
                      <LucideCalendar className="h-4 w-4" /> Takvim
                  </Link>
              </nav>
          </div>
          <div className="flex items-center justify-between p-3 px-6 bg-slate-50 dark:bg-slate-800/50">
              <div className="flex items-center gap-2 overflow-x-auto no-scrollbar">
                  <Popover>
                    <PopoverTrigger asChild>
                      <Button variant="outline" size="sm" className="h-8 bg-white dark:bg-slate-700 border-slate-200 dark:border-slate-600">
                        <PlusCircle className="h-4 w-4 mr-1.5" /> Filtrele{priorityFilter !== "Tümü" ? `: ${priorityFilter}` : ""}
                      </Button>
                    </PopoverTrigger>
                    <PopoverContent className="w-56 p-2" align="start">
                      <p className="px-2 py-1 text-xs font-semibold text-muted-foreground">Öncelik</p>
                      {(["Tümü", "Yüksek", "Orta", "Düşük"] as const).map(priority => (
                        <Button key={priority} variant={priorityFilter === priority ? "secondary" : "ghost"} className="w-full justify-start" onClick={() => setPriorityFilter(priority)}>
                          {priority === "Tümü" ? "Tüm öncelikler" : priority}
                        </Button>
                      ))}
                      <div className="my-1 border-t" />
                      <Button variant="ghost" className="w-full justify-start" onClick={() => setShowArchived(value => !value)}>
                        {showArchived ? "Son tamamlananları göster" : "Eski tamamlananları göster"}
                      </Button>
                    </PopoverContent>
                  </Popover>
                  <Popover>
                    <PopoverTrigger asChild>
                      <Button variant="outline" size="sm" className="h-8 bg-white dark:bg-slate-700 border-slate-200 dark:border-slate-600"><GripVertical className="h-4 w-4 mr-1.5" /> Sırala</Button>
                    </PopoverTrigger>
                    <PopoverContent className="w-56 p-2" align="start">
                      {([
                        ["createdAt", "En yeni görevler"],
                        ["dueDate", "Son teslim tarihine göre"],
                        ["priority", "Önceliğe göre"],
                      ] as const).map(([value, label]) => (
                        <Button key={value} variant={sortBy === value ? "secondary" : "ghost"} className="w-full justify-start" onClick={() => setSortBy(value)}>{label}</Button>
                      ))}
                    </PopoverContent>
                  </Popover>
                  <div className="h-4 w-px bg-slate-300 dark:bg-slate-600 mx-1"></div>
                  <div className="flex items-center -space-x-2">
                      {users.slice(0, 3).map((user, i) => (
                          <Avatar key={i} className="h-7 w-7 border-2 border-white dark:border-slate-800">
                              <AvatarImage src={user.avatar} />
                              <AvatarFallback>{user.name[0]}</AvatarFallback>
                          </Avatar>
                      ))}
                      {users.length > 3 && <div className="flex items-center justify-center rounded-full size-7 border-2 border-white dark:border-slate-800 bg-slate-100 dark:bg-slate-700 text-[10px] font-bold text-slate-600 dark:text-slate-300">+{users.length - 3}</div>}
                  </div>
              </div>
              <Button onClick={() => setNewTaskDialogOpen(true)} disabled={!canManageTasks} className="h-9 px-4 rounded-lg bg-primary hover:bg-blue-600 text-white text-sm font-bold shadow-sm transition-colors">
                  <PlusCircle className="h-5 w-5 mr-2" /> Yeni Görev
              </Button>
          </div>
      </div>

      {/* Kanban Board Area */}
      <div className="flex-1 overflow-x-auto overflow-y-hidden bg-background-light dark:bg-background-dark p-6 kanban-container">
        <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={handleDragEnd}>
          <div className="flex h-full gap-6 min-w-max pb-2">
              {Object.entries(columns).map(([id, tasks]) => (
                  <TaskColumn key={id} id={id as ColumnId} title={id} tasks={tasks} onCardClick={handleCardClick} />
              ))}
          </div>
        </DndContext>
      </div>
      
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
                <div className="py-4 space-y-6 max-h-[60vh] overflow-y-auto pr-2">
                    <div className="grid grid-cols-2 gap-4">
                        <div className="bg-slate-50 dark:bg-slate-800/50 p-3 rounded-lg border">
                            <p className="text-xs text-slate-500 mb-1">Son Tarih</p>
                            <p className="font-semibold">{task.dueDate ? format(new Date(task.dueDate), 'd MMMM yyyy', { locale: tr }) : 'Belirtilmemiş'}</p>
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
