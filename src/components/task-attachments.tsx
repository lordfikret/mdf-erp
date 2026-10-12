"use client";

import * as React from 'react';
import { doc, runTransaction } from 'firebase/firestore';
import { ref, uploadBytes, getDownloadURL, deleteObject } from 'firebase/storage';
import { db, storage } from '@/lib/firebase/config';
import { useStore } from '@/lib/store';
import type { Task } from '@/lib/data';
import { compressQCUploadImage } from '@/lib/quality-control-image-upload';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { useToast } from '@/hooks/use-toast';

export function TaskAttachments({ task }: { task: Task }) {
  const { currentUser, hasPermission } = useStore();
  const [busy, setBusy] = React.useState(false);
  const lock = React.useRef(false);
  const { toast } = useToast();
  const canManage = hasPermission('manage_tasks');
  const upload = async (files: File[]) => {
    if (!currentUser || !canManage || lock.current || !files.length) return;
    if ((task.attachments?.length || 0) + files.length > 10) {
      toast({ title: 'Bir göreve en fazla 10 görsel eklenebilir.', variant: 'destructive' }); return;
    }
    lock.current = true; setBusy(true);
    let added = 0;
    try {
      for (const file of files) {
        const blob = await compressQCUploadImage(file);
        if (blob.size > 900 * 1024) throw new Error('Görsel yeterince küçültülemedi; daha küçük bir görsel seçin.');
        const id = crypto.randomUUID();
        const storagePath = `task-images/${task.id}/${id}.${blob.type === 'image/png' ? 'png' : blob.type === 'image/webp' ? 'webp' : 'jpg'}`;
        const target = ref(storage, storagePath);
        await uploadBytes(target, blob, { contentType: blob.type, cacheControl: 'private,max-age=86400' });
        try {
          const url = await getDownloadURL(target);
          const attachment = { id, name: file.name, url, storagePath, size: blob.size, uploadedAt: new Date().toISOString(), uploadedBy: currentUser.name };
          await runTransaction(db, async transaction => {
            const targetDoc = doc(db, 'tasks', task.id);
            const snapshot = await transaction.get(targetDoc);
            if (!snapshot.exists()) throw new Error('Görev bulunamadı.');
            const attachments = snapshot.data().attachments || [];
            if (attachments.length >= 10) throw new Error('Görsel sınırına ulaşıldı.');
            transaction.update(targetDoc, { attachments: [...attachments, attachment] });
          });
          added++;
        } catch (error) {
          await deleteObject(target).catch(() => {});
          throw error;
        }
      }
      toast({ title: 'Görseller eklendi' });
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
        transaction.update(target, { attachments: (snapshot.data().attachments || []).filter((item: { id: string }) => item.id !== attachment.id) });
      });
      try { await deleteObject(ref(storage, attachment.storagePath)); }
      catch { toast({ title: 'Görsel görevden kaldırıldı', description: 'Depolamadaki dosya silinemedi.' }); }
    } catch (error) {
      toast({ title: 'Görsel kaldırılamadı', description: error instanceof Error ? error.message : 'Tekrar deneyin.', variant: 'destructive' });
    } finally { lock.current = false; setBusy(false); }
  };
  return <section className="space-y-3">
    <h3 className="text-sm font-semibold">Görseller</h3>
    {canManage && <Input aria-label="Göreve görsel ekle" type="file" multiple accept="image/jpeg,image/png,image/webp" disabled={busy}
      onChange={event => { void upload(Array.from(event.target.files || [])); event.target.value = ''; }} />}
    {busy && <p role="status" className="text-sm text-muted-foreground">İşleniyor…</p>}
    <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">{(task.attachments || []).map(attachment =>
      <div key={attachment.id} className="min-w-0 rounded-lg border p-2">
        <a href={attachment.url} target="_blank" rel="noopener noreferrer"><img loading="lazy" src={attachment.url} alt={attachment.name} className="h-28 w-full rounded object-contain" /></a>
        <p className="mt-1 truncate text-xs" title={attachment.name}>{attachment.name}</p>
        <p className="text-xs text-muted-foreground">{attachment.uploadedBy} · {Math.ceil(attachment.size / 1024)} KB</p>
        {canManage && <Button size="sm" variant="ghost" disabled={busy} onClick={() => void remove(attachment)}>Kaldır</Button>}
      </div>)}</div>
  </section>;
}
