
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
  addMonths, 
  subMonths, 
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
  const [selectedTask, setSelectedTask] = React.useState<Task | null>(null);
  const [isTaskDetailOpen, setTaskDetailOpen] = React.useState(false);

  React.useEffect(() => {
    fetchTasks();
  }, [fetchTasks]);

  const nextMonth = () => setCurrentDate(addMonths(currentDate, 1));
  const prevMonth = () => setCurrentDate(subMonths(currentDate, 1));
  const goToToday = () => setCurrentDate(new Date());

  const monthStart = startOfMonth(currentDate);
  const monthEnd = endOfMonth(monthStart);
  const startDate = startOfWeek(monthStart, { weekStartsOn: 1 });
  const endDate = endOfWeek(monthEnd, { weekStartsOn: 1 });

  const calendarDays = eachDayOfInterval({
    start: startDate,
    end: endDate,
  });

  const getTasksForDay = (day: Date) => {
    return tasks.filter(task => task.dueDate && isSameDay(new Date(task.dueDate), day));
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
                <Button variant="ghost" size="sm" className="bg-white dark:bg-slate-700 text-primary shadow-sm h-8 px-4 ring-1 ring-slate-200 dark:ring-slate-600">Ay</Button>
                <Button variant="ghost" size="sm" className="text-slate-600 dark:text-slate-400 h-8 px-4" disabled>Hafta</Button>
                <Button variant="ghost" size="sm" className="text-slate-600 dark:text-slate-400 h-8 px-4" disabled>Gün</Button>
            </div>
        </div>
        
        <div className="flex items-center gap-6">
            <div className="flex items-center gap-2">
                <Button variant="ghost" size="icon" onClick={prevMonth} className="rounded-full hover:bg-slate-100 dark:hover:bg-slate-800"><ChevronLeft className="h-5 w-5" /></Button>
                <span className="text-lg font-semibold w-48 text-center text-slate-900 dark:text-white">
                    {format(currentDate, 'MMMM yyyy', { locale: tr })}
                </span>
                <Button variant="ghost" size="icon" onClick={nextMonth} className="rounded-full hover:bg-slate-100 dark:hover:bg-slate-800"><ChevronRight className="h-5 w-5" /></Button>
                <Button variant="outline" size="sm" onClick={goToToday} className="ml-2">Bugün</Button>
            </div>
        </div>

        <div className="flex items-center gap-4">
            <div className="relative hidden sm:block">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
                <Input className="w-64 rounded-full border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 pl-10 pr-4 h-10 py-2 text-sm focus:border-primary focus:ring-primary dark:focus:ring-primary/50" placeholder="Görevlerde ara..." />
            </div>
            <Button size="sm" className="bg-primary hover:bg-blue-600 text-white rounded-lg px-4 py-2 font-medium shadow-sm shadow-primary/20" asChild>
                <Link href="/tasks"><Plus className="h-4 w-4 mr-2" /> Yeni Görev</Link>
            </Button>
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1 flex flex-col overflow-hidden bg-white dark:bg-slate-950">
        {/* Weekday Headers */}
        <div className="grid grid-cols-7 border-b border-slate-200 dark:border-slate-800 flex-none bg-white dark:bg-slate-900">
            {['Pzt', 'Sal', 'Çar', 'Per', 'Cum', 'Cmt', 'Paz'].map(day => (
                <div key={day} className="py-3 text-center text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                    {day}
                </div>
            ))}
        </div>

        {/* Days Grid */}
        <div className="flex-1 overflow-y-auto">
            <div className="grid grid-cols-7 h-full min-h-full bg-slate-200 dark:bg-slate-700 gap-px border-b border-slate-200 dark:border-slate-700">
                {calendarDays.map((day, idx) => {
                    const dayTasks = getTasksForDay(day);
                    const isCurrentMonth = isSameMonth(day, monthStart);
                    
                    return (
                        <div 
                            key={idx} 
                            className={cn(
                                "bg-white dark:bg-slate-900 p-2 min-h-[140px] flex flex-col gap-1 hover:bg-slate-50 dark:hover:bg-slate-800/50 transition-colors group",
                                !isCurrentMonth && "bg-slate-50/50 dark:bg-slate-900/50 opacity-50"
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
                            
                            <div className="flex-1 flex flex-col gap-1 overflow-y-auto max-h-[120px] no-scrollbar">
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
                        <util.ScrollArea className="h-48 mt-2 border rounded-md">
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
                        </util.ScrollArea>
                    </div>
                     <div className="space-y-2">
                        <Label htmlFor="new-comment">Yorum Yap</Label>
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
                    {canDelete && <Button variant="destructive" size="sm" onClick={() => onDelete(task)}><Trash2 className="mr-2 h-4 w-4" /> Görevi Sil</Button>}
                    <Button variant="outline" size="sm" onClick={() => onOpenChange(false)}>Kapat</Button>
                </DialogFooter>
            </DialogContent>
        </Dialog>
    );
}
