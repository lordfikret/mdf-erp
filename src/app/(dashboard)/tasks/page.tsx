
"use client";

import * as React from "react";
import { useStore, type Task, type User, type TaskComment } from "@/lib/store";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { PlusCircle, Loader2, GripVertical, MessageSquare, Trash2, Send } from "lucide-react";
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
import { useToast } from "@/hooks/use-toast";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { CalendarIcon } from "lucide-react";
import { Calendar } from "@/components/ui/calendar";
import { format, formatDistanceToNow } from "date-fns";
import { tr } from 'date-fns/locale';
import { cn } from "@/lib/utils";
import { DndContext, closestCenter, KeyboardSensor, PointerSensor, useSensor, useSensors, type DragEndEvent } from '@dnd-kit/core';
import { SortableContext, sortableKeyboardCoordinates, useSortable, verticalListSortingStrategy } from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import { Badge } from "@/components/ui/badge";
import { Switch } from "@/components/ui/switch";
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
import { Check, X } from "lucide-react"
import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from "@/components/ui/command"

type ColumnId = 'Yapılacak' | 'Devam Ediyor' | 'Tamamlandı';

const TaskCard = ({ task, onCardClick }: { task: Task, onCardClick: () => void }) => {
  const { attributes, listeners, setNodeRef, transform, transition } = useSortable({ id: task.id, data: { status: task.status } });
  
  const style = {
    transform: CSS.Transform.toString(transform),
    transition,
  };

  const priorityClasses = {
    'Yüksek': 'border-l-4 border-l-red-500',
    'Orta': 'border-l-4 border-l-yellow-500',
    'Düşük': 'border-l-4 border-l-green-500',
  }

  return (
    <div ref={setNodeRef} style={style} {...attributes} >
      <Card className={cn("mb-4 cursor-pointer hover:bg-muted/80", priorityClasses[task.priority])} onClick={onCardClick}>
        <CardHeader className="p-4 flex flex-row items-start justify-between">
           <div className="space-y-1">
             <CardTitle className="text-base">{task.title}</CardTitle>
           </div>
           <Button variant="ghost" size="icon" className="h-6 w-6 shrink-0 cursor-grab" {...listeners}>
              <GripVertical className="h-4 w-4" />
           </Button>
        </CardHeader>
        <CardContent className="p-4 pt-0 space-y-3 text-xs">
          <div className="flex items-center justify-between text-muted-foreground">
             <div className="flex items-center gap-2">
                 <div className="flex -space-x-2">
                    {task.assigneeAvatars && task.assigneeAvatars.slice(0, 3).map((avatar, index) => (
                        <Avatar key={`${task.id}-assignee-${index}`} className="h-6 w-6 border-2 border-background">
                            <AvatarImage src={avatar} />
                            <AvatarFallback>{task.assigneeNames[index]?.[0]}</AvatarFallback>
                        </Avatar>
                    ))}
                    {task.assigneeAvatars && task.assigneeAvatars.length > 3 && (
                         <Avatar className="h-6 w-6 border-2 border-background">
                            <AvatarFallback>+{task.assigneeAvatars.length - 3}</AvatarFallback>
                        </Avatar>
                    )}
                </div>
             </div>
             <div className="flex items-center gap-1">
                <MessageSquare className="h-4 w-4" />
                <span>{task.comments?.length || 0}</span>
             </div>
             {task.dueDate && <span>Son Tarih: {format(new Date(task.dueDate), 'd MMM', { locale: tr })}</span>}
          </div>
        </CardContent>
      </Card>
    </div>
  )
}

