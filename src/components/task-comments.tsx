"use client";

import * as React from 'react';
import { collection, getDocs, limit, onSnapshot, orderBy, query, startAfter, type QueryDocumentSnapshot, type DocumentData } from 'firebase/firestore';
import { FileText, Loader2, Paperclip, Send, X } from 'lucide-react';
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

function CommentFiles({ files }: { files: TaskAttachment[] }) {
  const { hasPermission } = useStore();
  if (!hasPermission('view_task_attachments')) return null;
  return <div className="mt-2 grid grid-cols-1 gap-2 sm:grid-cols-2">{files.map(file => <div key={file.id} className="min-w-0 rounded-lg border bg-background p-2">
    <a href={file.url} target="_blank" rel="noopener noreferrer" className="block">{file.contentType === 'application/pdf' ? <div className="flex h-28 flex-col items-center justify-center rounded bg-muted"><FileText className="mb-1 h-7 w-7" /><span className="text-xs">PDF Aç</span></div> : <img loading="lazy" src={file.url} alt={file.description || file.name} className="max-h-48 w-full rounded object-contain" />}<p className="mt-1 truncate text-xs" title={file.name}>{file.name}</p></a>
    <p className="text-[11px] text-muted-foreground">{Math.ceil(file.size / 1024)} KB</p>
    {file.description && <p className="mt-1 whitespace-pre-wrap break-words text-sm">{file.description}</p>}
  </div>)}</div>;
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
  return <div className="space-y-2 rounded-xl border bg-muted/20 p-3">
    <label className="text-sm font-medium" htmlFor={`task-comment-${task.id}`}>Yorum / Rapor Ekle</label>
    <Textarea id={`task-comment-${task.id}`} placeholder="Yorumunuzu yazın veya dosya ekleyin…" rows={3} maxLength={5000} value={text} disabled={busy} onChange={event => setText(event.target.value)} />
    {canAttach && <label className="block text-xs font-medium"><span className="mb-1 flex items-center gap-1"><Paperclip className="h-3.5 w-3.5" />PDF / Görsel · dosya başına 20 MB</span><Input type="file" multiple accept={TASK_FILE_ACCEPT} disabled={busy} aria-label="Yoruma PDF veya görsel ekle" onChange={event => {
      try { const selected = Array.from(event.target.files || []); selected.forEach(taskFileType); if (files.length + selected.length > 10) throw new Error('Bir yoruma en fazla 10 dosya eklenebilir.'); setFiles(previous => [...previous, ...selected.map(file => ({ key: crypto.randomUUID(), file, description: '' }))]); }
      catch (error) { toast({ title: 'Dosya eklenemedi', description: error instanceof Error ? error.message : '', variant: 'destructive' }); }
      event.target.value = '';
    }} /></label>}
    {files.map(item => <div key={item.key} className="space-y-2 rounded-lg border bg-background p-2"><div className="flex items-center gap-2"><span className="min-w-0 flex-1 truncate text-xs">{item.file.name}</span><Button size="icon" variant="ghost" disabled={busy} aria-label={`${item.file.name} dosyasını seçimden kaldır`} onClick={() => setFiles(previous => previous.filter(file => file.key !== item.key))}><X className="h-4 w-4" /></Button></div><Textarea rows={2} maxLength={TASK_ATTACHMENT_DESCRIPTION_LIMIT} value={item.description} disabled={busy} placeholder="Dosya açıklaması" aria-label={`${item.file.name} açıklaması`} onChange={event => setFiles(previous => previous.map(file => file.key === item.key ? { ...file, description: event.target.value } : file))} /></div>)}
    <div className="flex items-center justify-end gap-2">{progress && <span role="status" className="mr-auto text-xs text-muted-foreground">{progress}</span>}<Button variant="ghost" disabled={busy || (!text && !files.length)} onClick={() => { setText(''); setFiles([]); uploaded.current.clear(); id.current = ''; }}>Temizle</Button><Button disabled={busy || (!text.trim() && !files.length)} onClick={() => void send()}>{busy ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Send className="mr-2 h-4 w-4" />}Gönder</Button></div>
  </div>;
}

export function TaskComments({ task, active = true }: { task: Task; active?: boolean }) {
  const { currentUser, hasPermission } = useStore();
  const [loaded, setLoaded] = React.useState<TaskComment[]>([]), [busy, setBusy] = React.useState(false), [error, setError] = React.useState(''), [more, setMore] = React.useState(false);
  const cursor = React.useRef<QueryDocumentSnapshot<DocumentData>>(), initialized = React.useRef(false), version = React.useRef(0), lock = React.useRef(false);
  const allowed = active && hasPermission('view_tasks') && canParticipateInTask(task, currentUser?.id);
  const merge = (next: TaskComment[]) => setLoaded(previous => [...new Map([...previous, ...next].map(item => [item.id, item])).values()]);
  React.useEffect(() => {
    version.current++; initialized.current = false; cursor.current = undefined; lock.current = false; setLoaded([]); setMore(false); setError('');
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
    const run = version.current; lock.current = true; setBusy(true);
    try {
      const snapshot = await getDocs(query(collection(db, 'tasks', task.id, 'comments'), orderBy('timestamp', 'desc'), startAfter(cursor.current), limit(20)));
      if (run !== version.current) return;
      merge(snapshot.docs.map(item => ({ ...item.data(), id: item.id } as TaskComment))); cursor.current = snapshot.docs.at(-1); setMore(snapshot.size === 20); setError('');
    } catch { if (run === version.current) setError('Önceki yorumlar yüklenemedi.'); }
    finally { if (run === version.current) { lock.current = false; setBusy(false); } }
  };
  if (!allowed) return null;
  const comments = [...new Map([...readTaskComments(task.comments), ...loaded].map(item => [item.id, item])).values()].sort((a, b) => String(b.timestamp || '').localeCompare(String(a.timestamp || '')));
  return <section className="space-y-3"><h3 className="text-sm font-semibold">Yorumlar</h3>
    {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
    <div className="max-h-[60dvh] space-y-3 overflow-y-auto rounded-xl border p-3">{comments.map(comment => <article key={comment.id} className="flex min-w-0 items-start gap-2 border-b pb-3 last:border-0 last:pb-0"><Avatar className="h-8 w-8 shrink-0"><AvatarImage src={comment.authorAvatar} /><AvatarFallback>{comment.authorName?.charAt(0) || '?'}</AvatarFallback></Avatar><div className="min-w-0 flex-1"><div className="flex flex-wrap items-center justify-between gap-1"><span className="text-sm font-semibold">{comment.authorName}</span><time className="text-[11px] text-muted-foreground">{comment.timestamp ? new Date(comment.timestamp).toLocaleString('tr-TR', { timeZone: 'Asia/Famagusta' }) : 'Tarih bilgisi yok'}</time></div>{comment.text && <p className="mt-1 whitespace-pre-wrap break-words text-sm">{comment.text}</p>}{!!comment.attachments?.length && <CommentFiles files={comment.attachments} />}</div></article>)}{!comments.length && <p className="text-center text-sm text-muted-foreground">Henüz yorum yok.</p>}{more && <Button className="w-full" variant="outline" disabled={busy} onClick={() => void older()}>Önceki yorumları göster</Button>}</div>
    <TaskCommentComposer key={task.id} task={task} />
  </section>;
}
