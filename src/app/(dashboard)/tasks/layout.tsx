"use client";

import { usePathname } from 'next/navigation';
import { useEffect } from 'react';
import { useStore } from '@/lib/store';

export default function TasksLayout({ children }: { children: React.ReactNode }) {
  const { currentUser, hasPermission, fetchTasks } = useStore();
  const pathname = usePathname();
  const canView = hasPermission('view_tasks');
  useEffect(() => { if (!canView) void fetchTasks(); }, [canView, fetchTasks]);
  const allowed = !!currentUser && hasPermission('view_tasks') &&
    (pathname !== '/tasks/calendar' || hasPermission('view_task_calendar'));
  if (!allowed) return <div role="alert" className="rounded-xl border p-6 text-sm">Bu sayfayı görüntüleme yetkiniz bulunmuyor.</div>;
  return children;
}