const TaskColumn = ({ id, title, tasks, onCardClick }: { id: ColumnId, title: string, tasks: Task[], onCardClick: (task: Task) => void }) => {
  const { setNodeRef } = useSortable({ id });

  return (
    <div ref={setNodeRef} className="flex-1 rounded-lg bg-muted/50 p-4">
      <h3 className="text-lg font-semibold mb-4">{title} ({tasks.length})</h3>
      <SortableContext items={tasks.map(t => t.id)} strategy={verticalListSortingStrategy}>
        <div className="min-h-[200px] space-y-4">
          {tasks.map(task => <TaskCard key={task.id} task={task} onCardClick={() => onCardClick(task)} />)}
        </div>
      </SortableContext>
    </div>
  );
}


export default function TasksPage() {
  const { tasks, fetchTasks, addTask, updateTaskStatus, deleteTask, addComment, dataLoaded, users, currentUser, hasPermission } = useStore();
  const { toast } = useToast();

  React.useEffect(() => {
    fetchTasks();
  }, [fetchTasks]);

  const [isNewTaskDialogOpen, setNewTaskDialogOpen] = React.useState(false);
  const [isTaskDetailOpen, setTaskDetailOpen] = React.useState(false);
  const [selectedTask, setSelectedTask] = React.useState<Task | null>(null);
  const [showArchived, setShowArchived] = React.useState(false);
  
  const [isDeleteDialogOpen, setDeleteDialogOpen] = React.useState(false);
  const [taskToDelete, setTaskToDelete] = React.useState<Task | null>(null);

  const canManageTasks = hasPermission('manage_tasks');

  const sensors = useSensors(
    useSensor(PointerSensor),
    useSensor(KeyboardSensor, {
      coordinateGetter: sortableKeyboardCoordinates,
    })
  );

  const handleDragEnd = (event: DragEndEvent) => {
    const { active, over } = event;

    if (over && active.id !== over.id) {
        const activeTask = tasks.find(t => t.id === active.id);
        
        let newStatus: Task['status'] | undefined = undefined;

        if(['Yapılacak', 'Devam Ediyor', 'Tamamlandı'].includes(over.id as string)) {
          const statusMap: Record<string, Task['status']> = {
              'Yapılacak': 'To-do',
              'Devam Ediyor': 'In Progress',
              'Tamamlandı': 'Done',
          };
          newStatus = statusMap[over.id as string];
        } else {
            const overTask = tasks.find(t => t.id === over.id);
            if(overTask) newStatus = overTask.status;
        }
        
        if (activeTask && newStatus && activeTask.status !== newStatus) {
            updateTaskStatus(activeTask.id, newStatus);
            toast({
              title: "Görev Güncellendi",
              description: `"${activeTask.title}" görevinin durumu güncellendi.`
            })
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
        await deleteTask(taskToDelete.id);
        toast({ title: "Görev Silindi", description: `"${taskToDelete.title}" görevi kalıcı olarak silindi.` });
        setDeleteDialogOpen(false);
        setTaskToDelete(null);
        setTaskDetailOpen(false); // Close detail view if open
    }
  };

  const filteredTasks = React.useMemo(() => {
    const thirtyDaysAgo = new Date();
    thirtyDaysAgo.setDate(thirtyDaysAgo.getDate() - 30);

    return tasks.filter(task => {
        if (task.status === 'Done' && !showArchived) {
            return task.completedAt && new Date(task.completedAt) > thirtyDaysAgo;
        }
        return true;
    });
  }, [tasks, showArchived]);


  const columns: Record<ColumnId, Task[]> = {
    'Yapılacak': filteredTasks.filter(t => t.status === 'To-do'),
    'Devam Ediyor': filteredTasks.filter(t => t.status === 'In Progress'),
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
    <>
      <div className="flex flex-col gap-8">
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-3xl font-bold">Görevlerim</h1>
            <p className="text-muted-foreground">
              Size atanan ve sizin oluşturduğunuz görevleri takip edin.
            </p>
          </div>
           <div className="flex items-center gap-4">
              <div className="flex items-center space-x-2">
                <Switch
                  id="show-archived"
                  checked={showArchived}
                  onCheckedChange={setShowArchived}
                />
                <Label htmlFor="show-archived">Arşivlenmiş Görevleri Göster</Label>
              </div>
              {canManageTasks && (
                  <Button onClick={() => setNewTaskDialogOpen(true)}>
                      <PlusCircle className="h-4 w-4 mr-2" />
                      Yeni Görev Oluştur
                  </Button>
              )}
           </div>
        </div>

        <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={handleDragEnd}>
          <div className="flex gap-8">
              {Object.entries(columns).map(([id, tasks]) => (
                  <TaskColumn key={id} id={id as ColumnId} title={id} tasks={tasks} onCardClick={handleCardClick} />
              ))}
          </div>
        </DndContext>
      </div>
      
      <NewTaskDialog
        isOpen={isNewTaskDialogOpen}
        setOpen={setNewTaskDialogOpen}
        onSave={async (data) => {
            await addTask(data);
            toast({
                title: "Görev Oluşturuldu",
                description: "Yeni görev başarıyla eklendi."
            });
            setNewTaskDialogOpen(false);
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
    </>
  );
}


type NewTaskDialogProps = {
    isOpen: boolean;
    setOpen: (isOpen: boolean) => void;
    onSave: (data: Omit<Task, 'id' | 'createdAt' | 'creatorId' | 'creatorName' | 'assigneeNames' | 'assigneeAvatars'| 'comments' | 'completedAt'>) => void;
    users: User[];
    currentUser: User;
    canAssignToAnyone: boolean;
};

function NewTaskDialog({ isOpen, setOpen, onSave, users, currentUser, canAssignToAnyone }: NewTaskDialogProps) {
    const [title, setTitle] = React.useState("");
    const [description, setDescription] = React.useState("");
    const [status, setStatus] = React.useState<Task['status']>('To-do');
    const [priority, setPriority] = React.useState<Task['priority']>('Orta');
    const [dueDate, setDueDate] = React.useState<Date | undefined>();
    const [assigneeIds, setAssigneeIds] = React.useState<string[]>([]);
    const [openCombobox, setOpenCombobox] = React.useState(false);

    React.useEffect(() => {
        if (!isOpen) {
            setTitle("");
            setDescription("");
            setStatus('To-do');
            setPriority('Orta');
            setDueDate(undefined);
            setAssigneeIds([]);
        }
    }, [isOpen]);

    const handleSubmit = () => {
        onSave({
            title,
            description,
            status,
            priority,
            dueDate: dueDate?.toISOString(),
            assigneeIds,
        });
    };
    
    const assignableUsers = canAssignToAnyone ? users : [currentUser];

    const selectedUsers = users.filter(user => assigneeIds.includes(user.id));
    
    const toggleUserSelection = (userId: string) => {
        setAssigneeIds(prev =>
            prev.includes(userId)
                ? prev.filter(id => id !== userId)
                : [...prev, userId]
        );
    };

    return (
        <Dialog open={isOpen} onOpenChange={setOpen}>
            <DialogContent className="sm:max-w-xl">
                <DialogHeader>
                    <DialogTitle>Yeni Görev Oluştur</DialogTitle>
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
                                  className="w-full justify-start"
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
                              <PopoverContent className="w-[300px] p-0" align="start">
                                <Command>
                                  <CommandInput placeholder="Kullanıcı ara..." />
                                  <CommandList>
                                    <CommandEmpty>Kullanıcı bulunamadı.</CommandEmpty>
                                    <CommandGroup>
                                      {assignableUsers.map((user) => {
                                        const isSelected = assigneeIds.includes(user.id);
                                        return (
                                          <div
                                            key={user.id}
                                            className="relative flex cursor-default select-none items-center rounded-sm px-2 py-1.5 text-sm outline-none hover:bg-accent"
                                            role="button"
                                            onClick={() => {
                                                toggleUserSelection(user.id);
                                            }}
                                            onKeyDown={(e) => {
                                                if (e.key === 'Enter') {
                                                    toggleUserSelection(user.id);
                                                }
                                            }}
                                            tabIndex={0}
                                          >
                                            <div className={cn( "mr-2 flex h-4 w-4 items-center justify-center rounded-sm border border-primary", isSelected ? "bg-primary text-primary-foreground" : "opacity-50 [&_svg]:invisible" )}>
                                              <Check className={cn("h-4 w-4")} />
                                            </div>
                                            <span>{user.name}</span>
                                          </div>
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
                                <PopoverContent className="w-auto p-0"><Calendar mode="single" selected={dueDate} onSelect={setDueDate} initialFocus /></PopoverContent>
                            </Popover>
                        </div>
                    </div>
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
                     <Button variant="outline" onClick={() => setOpen(false)}>İptal</Button>
                     <Button onClick={handleSubmit}>Görevi Oluştur</Button>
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
    onAddComment: (taskId: string, commentText: string) => void;
    onDelete: (task: Task) => void;
    canDelete: boolean;
};

function TaskDetailDialog({ isOpen, onOpenChange, task, currentUser, onAddComment, onDelete, canDelete }: TaskDetailDialogProps) {
    const [newComment, setNewComment] = React.useState("");

    const handleAddComment = () => {
        if (!task || !newComment.trim()) return;
        onAddComment(task.id, newComment.trim());
        setNewComment("");
    };

    if (!task) return null;

    return (
        <Dialog open={isOpen} onOpenChange={onOpenChange}>
            <DialogContent className="max-w-2xl">
                <DialogHeader>
                    <DialogTitle>{task.title}</DialogTitle>
                    <DialogDescription>
                        Oluşturan: {task.creatorName} • Oluşturulma Tarihi: {new Date(task.createdAt).toLocaleString('tr-TR')}
                    </DialogDescription>
                </DialogHeader>
                <div className="py-4 space-y-6 max-h-[60vh] overflow-y-auto">
                    <div className="flex items-center justify-between">
                        <div className="space-y-2">
                          <Label>Atanan Kişiler:</Label>
                          <div className="flex flex-wrap gap-2">
                             {task.assigneeNames.map((name, index) => (
                                 <div key={index} className="flex items-center gap-2 p-1 bg-muted rounded-md">
                                     <Avatar className="h-6 w-6">
                                         <AvatarImage src={task.assigneeAvatars[index]} />
                                         <AvatarFallback>{name.charAt(0)}</AvatarFallback>
                                     </Avatar>
                                     <span className="text-sm font-medium">{name}</span>
                                 </div>
                             ))}
                          </div>
                        </div>
                        <Badge variant={task.priority === 'Yüksek' ? 'destructive' : task.priority === 'Orta' ? 'secondary' : 'outline'}>
                            Öncelik: {task.priority}
                        </Badge>
                    </div>
                    {task.description && (
                        <div>
                            <Label>Açıklama</Label>
                            <p className="text-sm p-3 bg-muted/50 rounded-md whitespace-pre-wrap">{task.description}</p>
                        </div>
                    )}
                    <div>
                        <Label>Yorumlar</Label>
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
                     <div className="space-y-2">
                        <Label htmlFor="new-comment">Yeni Yorum Ekle</Label>
                        <div className="flex gap-2">
                            <Textarea
                                id="new-comment"
                                value={newComment}
                                onChange={(e) => setNewComment(e.target.value)}
                                placeholder="Yorumunuzu buraya yazın..."
                                rows={2}
                            />
                            <Button onClick={handleAddComment} disabled={!newComment.trim()}>
                                <Send className="h-4 w-4" />
                            </Button>
                        </div>
                    </div>
                </div>
                <DialogFooter>
                    {canDelete && <Button variant="destructive" onClick={() => onDelete(task)}><Trash2 className="mr-2 h-4 w-4" /> Görevi Sil</Button>}
                    <Button variant="outline" onClick={() => onOpenChange(false)}>Kapat</Button>
                </DialogFooter>
            </DialogContent>
        </Dialog>
    );
}
