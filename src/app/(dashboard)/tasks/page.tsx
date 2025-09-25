
"use client";

import * as React from "react";
import { useStore, type Task, type User } from "@/lib/store";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { PlusCircle, Loader2, GripVertical } from "lucide-react";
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
import { format } from "date-fns";
import { tr } from 'date-fns/locale';
import { cn } from "@/lib/utils";
import { DndContext, closestCenter, KeyboardSensor, PointerSensor, useSensor, useSensors, type DragEndEvent } from '@dnd-kit/core';
import { SortableContext, sortableKeyboardCoordinates, useSortable, verticalListSortingStrategy } from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import { Badge } from "@/components/ui/badge";

type ColumnId = 'Yapılacak' | 'Devam Ediyor' | 'Tamamlandı';

const TaskCard = ({ task }: { task: Task }) => {
  const { attributes, listeners, setNodeRef, transform, transition } = useSortable({ id: task.id, data: { status: task.status } });
  
  const style = {
    transform: CSS.Transform.toString(transform),
    transition,
  };

  const priorityClasses = {
    'Yüksek': 'border-red-500/50 bg-red-500/5',
    'Orta': 'border-yellow-500/50 bg-yellow-500/5',
    'Düşük': 'border-green-500/50 bg-green-500/5',
  }

  return (
    <div ref={setNodeRef} style={style} {...attributes} >
      <Card className={cn("mb-4", priorityClasses[task.priority])}>
        <CardHeader className="p-4 flex flex-row items-start justify-between">
           <div className="space-y-1">
             <CardTitle className="text-base">{task.title}</CardTitle>
             <CardDescription className="text-xs">{task.description}</CardDescription>
           </div>
           <Button variant="ghost" size="icon" className="h-6 w-6 shrink-0 cursor-grab" {...listeners}>
              <GripVertical className="h-4 w-4" />
           </Button>
        </CardHeader>
        <CardContent className="p-4 pt-0 space-y-3 text-xs">
          <div className="flex items-center justify-between text-muted-foreground">
             <div className="flex items-center gap-2">
                <Avatar className="h-6 w-6">
                    <AvatarImage src={task.assigneeAvatar} data-ai-hint="person" />
                    <AvatarFallback>{task.assigneeName.charAt(0)}</AvatarFallback>
                </Avatar>
                <span>{task.assigneeName}</span>
             </div>
             {task.dueDate && <span>Son Tarih: {format(new Date(task.dueDate), 'd MMM', { locale: tr })}</span>}
          </div>
           <Badge variant={
               task.priority === 'Yüksek' ? 'destructive' :
               task.priority === 'Orta' ? 'secondary' :
               'outline'
            }>{task.priority}</Badge>
        </CardContent>
      </Card>
    </div>
  )
}

const TaskColumn = ({ id, title, tasks }: { id: ColumnId, title: string, tasks: Task[] }) => {
  const { setNodeRef } = useSortable({ id });

  return (
    <div ref={setNodeRef} className="flex-1 rounded-lg bg-muted/50 p-4">
      <h3 className="text-lg font-semibold mb-4">{title} ({tasks.length})</h3>
      <SortableContext items={tasks.map(t => t.id)} strategy={verticalListSortingStrategy}>
        <div className="min-h-[200px] space-y-4">
          {tasks.map(task => <TaskCard key={task.id} task={task} />)}
        </div>
      </SortableContext>
    </div>
  );
}


