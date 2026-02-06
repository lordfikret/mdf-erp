"use client";

import * as React from "react";
import { useStore, type Task } from "@/lib/store";
import { Button } from "@/components/ui/button";
import { ChevronLeft, ChevronRight, Search, Plus, List, Kanban, Calendar as CalendarIcon, Clock } from "lucide-react";
import { format, startOfMonth, endOfMonth, startOfWeek, endOfWeek, eachDayOfInterval, isSameMonth, isSameDay, addMonths, subMonths, isToday } from "date-fns";
import { tr } from 'date-fns/locale';
import { cn } from "@/lib/utils";
import { Input } from "@/components/ui/input";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import Link from "next/link";
import { Badge } from "@/components/ui/badge";
import { ScrollArea } from "@/components/ui/scroll-area";

export default function CalendarTasksPage() {
  const { tasks, fetchTasks, dataLoaded } = useStore();
  const [currentDate, setCurrentDate] = React.useState(new Date());

  React.useEffect(() => {
    fetchTasks();
  }, [fetchTasks]);

  const nextMonth = () => setCurrentDate(addMonths(currentDate, 1));
  const prevMonth = () => setCurrentDate(subMonths(currentDate, 1));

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

  if (!dataLoaded.tasks) {
    return (
      <div className="flex h-screen w-full items-center justify-center">
        <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary"></div>
      </div>
    );
  }

  return (
    <div className="flex flex-col min-h-screen bg-[#f6f7f8] dark:bg-[#101922] -m-8">
      {/* Header */}
      <header className="flex flex-col md:flex-row items-start md:items-center justify-between border-b border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 px-6 py-4 shadow-sm z-20">
        <div className="flex items-center gap-8">
            <div className="flex items-center gap-3">
                <div className="size-8 rounded-lg bg-primary/10 text-primary flex items-center justify-center">
                    <CalendarIcon className="h-5 w-5" />
                </div>
                <h1 className="text-xl font-bold tracking-tight text-slate-900 dark:text-white">Takvimim</h1>
            </div>
            <div className="hidden md:flex items-center gap-1 bg-slate-100 dark:bg-slate-800 p-1 rounded-lg">
                <Button variant="ghost" size="sm" className="bg-white dark:bg-slate-700 text-primary shadow-sm h-8 px-4">Ay</Button>
                <Button variant="ghost" size="sm" className="text-slate-600 dark:text-slate-400 h-8 px-4">Hafta</Button>
                <Button variant="ghost" size="sm" className="text-slate-600 dark:text-slate-400 h-8 px-4">Gün</Button>
            </div>
        </div>
        
        <div className="flex items-center gap-6">
            <div className="flex items-center gap-2">
                <Button variant="ghost" size="icon" onClick={prevMonth} className="rounded-full"><ChevronLeft className="h-5 w-5" /></Button>
                <span className="text-lg font-semibold w-48 text-center text-slate-900 dark:text-white">
                    {format(currentDate, 'MMMM yyyy', { locale: tr })}
                </span>
                <Button variant="ghost" size="icon" onClick={nextMonth} className="rounded-full"><ChevronRight className="h-5 w-5" /></Button>
            </div>
        </div>

        <div className="flex items-center gap-4">
            <div className="relative hidden sm:block">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
                <Input className="w-64 rounded-full border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 pl-10 pr-4 h-9" placeholder="Görevlerde ara..." />
            </div>
            <Button size="sm" className="bg-primary hover:bg-blue-600"><Plus className="h-4 w-4 mr-2" /> Yeni Görev</Button>
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1 flex flex-col overflow-hidden bg-white dark:bg-slate-950">
        {/* Weekday Headers */}
        <div className="grid grid-cols-7 border-b border-slate-200 dark:border-slate-800">
            {['Pzt', 'Sal', 'Çar', 'Per', 'Cum', 'Cmt', 'Paz'].map(day => (
                <div key={day} className="py-3 text-center text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400 border-r last:border-r-0">
                    {day}
                </div>
            ))}
        </div>

        {/* Days Grid */}
        <div className="flex-1 overflow-y-auto">
            <div className="grid grid-cols-7 h-full bg-slate-200 dark:bg-slate-800 gap-px border-b">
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
                            
                            <div className="flex flex-col gap-1 overflow-y-auto max-h-[100px] no-scrollbar">
                                {dayTasks.map(task => (
                                    <div 
                                        key={task.id}
                                        className={cn(
                                            "border-l-4 px-2 py-1 rounded text-[10px] font-medium truncate cursor-pointer hover:opacity-80 transition-opacity",
                                            task.priority === 'Yüksek' ? "bg-red-50 text-red-700 border-red-500" : 
                                            task.priority === 'Orta' ? "bg-orange-50 text-orange-700 border-orange-500" : 
                                            "bg-blue-50 text-blue-700 border-blue-500"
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

      {/* Detail Footer (Optional placeholder for UI consistency) */}
      <footer className="flex bg-white dark:bg-slate-900 border-t border-slate-200 dark:border-slate-800 p-4 justify-center gap-8">
          <Link href="/tasks" className="flex items-center gap-2 text-sm font-medium text-slate-500 hover:text-primary transition-colors">
              <Kanban className="h-4 w-4" /> Pano Görünümüne Dön
          </Link>
      </footer>
    </div>
  );
}
