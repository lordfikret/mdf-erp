"use client";

import * as React from 'react';
import { collection, getDocs, limit, onSnapshot, orderBy, query, startAfter, type QueryDocumentSnapshot, type DocumentData } from 'firebase/firestore';
import { FileText, Loader2, MessageSquare, Paperclip, Send, X } from 'lucide-react';
import { useStore } from '@/lib/store';
import { db } from '@/lib/firebase/config';
import type { Task, TaskAttachment, TaskComment } from '@/lib/data';
import { readTaskComments } from '@/lib/task-comments-data';
import { canParticipateInTask } from '@/lib/task-access';
import { taskFileType, TASK_FILE_ACCEPT } from '@/lib/task-files';
import { uploadTaskFile } from '@/lib/task-file-upload';
import { normalizeTaskAttachmentDescription, TASK_ATTACHMENT_DESCRIPTION_LIMIT } from '@/lib/task-attachment-description';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { useToast } from '@/hooks/use-toast';
import { TaskFileTile } from '@/components/task-file-tile';

function CommentFiles({ files }: { files: TaskAttachment[] }) {
  const { hasPermission } = useStore();
  if (!hasPermission('view_task_attachments')) return null;
  return <div className="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-3">{files.map(file => <TaskFileTile key={file.id} file={file} />)}</div>;
}

export function TaskCommentJump({ task }: { task: Task }) {
  const { currentUser, hasPermission } = useStore();
  if (!hasPermission('view_tasks') || !hasPermission('comment_tasks') || !canParticipateInTask(task, currentUser?.id)) return null;
  return <Button type="button" variant="outline" size="sm" className="gap-2 border-primary/30 bg-primary/5 text-primary" onClick={() => {
    const field = document.getElementById(`task-comment-${task.id}`);
    if (field instanceof HTMLTextAreaElement) { field.focus({ preventScroll: true }); field.scrollIntoView({ block: 'center' }); }
  }}><MessageSquare className="h-4 w-4" aria-hidden="true" />Yorum yaz</Button>;
}

