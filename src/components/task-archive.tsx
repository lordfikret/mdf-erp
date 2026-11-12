"use client";
import * as React from 'react';
import type { Task } from '@/lib/data';
import { taskArchiveMatches } from '@/lib/task-archive';
import { TaskListRow } from '@/components/task-list-row';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { useTaskFileSearch } from '@/hooks/use-task-file-search';

export function TaskArchive({ tasks, onOpenDetails }: { tasks: Task[]; onOpenDetails: (task: Task) => void }) {
  const [search, setSearch] = React.useState(''), [from, setFrom] = React.useState(''), [to, setTo] = React.useState('');
  const [includeUndated, setIncludeUndated] = React.useState(true), [page, setPage] = React.useState(1);
  const archiveTasks = React.useMemo(() => tasks.filter(task => task.status === 'Done'), [tasks]);
  const fileSearch = useTaskFileSearch(archiveTasks, search);
  React.useEffect(() => setPage(1), [search, from, to, includeUndated]);
  const results = React.useMemo(() => tasks.filter(task => taskArchiveMatches(task, { search, from, to, includeUndated, fileNames: fileSearch.names.get(task.id), includeFiles: fileSearch.allowed })).sort((a, b) => (b.completedAt || '').localeCompare(a.completedAt || '') || String(b.createdAt || '').localeCompare(String(a.createdAt || '')) || a.id.localeCompare(b.id)), [tasks, search, from, to, includeUndated, fileSearch.names, fileSearch.allowed]);
  const pages = Math.max(1, Math.ceil(results.length / 25)), current = Math.min(page, pages);
  return <section className="space-y-3" aria-label="Tamamlanan görev arşivi">
    <div className="space-y-3 rounded-xl border bg-card p-3 sm:p-4"><div className="flex flex-wrap items-center justify-between gap-2"><h2 className="font-semibold">Tamamlanan Görevler</h2><span className="text-sm text-muted-foreground">{results.length} kayıt</span></div>
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-[2fr_1fr_1fr]"><div className="space-y-1"><Label htmlFor="archive-search">Görev / Kişi Ara</Label><Input id="archive-search" value={search} onChange={event => setSearch(event.target.value)} placeholder="Görev başlığı, açıklama veya kişi" /></div><div className="space-y-1"><Label htmlFor="archive-from">Tamamlanma · Başlangıç</Label><Input id="archive-from" type="date" value={from} onChange={event => setFrom(event.target.value)} /></div><div className="space-y-1"><Label htmlFor="archive-to">Tamamlanma · Bitiş</Label><Input id="archive-to" type="date" value={to} onChange={event => setTo(event.target.value)} /></div></div>
      <div className="flex flex-wrap items-center justify-between gap-2"><label className="flex items-center gap-2 text-xs"><input type="checkbox" checked={includeUndated} onChange={event => setIncludeUndated(event.target.checked)} />Tamamlanma tarihi olmayan eski görevleri de göster</label><Button variant="ghost" size="sm" onClick={() => { setSearch(''); setFrom(''); setTo(''); setIncludeUndated(true); }}>Filtreleri temizle</Button></div>
      {from && to && from > to && <p role="alert" className="text-sm text-destructive">Başlangıç tarihi bitiş tarihinden sonra olamaz.</p>}
    </div>
    <div className="max-h-[70dvh] space-y-2 overflow-y-auto pr-1">{results.slice((current - 1) * 25, current * 25).map(task => <TaskListRow key={task.id} task={task} completedDate onOpenDetails={() => onOpenDetails(task)} />)}{!results.length && <p className="rounded-xl border p-6 text-center text-sm text-muted-foreground">Bu filtrelerde tamamlanan görev bulunamadı.</p>}</div>
    <div className="flex items-center justify-end gap-3"><span className="text-xs text-muted-foreground">{current} / {pages} · 25 kayıt / sayfa</span><Button size="sm" variant="outline" disabled={current <= 1} onClick={() => setPage(current - 1)}>Önceki</Button><Button size="sm" variant="outline" disabled={current >= pages} onClick={() => setPage(current + 1)}>Sonraki</Button></div>
  </section>;
}
