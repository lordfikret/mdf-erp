"use client";

import * as React from 'react';
import { doc, runTransaction } from 'firebase/firestore';
import { ref, deleteObject } from 'firebase/storage';
import { db, storage } from '@/lib/firebase/config';
import { useStore } from '@/lib/store';
import type { Task } from '@/lib/data';
import { discardTaskFiles, uploadTaskFile } from '@/lib/task-file-upload';
import { TASK_FILE_ACCEPT } from '@/lib/task-files';
import { canEditTask } from '@/lib/task-access';
import { taskActivity } from '@/lib/task-activity';
import { collection } from 'firebase/firestore';
import { FileText } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { changeTaskAttachmentDescription, TASK_ATTACHMENT_DESCRIPTION_LIMIT } from '@/lib/task-attachment-description';
import { useToast } from '@/hooks/use-toast';

type Attachment = NonNullable<Task['attachments']>[number];
function AttachmentDescription({ attachment, canManage, busy, onSave }: { attachment: Attachment; canManage: boolean; busy: boolean; onSave: (description: string, expected: string) => Promise<boolean> }) {
  const [editing, setEditing] = React.useState(false);
  const [text, setText] = React.useState('');
  const [expected, setExpected] = React.useState('');
  if (editing && canManage) return <div className="mt-2 space-y-2">
    <Textarea aria-label={`${attachment.name} açıklaması`} rows={3} maxLength={TASK_ATTACHMENT_DESCRIPTION_LIMIT} value={text} disabled={busy} onChange={event => setText(event.target.value)} placeholder="Dosya / görsel açıklaması" />
    <div className="flex flex-wrap gap-1"><Button size="sm" disabled={busy} onClick={async () => { if (await onSave(text, expected)) setEditing(false); }}>Kaydet</Button><Button size="sm" variant="ghost" disabled={busy} onClick={() => setEditing(false)}>İptal</Button></div>
  </div>;
  return <div className="mt-2 space-y-1">
    {attachment.description && <p className="whitespace-pre-wrap break-words text-sm">{attachment.description}</p>}
    {canManage && <Button size="sm" variant="ghost" className="h-auto px-0 py-1 text-xs" disabled={busy} onClick={() => { setText(attachment.description || ''); setExpected(attachment.description || ''); setEditing(true); }}>{attachment.description ? 'Açıklamayı düzenle' : 'Açıklama ekle'}</Button>}
  </div>;
}

