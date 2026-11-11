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
  const cursor = React.useRef<QueryDocumentSnapshot<DocumentData>>();
  const version = React.useRef(0);
  const lock = React.useRef(false);
  const load = async (reset = false) => {
    if (!allowed || lock.current) return; lock.current = true;
    const run = version.current;
    setBusy(true); setError('');
    try {
      const snapshot = await getDocs(query(collection(db, 'tasks', taskId, 'activity'), orderBy('timestamp', 'desc'), ...(reset || !cursor.current ? [] : [startAfter(cursor.current)]), limit(50)));
      if (run !== version.current) return;
      cursor.current = snapshot.docs.at(-1); setMore(snapshot.size === 50);
      const next = snapshot.docs.map(item => ({ ...item.data(), id: item.id } as TaskActivity));
      setRows(previous => reset ? next : [...previous, ...next]);
    } catch { if (run === version.current) setError('İşlem geçmişi yüklenemedi.'); }
    finally { if (run === version.current) { setBusy(false); lock.current = false; } }
  };
  React.useEffect(() => { version.current++; lock.current = false; cursor.current = undefined; setRows([]); void load(true); return () => { version.current++; }; }, [taskId, allowed]);
  if (!allowed) return null;
  return <section className="space-y-3 rounded-xl border bg-muted/20 p-3 sm:p-4" aria-label="Görev işlem geçmişi">
    <div className="flex items-center justify-between"><h3 className="text-sm font-semibold">İşlem Geçmişi</h3><Button size="sm" variant="ghost" disabled={busy} onClick={() => void load(true)}>Yenile</Button></div>
    <ol className="max-h-72 space-y-3 overflow-y-auto">{rows.map(row => <li key={row.id} className="border-l-2 pl-3 text-sm"><div className="font-medium">{row.actorName} · {row.action}</div><p className="whitespace-pre-wrap break-words text-xs text-muted-foreground">{taskActivityDetails(row)}</p><time className="text-[11px] text-muted-foreground">{new Date(row.timestamp).toLocaleString('tr-TR', { timeZone: 'Asia/Famagusta' })}</time></li>)}</ol>
    {!rows.length && !busy && !error && <p className="text-xs text-muted-foreground">Bu görev için henüz işlem geçmişi kaydı yok.</p>}
    {error && <p className="text-sm text-destructive">{error}</p>}
    {more && <Button variant="outline" size="sm" disabled={busy} onClick={() => void load()}>Önceki işlemler</Button>}
    {busy && <p className="text-xs text-muted-foreground">Yükleniyor…</p>}
  </section>;
}