function TaskCommentComposer({ task }: { task: Task }) {
  const { currentUser, hasPermission, addComment } = useStore();
  const { toast } = useToast();
  const [text, setText] = React.useState('');
  const [files, setFiles] = React.useState<{ key: string; file: File; description: string }[]>([]);
  const [busy, setBusy] = React.useState(false);
  const [progress, setProgress] = React.useState('');
  const lock = React.useRef(false), id = React.useRef(''), uploaded = React.useRef(new Map<string, TaskAttachment>()), alive = React.useRef(true);
  const canComment = !!currentUser && hasPermission('comment_tasks') && canParticipateInTask(task, currentUser.id);
  const canAttach = canComment && hasPermission('attach_task_comment_files') && hasPermission('view_task_attachments');
  const session = React.useRef({ id: currentUser?.id, canComment, canAttach });
  session.current = { id: currentUser?.id, canComment, canAttach };
  React.useEffect(() => { alive.current = true; return () => { alive.current = false; }; }, []);
  if (!canComment || !currentUser) return null;
  const send = async () => {
    if (lock.current || (!text.trim() && !files.length)) return;
    lock.current = true; setBusy(true);
    const actor = currentUser;
    id.current ||= crypto.randomUUID();
    try {
      if (files.length && !canAttach) throw new Error('Yoruma dosya ekleme yetkiniz yok.');
      files.forEach(item => { taskFileType(item.file); normalizeTaskAttachmentDescription(item.description); });
      const attachments: TaskAttachment[] = [];
      for (let index = 0; index < files.length; index++) {
        const pending = files[index];
        setProgress(`Dosya hazırlanıyor · ${index + 1}/${files.length}`);
        let file = uploaded.current.get(pending.key);
        if (!file) { file = await uploadTaskFile(pending.file, `${task.id}/comments/${id.current}`, actor.name, pending.description); uploaded.current.set(pending.key, file); }
        attachments.push({ ...file, description: normalizeTaskAttachmentDescription(pending.description) });
      }
      if (!alive.current || session.current.id !== actor.id || !session.current.canComment || (files.length && !session.current.canAttach)) throw new Error('Oturum veya yetki değişti. Görevi yeniden açın.');
      setProgress('Yorum kaydediliyor…');
      await addComment(task.id, text.trim(), { id: id.current, attachments });
      if (alive.current) { setText(''); setFiles([]); uploaded.current.clear(); id.current = ''; toast({ title: 'Yorum kaydedildi' }); }
    } catch (error) {
      if (alive.current) toast({ title: 'Yorum kaydedilemedi', description: error instanceof Error ? error.message : 'Tekrar deneyin.', variant: 'destructive' });
      // Kesinleşmemiş bir yanıt, kaydın başarısız olduğu anlamına gelmez.
      // Dosyaları silmeyin; tekrar denemede aynı yorum kimliği/dosyalar kullanılır.
    } finally { lock.current = false; if (alive.current) { setBusy(false); setProgress(''); } }
  };
  return <div className="space-y-2 rounded-lg border border-primary/25 bg-primary/5 p-3">
    <label className="block text-sm font-semibold" htmlFor={`task-comment-${task.id}`}>Yorum yaz</label>
    <Textarea id={`task-comment-${task.id}`} className="min-h-20 resize-y bg-background" placeholder="Görevle ilgili yorumunuzu yazın…" rows={3} maxLength={5000} value={text} disabled={busy} onChange={event => setText(event.target.value)} />
    <div className={canAttach ? 'grid grid-cols-2 items-end gap-2' : 'flex justify-end'}>
    {canAttach && <div className="min-w-0"><Input id={`task-comment-files-${task.id}`} className="peer sr-only" type="file" multiple accept={TASK_FILE_ACCEPT} disabled={busy} aria-label="Yoruma dosya veya görsel ekle" onChange={event => {
      try { const selected = Array.from(event.target.files || []); selected.forEach(taskFileType); if (files.length + selected.length > 10) throw new Error('Bir yoruma en fazla 10 dosya eklenebilir.'); setFiles(previous => [...previous, ...selected.map(file => ({ key: crypto.randomUUID(), file, description: '' }))]); }
      catch (error) { toast({ title: 'Dosya eklenemedi', description: error instanceof Error ? error.message : '', variant: 'destructive' }); }
      event.target.value = '';
    }} /><label htmlFor={`task-comment-files-${task.id}`} title="Dosya başına 20 MB" className="flex min-h-9 cursor-pointer items-center gap-1.5 rounded-md border bg-background px-2 text-xs font-medium peer-focus-visible:ring-2 peer-focus-visible:ring-ring peer-disabled:cursor-not-allowed peer-disabled:opacity-50"><Paperclip className="h-4 w-4 shrink-0" aria-hidden="true" /><span>{files.length ? `${files.length} ek · Dosya ekle` : 'Dosya ekle'}</span></label></div>}
    <div className="grid grid-cols-2 gap-1"><Button className="h-9 min-w-0 px-2 text-xs sm:px-3 sm:text-sm" variant="ghost" disabled={busy || (!text && !files.length)} onClick={() => { setText(''); setFiles([]); uploaded.current.clear(); id.current = ''; }}>Temizle</Button><Button className="h-9 min-w-0 px-2 text-xs sm:px-3 sm:text-sm" aria-label="Gönder" disabled={busy || (!text.trim() && !files.length)} onClick={() => void send()}>{busy ? <Loader2 className="h-4 w-4 animate-spin sm:mr-1" /> : <Send className="mr-1 hidden h-4 w-4 sm:block" />}<span className={busy ? 'hidden sm:inline' : ''}>Gönder</span></Button></div>
    </div>
    {progress && <span role="status" className="block text-xs text-muted-foreground">{progress}</span>}
    {files.map(item => <div key={item.key} className="space-y-2 rounded-lg border bg-background p-2"><div className="flex items-center gap-2"><span className="min-w-0 flex-1 truncate text-xs">{item.file.name}</span><Button size="icon" variant="ghost" disabled={busy} aria-label={`${item.file.name} dosyasını seçimden kaldır`} onClick={() => setFiles(previous => previous.filter(file => file.key !== item.key))}><X className="h-4 w-4" /></Button></div><Textarea rows={2} maxLength={TASK_ATTACHMENT_DESCRIPTION_LIMIT} value={item.description} disabled={busy} placeholder="Dosya açıklaması" aria-label={`${item.file.name} açıklaması`} onChange={event => setFiles(previous => previous.map(file => file.key === item.key ? { ...file, description: event.target.value } : file))} /></div>)}
  </div>;
}

