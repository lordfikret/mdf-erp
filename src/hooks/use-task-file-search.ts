"use client";
import * as React from 'react';
import { collection, getDocs, limit, orderBy, query, startAfter, type QueryDocumentSnapshot, type DocumentData } from 'firebase/firestore';
import { db } from '@/lib/firebase/config';
import { useStore } from '@/lib/store';
import type { Task } from '@/lib/data';
import { readTaskComments } from '@/lib/task-comments-data';
import { canParticipateInTask } from '@/lib/task-access';

/** Read metadata only, on explicit search; never download attachments or rewrite old records. */
export function useTaskFileSearch(tasks: Task[], search: string) {
  const { currentUser, hasPermission } = useStore();
  const cache = React.useRef(new Map<string, { revision: string; names: string[] }>());
  const owner = React.useRef(currentUser?.id);
  const [version, setVersion] = React.useState(0), [loading, setLoading] = React.useState(false), [error, setError] = React.useState('');
  if (owner.current !== currentUser?.id) { cache.current.clear(); owner.current = currentUser?.id; }
  const allowed = hasPermission('view_task_attachments');
  React.useEffect(() => {
    let cancelled = false;
    if (!search.trim() || !allowed || !currentUser) { setLoading(false); setError(''); return; }
    const timer = setTimeout(() => void (async () => {
      setLoading(true); setError('');
      try {
        for (const task of tasks) {
          if (cancelled) break;
          if (!canParticipateInTask(task, currentUser.id) || !task.commentAttachmentCount) continue;
          const revision = `${task.commentCount || 0}:${task.commentAttachmentCount}`;
          if (cache.current.get(task.id)?.revision === revision) continue;
          const names: string[] = []; let cursor: QueryDocumentSnapshot<DocumentData> | undefined;
          while (!cancelled) {
            const base = collection(db, 'tasks', task.id, 'comments');
            const page = await getDocs(query(base, orderBy('timestamp', 'desc'), ...(cursor ? [startAfter(cursor)] : []), limit(50)));
            readTaskComments(page.docs.map(doc => ({ ...doc.data(), id: doc.id }))).forEach(comment => names.push(...(comment.attachments || []).map(file => file.name)));
            if (page.size < 50) break;
            cursor = page.docs.at(-1);
          }
          if (!cancelled) { cache.current.set(task.id, { revision, names }); setVersion(value => value + 1); }
        }
      } catch { if (!cancelled) setError('Bazı yorum dosyalarının adları aranamadı.'); }
      finally { if (!cancelled) setLoading(false); }
    })(), 500);
    return () => { cancelled = true; clearTimeout(timer); };
  }, [tasks, search, currentUser?.id, allowed]);
  const names = React.useMemo(() => new Map(tasks.map(task => [task.id, allowed ? [...readTaskComments(task.comments).flatMap(comment => (comment.attachments || []).map(file => file.name)), ...(cache.current.get(task.id)?.names || [])] : []])), [tasks, version, allowed, currentUser?.id]);
  return { names, loading, error, allowed };
}
