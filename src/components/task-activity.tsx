"use client";
import { useStore } from '@/lib/store';
import * as React from 'react';
import { collection, getDocs, limit, orderBy, query, startAfter, type QueryDocumentSnapshot, type DocumentData } from 'firebase/firestore';
import { db } from '@/lib/firebase/config';
import { taskActivityDetails, type TaskActivity } from '@/lib/task-activity';
import { Button } from '@/components/ui/button';

export function TaskActivityLog({ taskId }: { taskId: string }) {
  const { hasPermission } = useStore();
  const allowed = hasPermission('view_task_history');
  const [rows, setRows] = React.useState<TaskActivity[]>([]);
  const [busy, setBusy] = React.useState(false);
  const [error, setError] = React.useState('');
  const [more, setMore] = React.useState(false);
  const [expanded, setExpanded] = React.useState(false);
  const cursor = React.useRef<QueryDocumentSnapshot<DocumentData>>();
  const version = React.useRef(0);
  const lock = React.useRef(false);
  const stop = React.useRef(false);
  const pendingRefresh = React.useRef(false);
  const load = async (reset = false) => {
    if (!allowed || lock.current) return; lock.current = true;
    const run = version.current; stop.current = false;
    if (!reset) setExpanded(true);
    setBusy(true); setError('');
    try {
      const pageSize = reset ? 5 : 50;
      do {
        const snapshot = await getDocs(query(collection(db, 'tasks', taskId, 'activity'), orderBy('timestamp', 'desc'), ...(reset || !cursor.current ? [] : [startAfter(cursor.current)]), limit(pageSize)));
        if (run !== version.current || stop.current) return;
        cursor.current = snapshot.docs.at(-1); setMore(snapshot.size === pageSize);
        const next = snapshot.docs.map(item => ({ ...item.data(), id: item.id } as TaskActivity));
        setRows(previous => reset ? next : [...new Map([...previous, ...next].map(item => [item.id, item])).values()]);
        if (reset) setExpanded(false);
        if (reset || snapshot.size < pageSize) break;
      } while (!stop.current);
    } catch { if (run === version.current) setError('İşlem geçmişi yüklenemedi.'); }
    finally { if (run === version.current) { setBusy(false); lock.current = false; if (pendingRefresh.current) { pendingRefresh.current = false; void load(true); } } }
  };
  React.useEffect(() => {
    version.current++; lock.current = false; pendingRefresh.current = false; cursor.current = undefined; setRows([]); setMore(false); setExpanded(false); void load(true);
    const refresh = (event: Event) => { if (!allowed || (event as CustomEvent<string>).detail !== taskId) return; if (lock.current) { pendingRefresh.current = true; stop.current = true; } else void load(true); };
    window.addEventListener('medef:task-activity', refresh);
    return () => { version.current++; stop.current = true; pendingRefresh.current = false; window.removeEventListener('medef:task-activity', refresh); };
  }, [taskId, allowed]);
  if (!allowed) return null;
  return <section className="space-y-3 rounded-xl border bg-muted/20 p-3 sm:p-4" aria-label="Görev işlem geçmişi">
    <div className="flex items-center justify-between"><h3 className="text-sm font-semibold">İşlem Geçmişi</h3><Button size="sm" variant="ghost" disabled={busy} onClick={() => void load(true)}>Yenile</Button></div>
    <ol className="max-h-72 space-y-3 overflow-y-auto">{(expanded ? rows : rows.slice(0, 5)).map(row => <li key={row.id} className="border-l-2 pl-3 text-sm"><div className="font-medium">{row.actorName} · {row.action}</div><p className="whitespace-pre-wrap break-words text-xs text-muted-foreground">{taskActivityDetails(row)}</p><time className="text-[11px] text-muted-foreground">{new Date(row.timestamp).toLocaleString('tr-TR', { timeZone: 'Asia/Famagusta' })}</time></li>)}</ol>
    {!rows.length && !busy && !error && <p className="text-xs text-muted-foreground">Bu görev için henüz işlem geçmişi kaydı yok.</p>}
    {error && <p className="text-sm text-destructive">{error}</p>}
    {!expanded && (more || rows.length > 5) && <Button variant="outline" size="sm" disabled={busy} onClick={() => { if (more) void load(); else setExpanded(true); }}>Tümünü göster</Button>}
    {expanded && <Button variant="outline" size="sm" onClick={() => { stop.current = true; setExpanded(false); }}>Son 5 kaydı göster</Button>}
    {expanded && more && error && <Button variant="ghost" size="sm" disabled={busy} onClick={() => void load()}>Yüklemeye devam et</Button>}
    {busy && <p role="status" className="text-xs text-muted-foreground">Yükleniyor… {expanded && `${rows.length} işlem`}</p>}
  </section>;
}
