"use client";
import * as React from 'react';
import { collection, getDocs, limit, orderBy, query, startAfter, type QueryDocumentSnapshot, type DocumentData } from 'firebase/firestore';
import { db } from '@/lib/firebase/config';
import { useStore } from '@/lib/store';
import { canDiscussTask } from '@/lib/task-access';
import { readTaskComments } from '@/lib/task-comments-data';
import type { Task, TaskAttachment } from '@/lib/data';
import { TaskFileTile } from '@/components/task-file-tile';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';

export function TaskFileLibrary({ task }: { task: Task }) {
  const { currentUser, hasPermission } = useStore();
  const [open, setOpen] = React.useState(false), [busy, setBusy] = React.useState(false), [more, setMore] = React.useState(false), [error, setError] = React.useState(''), [search, setSearch] = React.useState('');
  const [loaded, setLoaded] = React.useState<TaskAttachment[]>([]);
  const cursor = React.useRef<QueryDocumentSnapshot<DocumentData>>(), lock = React.useRef(false), version = React.useRef(0);
  const allowed = hasPermission('view_tasks') && hasPermission('view_task_attachments') && canDiscussTask(task, currentUser?.id);
  const load = React.useCallback(async (reset = false) => {
    if (lock.current || !allowed) return;
    lock.current = true; setBusy(true); const request = version.current;
    try {
      const page = await getDocs(query(collection(db, 'tasks', task.id, 'comments'), orderBy('timestamp', 'desc'), ...(!reset && cursor.current ? [startAfter(cursor.current)] : []), limit(50)));
      if (request !== version.current) return;
      const files = readTaskComments(page.docs.map(doc => ({ ...doc.data(), id: doc.id }))).flatMap(comment => (comment.attachments || []).map(file => ({ ...file, uploadedBy: file.uploadedBy || comment.authorName })));
      setLoaded(previous => [...new Map([...previous, ...files].map(file => [file.storagePath || file.id, file])).values()]);
      cursor.current = page.docs.at(-1); setMore(page.size === 50); setError('');
    } catch { if (request === version.current) setError('Dosya listesi yüklenemedi.'); }
    finally { lock.current = false; if (request === version.current) setBusy(false); }
  }, [task.id, allowed]);
  React.useEffect(() => { if (open && allowed) void load(true); }, [open, task.commentAttachmentCount, load]);
  React.useEffect(() => () => { version.current++; }, []);
  if (!allowed) return null;
  const files = [...new Map([...(task.attachments || []), ...readTaskComments(task.comments).flatMap(comment => comment.attachments || []), ...loaded].map(file => [file.storagePath || file.id, file])).values()].filter(file => file.name.toLocaleLowerCase('tr').includes(search.trim().toLocaleLowerCase('tr')));
  return <section className="space-y-2 rounded-xl border p-3"><Button type="button" variant="ghost" className="h-auto w-full justify-between p-0 text-sm font-semibold" aria-expanded={open} onClick={() => setOpen(value => !value)}>Tüm Dosyalar<span className="text-xs text-muted-foreground">{open ? 'Kapat' : 'Aç'}</span></Button>
    {open && <><Input aria-label="Görevin tüm dosyalarında ara" placeholder="Dosya adına göre ara" value={search} onChange={event => setSearch(event.target.value)} /><div className="grid max-h-[50dvh] grid-cols-2 gap-2 overflow-y-auto sm:grid-cols-3">{files.map(file => <TaskFileTile key={file.storagePath || file.id} file={file} />)}</div>{!files.length && !busy && <p className="text-xs text-muted-foreground">Dosya bulunamadı.</p>}{error && <p role="alert" className="text-xs text-destructive">{error}</p>}{(more || error) && <Button size="sm" variant="outline" disabled={busy} onClick={() => void load(!cursor.current)}>Diğer yorum dosyalarını getir</Button>}{busy && <p role="status" className="text-xs text-muted-foreground">Dosyalar listeleniyor…</p>}</>}
  </section>;
}