export default function TasksPage() {
  const { tasks, fetchTasks, addTask, updateTaskStatus, dataLoaded, users, currentUser, hasPermission } = useStore();
  const { toast } = useToast();

  React.useEffect(() => {
    fetchTasks();
  }, [fetchTasks]);

  const [isDialogOpen, setDialogOpen] = React.useState(false);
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
        const overId = over.id;
        
        let newStatus: Task['status'] | undefined = undefined;

        // If we're dropping onto a column
        if(['Yapılacak', 'Devam Ediyor', 'Tamamlandı'].includes(overId as string)) {
            const statusMap: Record<string, Task['status']> = {
                'Yapılacak': 'To-do',
                'Devam Ediyor': 'In Progress',
                'Tamamlandı': 'Done',
            };
          newStatus = statusMap[overId as string];
        } else {
            // If we're dropping onto another task, get its status
            const overTask = tasks.find(t => t.id === over.id);
            if(overTask) {
                newStatus = overTask.status;
            }
        }
        
        if (activeTask && newStatus && activeTask.status !== newStatus) {
            updateTaskStatus(activeTask.id, newStatus);
            toast({
              title: "Görev Güncellendi",
              description: `"${activeTask.title}" görevinin durumu "${Object.entries({
                'To-do': 'Yapılacak',
                'In Progress': 'Devam Ediyor',
                'Done': 'Tamamlandı'
              }).find(([key, val]) => key === newStatus)?.[1]}" olarak değiştirildi.`
            })
        }
    }
  };

  const columns: Record<ColumnId, Task[]> = {
    'Yapılacak': tasks.filter(t => t.status === 'To-do'),
    'Devam Ediyor': tasks.filter(t => t.status === 'In Progress'),
    'Tamamlandı': tasks.filter(t => t.status === 'Done'),
  }

  if (!dataLoaded.tasks || !dataLoaded.users) {
    return (
      <div className="flex h-[calc(100vh-200px)] w-full items-center justify-center">
        <Loader2 className="h-8 w-8 animate-spin" />
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-8">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-3xl font-bold">Görevlerim</h1>
          <p className="text-muted-foreground">
            Size atanan ve sizin oluşturduğunuz görevleri takip edin.
          </p>
        </div>
        {canManageTasks && (
            <Button onClick={() => setDialogOpen(true)}>
                <PlusCircle className="h-4 w-4 mr-2" />
                Yeni Görev Oluştur
            </Button>
        )}
      </div>

      <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={handleDragEnd}>
        <div className="flex gap-8">
            {Object.entries(columns).map(([id, tasks]) => (
                <TaskColumn key={id} id={id as ColumnId} title={id} tasks={tasks} />
            ))}
        </div>
      </DndContext>
      
      <TaskDialog
        isOpen={isDialogOpen}
        setOpen={setDialogOpen}
        onSave={async (data) => {
            await addTask(data);
            toast({
                title: "Görev Oluşturuldu",
                description: "Yeni görev başarıyla eklendi."
            });
            setDialogOpen(false);
        }}
        users={users}
        currentUser={currentUser!}
        canAssignToAnyone={canManageTasks}
      />
    </div>
  );
}


type TaskDialogProps = {
    isOpen: boolean;
    setOpen: (isOpen: boolean) => void;
    onSave: (data: Omit<Task, 'id' | 'createdAt' | 'creatorId' | 'creatorName' | 'assigneeName' | 'assigneeAvatar'>) => void;
    users: User[];
    currentUser: User;
    canAssignToAnyone: boolean;
};

function TaskDialog({ isOpen, setOpen, onSave, users, currentUser, canAssignToAnyone }: TaskDialogProps) {
    const [title, setTitle] = React.useState("");
    const [description, setDescription] = React.useState("");
    const [status, setStatus] = React.useState<Task['status']>('To-do');
    const [priority, setPriority] = React.useState<Task['priority']>('Orta');
    const [dueDate, setDueDate] = React.useState<Date | undefined>();
    const [assigneeId, setAssigneeId] = React.useState(currentUser.id);

    const handleSubmit = () => {
        onSave({
            title,
            description,
            status,
            priority,
            dueDate: dueDate?.toISOString(),
            assigneeId,
        });
    };
    
    const assignableUsers = canAssignToAnyone ? users : [currentUser];

    return (
        <Dialog open={isOpen} onOpenChange={setOpen}>
            <DialogContent className="sm:max-w-xl">
                <DialogHeader>
                    <DialogTitle>Yeni Görev Oluştur</DialogTitle>
                    <DialogDescription>Görev detaylarını girin ve bir kullanıcıya atayın.</DialogDescription>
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
                            <Label htmlFor="assigneeId">Atanan Kişi</Label>
                            <Select value={assigneeId} onValueChange={setAssigneeId}>
                                <SelectTrigger id="assigneeId">
                                    <SelectValue placeholder="Kullanıcı seçin" />
                                </SelectTrigger>
                                <SelectContent>
                                    {assignableUsers.map(user => (
                                        <SelectItem key={user.id} value={user.id}>{user.name}</SelectItem>
                                    ))}
                                </SelectContent>
                            </Select>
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