export function TaskComments({ task, active = true }: { task: Task; active?: boolean }) {
  const { currentUser, hasPermission } = useStore();
  const [loaded, setLoaded] = React.useState<TaskComment[]>([]), [busy, setBusy] = React.useState(false), [error, setError] = React.useState(''), [more, setMore] = React.useState(false);
  const cursor = React.useRef<QueryDocumentSnapshot<DocumentData>>(), initialized = React.useRef(false), version = React.useRef(0), lock = React.useRef(false);
  const viewport = React.useRef<HTMLDivElement>(null), followTail = React.useRef(true), firstScroll = React.useRef(true), newest = React.useRef('');
  const anchor = React.useRef<{ id?: string; offset: number; height: number; top: number; ready: boolean }>();
  const allowed = active && hasPermission('view_tasks') && canParticipateInTask(task, currentUser?.id);
  const merge = (next: TaskComment[]) => setLoaded(previous => [...new Map([...previous, ...next].map(item => [item.id, item])).values()]);
  React.useEffect(() => {
    version.current++; initialized.current = false; cursor.current = undefined; lock.current = false; setLoaded([]); setMore(false); setError('');
    followTail.current = true; firstScroll.current = true; newest.current = ''; anchor.current = undefined;
    if (!allowed) return;
    const run = version.current;
    setBusy(false);
    const unsubscribe = onSnapshot(query(collection(db, 'tasks', task.id, 'comments'), orderBy('timestamp', 'desc'), limit(20)), snapshot => {
      if (run !== version.current) return;
      merge(readTaskComments(snapshot.docs.map(item => ({ ...item.data(), id: item.id } as TaskComment))));
      if (!initialized.current && !snapshot.metadata.fromCache) { cursor.current = snapshot.docs.at(-1); setMore(snapshot.size === 20); initialized.current = true; }
      setError('');
    }, () => { if (run === version.current) setError('Yorumlar yüklenemedi. Görevi yeniden açıp deneyin.'); });
    return () => { version.current++; unsubscribe(); };
  }, [task.id, allowed]);
  const older = async () => {
    if (!cursor.current || lock.current || !allowed) return;
    const node = viewport.current;
    if (node) {
      const bounds = node.getBoundingClientRect();
      const row = [...node.querySelectorAll<HTMLElement>('[data-comment-id]')].find(row => row.getBoundingClientRect().bottom > bounds.top);
      anchor.current = { id: row?.dataset.commentId, offset: row ? row.getBoundingClientRect().top - bounds.top : 0, height: node.scrollHeight, top: node.scrollTop, ready: false };
    }
    const run = version.current; lock.current = true; setBusy(true);
    try {
      const snapshot = await getDocs(query(collection(db, 'tasks', task.id, 'comments'), orderBy('timestamp', 'desc'), startAfter(cursor.current), limit(20)));
      if (run !== version.current) return;
      if (anchor.current) anchor.current.ready = true;
      merge(snapshot.docs.map(item => ({ ...item.data(), id: item.id } as TaskComment))); cursor.current = snapshot.docs.at(-1); setMore(snapshot.size === 20); setError('');
    } catch { if (run === version.current) { anchor.current = undefined; setError('Önceki yorumlar yüklenemedi.'); } }
    finally { if (run === version.current) { lock.current = false; setBusy(false); } }
  };
  const comments = React.useMemo(() => [...new Map([...readTaskComments(task.comments), ...loaded].map(item => [item.id, item])).values()].sort((a, b) => String(a.timestamp || '').localeCompare(String(b.timestamp || '')) || a.id.localeCompare(b.id)), [task.comments, loaded]);
  React.useLayoutEffect(() => {
    const node = viewport.current;
    if (!node || !allowed || !comments.length) return;
    const latest = comments.at(-1)!;
    if (anchor.current?.ready) {
      const saved = anchor.current, row = [...node.querySelectorAll<HTMLElement>('[data-comment-id]')].find(row => row.dataset.commentId === saved.id);
      node.scrollTop = row ? node.scrollTop + row.getBoundingClientRect().top - node.getBoundingClientRect().top - saved.offset : saved.top + node.scrollHeight - saved.height;
      anchor.current = undefined;
    } else if (!anchor.current && (firstScroll.current || followTail.current || (newest.current !== latest.id && latest.authorId === currentUser?.id))) {
      node.scrollTop = node.scrollHeight;
    }
    firstScroll.current = false; newest.current = latest.id;
  }, [comments, allowed, currentUser?.id]);
  React.useEffect(() => {
    const node = viewport.current;
    if (!node || !comments.length) return;
    const measure = () => {
      const rows = [...node.querySelectorAll<HTMLElement>('[data-comment-id]')].slice(-4);
      if (!rows.length) return;
      const height = rows.at(-1)!.getBoundingClientRect().bottom - rows[0].getBoundingClientRect().top + 24;
      node.style.maxHeight = `${Math.min(height, window.innerHeight * .55, 600)}px`;
      if (followTail.current) node.scrollTop = node.scrollHeight;
    };
    measure();
    const observer = new ResizeObserver(measure);
    node.querySelectorAll<HTMLElement>('[data-comment-id]').forEach(row => observer.observe(row));
    window.addEventListener('resize', measure);
    return () => { observer.disconnect(); window.removeEventListener('resize', measure); };
  }, [comments]);
  if (!allowed) return null;
  return <section className="min-w-0 space-y-3 rounded-xl border bg-card p-3 sm:p-4" aria-label="Yorumlar"><h3 className="flex items-center gap-2 text-base font-semibold"><MessageSquare className="h-4 w-4 text-primary" aria-hidden="true" />Yorumlar</h3>
    {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
    <div ref={viewport} role="log" aria-label="Görev yorumları" aria-live="polite" className={comments.length ? "max-h-[55dvh] space-y-3 overflow-y-auto overscroll-contain rounded-xl border p-3" : "rounded-xl border px-3 py-2"} onScroll={event => { const node = event.currentTarget; followTail.current = node.scrollHeight - node.scrollTop - node.clientHeight < 48; if (node.scrollTop <= 24 && more && initialized.current && !firstScroll.current) void older(); }}>{more && <Button className="w-full" variant="outline" disabled={busy} onClick={() => void older()}>{busy ? "Önceki yorumlar yükleniyor…" : "Önceki yorumları göster"}</Button>}{comments.map(comment => <article key={comment.id} data-comment-id={comment.id} className="flex min-w-0 items-start gap-2 border-b pb-3 last:border-0 last:pb-0"><Avatar className="h-8 w-8 shrink-0"><AvatarImage src={comment.authorAvatar} /><AvatarFallback>{comment.authorName?.charAt(0) || '?'}</AvatarFallback></Avatar><div className="min-w-0 flex-1"><div className="flex flex-wrap items-center justify-between gap-1"><span className="text-sm font-semibold">{comment.authorName}</span><time className="text-[11px] text-muted-foreground">{comment.timestamp ? new Date(comment.timestamp).toLocaleString('tr-TR', { timeZone: 'Asia/Famagusta' }) : 'Tarih bilgisi yok'}</time></div>{comment.text && <p className="mt-1 whitespace-pre-wrap break-words text-sm">{comment.text}</p>}{!!comment.attachments?.length && <CommentFiles files={comment.attachments} />}</div></article>)}{!comments.length && <p className="text-center text-sm text-muted-foreground">Henüz yorum yok.</p>}</div>
    <TaskCommentComposer key={task.id} task={task} />
  </section>;
}