export function TaskAttachments({ task }: { task: Task }) {
  const { currentUser, hasPermission } = useStore();
  const [busy, setBusy] = React.useState(false);
  const lock = React.useRef(false);
  const { toast } = useToast();
  const canManage = canEditTask(task, currentUser?.id, hasPermission('manage_task_attachments'));
  const saveDescription = async (attachment: Attachment, description: string, expected: string) => {
    if (!currentUser || !canManage || lock.current) return false;
    lock.current = true; setBusy(true);
    try {
      await runTransaction(db, async transaction => {
        const target = doc(db, 'tasks', task.id), snapshot = await transaction.get(target);
        if (!snapshot.exists()) throw new Error('Görev bulunamadı.');
        if (!canEditTask(snapshot.data() as Task, currentUser.id, hasPermission('manage_task_attachments'))) throw new Error('Dosya açıklamasını yalnız görevi açan yetkili kişi düzenleyebilir.');
        const attachments = snapshot.data().attachments || [];
        const next = changeTaskAttachmentDescription(attachments, attachment.id, description, expected);
        if (next === attachments) return;
        transaction.update(target, { attachments: next });
        transaction.set(doc(collection(target, 'activity')), taskActivity(currentUser, 'Dosya açıklaması düzenlendi', `${attachment.name}\n${expected || '—'} → ${description.trim() || '—'}`));
      });
      toast({ title: 'Dosya açıklaması kaydedildi' }); return true;
    } catch (error) {
      toast({ title: 'Açıklama kaydedilemedi', description: error instanceof Error ? error.message : 'Tekrar deneyin.', variant: 'destructive' }); return false;
    } finally { lock.current = false; setBusy(false); }
  };
  const upload = async (files: File[]) => {
    if (!currentUser || !canManage || lock.current || !files.length) return;
    if ((task.attachments?.length || 0) + files.length > 10) {
      toast({ title: 'Bir göreve en fazla 10 dosya eklenebilir.', variant: 'destructive' }); return;
    }
    lock.current = true; setBusy(true);
    let added = 0;
    try {
      for (const file of files) {
        const attachment = await uploadTaskFile(file, task.id, currentUser.name);
        try {
          await runTransaction(db, async transaction => {
            const targetDoc = doc(db, 'tasks', task.id);
            const snapshot = await transaction.get(targetDoc);
            if (!snapshot.exists()) throw new Error('Görev bulunamadı.');
            if (!canEditTask(snapshot.data() as Task, currentUser.id, true)) throw new Error('Dosyaları yalnız görevi açan kişi düzenleyebilir.');
            const attachments = snapshot.data().attachments || [];
            if (attachments.length >= 10) throw new Error('Görsel sınırına ulaşıldı.');
            transaction.update(targetDoc, { attachments: [...attachments, attachment] });
            transaction.set(doc(collection(targetDoc, 'activity')), taskActivity(currentUser, 'Dosya eklendi', file.name));
          });
          added++;
        } catch (error) {
          await discardTaskFiles([attachment]);
          throw error;
        }
      }
      toast({ title: 'Dosyalar eklendi' });
    } catch (error) {
      toast({ title: 'Görsel yüklenemedi', description: `${added ? added + ' görsel kaydedildi. ' : ''}${error instanceof Error ? error.message : 'Tekrar deneyin.'}`, variant: 'destructive' });
    } finally { lock.current = false; setBusy(false); }
  };
  const remove = async (attachment: NonNullable<Task['attachments']>[number]) => {
    if (!currentUser || !canManage || lock.current) return;
    lock.current = true; setBusy(true);
    try {
      await runTransaction(db, async transaction => {
        const target = doc(db, 'tasks', task.id);
        const snapshot = await transaction.get(target);
        if (!snapshot.exists()) throw new Error('Görev bulunamadı.');
        if (!canEditTask(snapshot.data() as Task, currentUser.id, true)) throw new Error('Dosyaları yalnız görevi açan kişi düzenleyebilir.');
        transaction.update(target, { attachments: (snapshot.data().attachments || []).filter((item: { id: string }) => item.id !== attachment.id) });
        transaction.set(doc(collection(target, 'activity')), taskActivity(currentUser, 'Dosya kaldırıldı', attachment.name));
      });
      try { await deleteObject(ref(storage, attachment.storagePath)); }
      catch { toast({ title: 'Görsel görevden kaldırıldı', description: 'Depolamadaki dosya silinemedi.' }); }
    } catch (error) {
      toast({ title: 'Görsel kaldırılamadı', description: error instanceof Error ? error.message : 'Tekrar deneyin.', variant: 'destructive' });
    } finally { lock.current = false; setBusy(false); }
  };
  if (!hasPermission('view_task_attachments')) return null;
  return <section className="space-y-3">
    <h3 className="text-sm font-semibold">Dosyalar · PDF ve Görseller</h3>
    {canManage && <Input aria-label="Göreve dosya ekle" type="file" multiple accept={TASK_FILE_ACCEPT} disabled={busy}
      onChange={event => { void upload(Array.from(event.target.files || [])); event.target.value = ''; }} />}
    {busy && <p role="status" className="text-sm text-muted-foreground">İşleniyor…</p>}
    <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">{(task.attachments || []).map(attachment =>
      <div key={attachment.id} className="min-w-0 rounded-lg border p-2">
        <a href={attachment.url} target="_blank" rel="noopener noreferrer">{attachment.contentType === 'application/pdf' || /\.pdf$/i.test(attachment.storagePath) ? <div className="flex h-28 flex-col items-center justify-center rounded bg-muted text-sm"><FileText className="mb-2 h-8 w-8" />PDF Aç</div> : <img loading="lazy" src={attachment.url} alt={attachment.name} className="h-28 w-full rounded object-contain" />}</a>
        <p className="mt-1 truncate text-xs" title={attachment.name}>{attachment.name}</p>
        <p className="text-xs text-muted-foreground">{attachment.uploadedBy} · {Math.ceil(attachment.size / 1024)} KB</p>
        <AttachmentDescription attachment={attachment} canManage={canManage} busy={busy} onSave={(description, expected) => saveDescription(attachment, description, expected)} />
        {canManage && <Button size="sm" variant="ghost" disabled={busy} onClick={() => void remove(attachment)}>Kaldır</Button>}
      </div>)}</div>
  </section>;
}
