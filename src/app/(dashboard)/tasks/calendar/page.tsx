
"use client";

import * as React from "react";
import { useStore, type Task, type User } from "@/lib/store";
import { Button } from "@/components/ui/button";
import { 
  ChevronLeft, 
  ChevronRight, 
  Search, 
  Plus, 
  List, 
  Kanban, 
  Calendar as CalendarIcon, 
  Clock,
  Send,
  Trash2,
  X
} from "lucide-react";
import { 
  format, 
  startOfMonth, 
  endOfMonth, 
  startOfWeek, 
  endOfWeek, 
  eachDayOfInterval, 
  isSameMonth, 
  isSameDay, 
  addDays,
  addMonths, 
  subMonths, 
  startOfDay,
  isToday 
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
  const { tasks, fetchTasks, addComment, deleteTask, hasPermission, dataLoaded, currentUser } = useStore();
  const { toast } = useToast();
  const [currentDate, setCurrentDate] = React.useState(new Date());
  const [calendarView, setCalendarView] = React.useState<"month" | "week" | "day">("month");
  const [searchTerm, setSearchTerm] = React.useState("");
  const [selectedTask, setSelectedTask] = React.useState<Task | null>(null);
  const [isTaskDetailOpen, setTaskDetailOpen] = React.useState(false);

  React.useEffect(() => {
    fetchTasks();
  }, [fetchTasks]);

  React.useEffect(() => {
    if (!selectedTask) return;
    const latestTask = tasks.find(task => task.id === selectedTask.id);
    if (latestTask && latestTask !== selectedTask) setSelectedTask(latestTask);
  }, [tasks, selectedTask]);

  const moveCalendar = (direction: 1 | -1) => {
    setCurrentDate(previous => {
      if (calendarView === "month") return direction === 1 ? addMonths(previous, 1) : subMonths(previous, 1);
      return addDays(previous, direction * (calendarView === "week" ? 7 : 1));
    });
  };
  const nextMonth = () => moveCalendar(1);
  const prevMonth = () => moveCalendar(-1);
  const goToToday = () => setCurrentDate(new Date());

  const monthStart = startOfMonth(currentDate);
  const monthEnd = endOfMonth(monthStart);
  const startDate = startOfWeek(monthStart, { weekStartsOn: 1 });
  const endDate = endOfWeek(monthEnd, { weekStartsOn: 1 });

  const calendarDays = React.useMemo(() => {
    if (calendarView === "day") return [startOfDay(currentDate)];
    if (calendarView === "week") {
      const weekStart = startOfWeek(currentDate, { weekStartsOn: 1 });
      return eachDayOfInterval({ start: weekStart, end: addDays(weekStart, 6) });
    }
    return eachDayOfInterval({ start: startDate, end: endDate });
  }, [calendarView, currentDate, startDate, endDate]);

  const calendarTitle = React.useMemo(() => {
    if (calendarView === "day") return format(currentDate, 'd MMMM yyyy', { locale: tr });
    if (calendarView === "week") return `${format(calendarDays[0], 'd MMM', { locale: tr })} – ${format(calendarDays[6], 'd MMM yyyy', { locale: tr })}`;
    return format(currentDate, 'MMMM yyyy', { locale: tr });
  }, [calendarView, currentDate, calendarDays]);

  const getTasksForDay = (day: Date) => {
    const normalizedSearch = searchTerm.trim().toLocaleLowerCase('tr-TR');
    return tasks.filter(task => {
      const searchableText = `${task.title} ${task.description || ''}`.toLocaleLowerCase('tr-TR');
      return task.dueDate && isSameDay(new Date(task.dueDate), day) &&
        (!normalizedSearch || searchableText.includes(normalizedSearch));
    });
  };

  const handleTaskClick = (task: Task) => {
    setSelectedTask(task);
    setTaskDetailOpen(true);
  };

  const handleDeleteTask = async (task: Task) => {
    if (!hasPermission('manage_tasks')) {
        toast({ title: "Yetki Hatası", description: "Bu görevi silme yetkiniz bulunmuyor.", variant: "destructive" });
        return;
    }
    await deleteTask(task.id);
    toast({ title: "Görev Silindi", description: `"${task.title}" görevi kalıcı olarak silindi.` });
    setTaskDetailOpen(false);
  };

  if (!dataLoaded.tasks) {
    return (
      <div className="flex h-[calc(100vh-200px)] w-full items-center justify-center">
        <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary"></div>
      </div>
    );
  }

  return (
    <div className="flex flex-col min-h-screen bg-[#f6f7f8] dark:bg-[#101922] -m-8 font-display antialiased">
      {/* Header */}
      <header className="flex-none flex items-center justify-between border-b border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 px-6 py-4 shadow-sm z-20">
        <div className="flex items-center gap-8">
            <div className="flex items-center gap-3">
                <div className="size-8 rounded-lg bg-primary/10 text-primary flex items-center justify-center">
                    <CalendarIcon className="h-5 w-5" />
                </div>
                <h1 className="text-xl font-bold tracking-tight text-slate-900 dark:text-white">Takvimim</h1>
            </div>
            <div className="hidden md:flex items-center gap-1 bg-slate-100 dark:bg-slate-800 p-1 rounded-lg">
                {([['month', 'Ay'], ['week', 'Hafta'], ['day', 'Gün']] as const).map(([view, label]) => (
                  <Button key={view} variant="ghost" size="sm" onClick={() => setCalendarView(view)} className={cn(
                    "h-8 px-4",
                    calendarView === view
                      ? "bg-white dark:bg-slate-700 text-primary shadow-sm ring-1 ring-slate-200 dark:ring-slate-600"
                      : "text-slate-600 dark:text-slate-400"
                  )}>{label}</Button>
                ))}
            </div>
        </div>
        
        <div className="flex items-center gap-6">
            <div className="flex items-center gap-2">
                <Button variant="ghost" size="icon" onClick={prevMonth} className="rounded-full hover:bg-slate-100 dark:hover:bg-slate-800"><ChevronLeft className="h-5 w-5" /></Button>
                <span className="text-lg font-semibold w-48 text-center text-slate-900 dark:text-white">
                    {calendarTitle}
                </span>
                <Button variant="ghost" size="icon" onClick={nextMonth} className="rounded-full hover:bg-slate-100 dark:hover:bg-slate-800"><ChevronRight className="h-5 w-5" /></Button>
                <Button variant="outline" size="sm" onClick={goToToday} className="ml-2">Bugün</Button>
            </div>
        </div>

        <div className="flex items-center gap-4">
            <div className="relative hidden sm:block">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
                <Input value={searchTerm} onChange={(event) => setSearchTerm(event.target.value)} className="w-64 rounded-full border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 pl-10 pr-4 h-10 py-2 text-sm focus:border-primary focus:ring-primary dark:focus:ring-primary/50" placeholder="Görevlerde ara..." />
            </div>
            <Button size="sm" className="bg-primary hover:bg-blue-600 text-white rounded-lg px-4 py-2 font-medium shadow-sm shadow-primary/20" asChild>
                <Link href="/tasks"><Plus className="h-4 w-4 mr-2" /> Yeni Görev</Link>
            </Button>
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1 flex flex-col overflow-hidden bg-white dark:bg-slate-950">
        {/* Weekday Headers */}
        <div className={cn("grid border-b border-slate-200 dark:border-slate-800 flex-none bg-white dark:bg-slate-900", calendarView === "day" ? "grid-cols-1" : "grid-cols-7")}>
            {(calendarView === "month" ? ['Pzt', 'Sal', 'Çar', 'Per', 'Cum', 'Cmt', 'Paz'] : calendarDays).map((day, index) => (
                <div key={typeof day === "string" ? day : day.toISOString()} className="py-3 text-center text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                    {typeof day === "string" ? day : `${format(day, 'EEE', { locale: tr })} ${format(day, 'd MMM', { locale: tr })}`}
                </div>
            ))}
        </div>

        {/* Days Grid */}
        <div className="flex-1 overflow-y-auto">
            <div className={cn("grid h-full min-h-full bg-slate-200 dark:bg-slate-700 gap-px border-b border-slate-200 dark:border-slate-700", calendarView === "day" ? "grid-cols-1" : "grid-cols-7")}>
                {calendarDays.map((day, idx) => {
                    const dayTasks = getTasksForDay(day);
                    const isCurrentMonth = isSameMonth(day, monthStart);
                    
                    return (
                        <div 
                            key={idx} 
                            className={cn(
                                "bg-white dark:bg-slate-900 p-2 flex flex-col gap-1 hover:bg-slate-50 dark:hover:bg-slate-800/50 transition-colors group",
                                calendarView === "month" ? "min-h-[140px]" : calendarView === "week" ? "min-h-[280px]" : "min-h-[520px]",
                                calendarView === "month" && !isCurrentMonth && "bg-slate-50/50 dark:bg-slate-900/50 opacity-50"
                            )}
                        >
                            <div className="flex justify-between items-center mb-1">
                                <span className={cn(
                                    "text-sm font-medium h-7 w-7 flex items-center justify-center rounded-full transition-colors",
                                    isToday(day) ? "bg-primary text-white shadow-md shadow-primary/30" : "text-slate-700 dark:text-slate-300"
                                )}>
                                    {format(day, 'd')}
                                </span>
                            </div>
                            
                            <div className={cn("flex-1 flex flex-col gap-1 overflow-y-auto no-scrollbar", calendarView === "month" ? "max-h-[120px]" : "max-h-[420px]")}>
                                {dayTasks.map(task => (
                                    <div 
                                        key={task.id}
                                        onClick={() => handleTaskClick(task)}
                                        className={cn(
                                            "border-l-4 px-2 py-1 rounded text-[10px] font-medium truncate cursor-pointer hover:opacity-80 transition-opacity",
                                            task.status === 'Done' 
                                                ? "bg-green-50 text-green-700 border-green-500 dark:bg-green-900/20 dark:text-green-300"
                                                : task.priority === 'Yüksek' 
                                                    ? "bg-red-50 text-red-700 border-red-500 dark:bg-red-900/20 dark:text-red-300" : 
                                                  task.priority === 'Orta' 
                                                    ? "bg-orange-50 text-orange-700 border-orange-500 dark:bg-orange-900/20 dark:text-orange-300" : 
                                                  "bg-blue-50 text-blue-700 border-blue-500 dark:bg-blue-900/20 dark:text-blue-300"
                                        )}
                                    >
                                        {task.title}
                                    </div>
                                ))}
                            </div>
                        </div>
                    );
                })}
            </div>
        </div>
      </main>

      <footer className="flex-none flex bg-white dark:bg-slate-900 border-t border-slate-200 dark:border-slate-800 p-4 justify-center gap-8">
          <Link href="/tasks" className="flex items-center gap-2 text-sm font-medium text-slate-500 hover:text-primary transition-colors">
              <Kanban className="h-4 w-4" /> Pano Görünümüne Dön
          </Link>
      </footer>

      {/* Task Detail Modal */}
      <TaskDetailDialog 
        task={selectedTask}
        isOpen={isTaskDetailOpen}
        onOpenChange={setTaskDetailOpen}
        onAddComment={addComment}
        currentUser={currentUser!}
        onDelete={handleDeleteTask}
        canDelete={hasPermission('manage_tasks')}
      />
    </div>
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
};

function TaskDetailDialog({ isOpen, onOpenChange, task, currentUser, onAddComment, onDelete, canDelete }: TaskDetailDialogProps) {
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
            <DialogContent className="max-w-2xl">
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
                            <p className={cn("font-semibold", 
                                task.priority === 'Yüksek' ? "text-red-600" : 
                                task.priority === 'Orta' ? "text-orange-600" : "text-blue-600"
                            )}>{task.priority}</p>
                        </div>
                    </div>

                    <div>
                        <Label className="text-xs font-semibold uppercase tracking-wider text-slate-500">Açıklama</Label>
                        <p className="text-sm p-3 bg-muted/50 rounded-md whitespace-pre-wrap mt-2">{task.description || 'Açıklama girilmemiş.'}</p>
                    </div>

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
                                {isCommenting ? <span className="h-4 w-4 animate-spin rounded-full border-2 border-current border-t-transparent" /> : <Send className="h-4 w-4" />}
                            </Button>
                        </div>
                    </div> : <p className="text-xs text-muted-foreground">Yorum eklemek için görev yönetme yetkisi gerekir.</p>}
                </div>
                <DialogFooter>
                    {canDelete && <Button variant="destructive" size="sm" onClick={() => onDelete(task)}><Trash2 className="mr-2 h-4 w-4" /> Görevi Sil</Button>}
                    <Button variant="outline" size="sm" onClick={() => onOpenChange(false)}>Kapat</Button>
                </DialogFooter>
            </DialogContent>
        </Dialog>
    );
}
