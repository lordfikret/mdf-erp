"use client";

import * as React from 'react';
import { FileText, Paperclip, Loader2 } from 'lucide-react';
import { ref, uploadBytes, getDownloadURL } from 'firebase/storage';
import { storage } from '@/lib/firebase/config';
import type { QuarantineItem, QuarantineAttachment } from '@/lib/data';
import { useStore } from '@/lib/store';
import { compressQCUploadImage } from '@/lib/quality-control-image-upload';
import { quarantineAttachmentsEditable, validateQuarantineFile } from '@/lib/quarantine-attachments';
import { QCAttachmentTimestamp } from '@/components/qc-attachment-timestamp';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';

export function QuarantineAttachments({ item, editable = false, onUploadingChange }: { item: QuarantineItem; editable?: boolean; onUploadingChange?: (busy: boolean) => void }) {
  const { quarantineItems, addQuarantineAttachment, hasPermission, currentUser } = useStore();
  const current = quarantineItems.find(record => record.id === item.id) || item;
  const files = current.attachments || [];
  const [expanded, setExpanded] = React.useState(false);
  const [uploading, setUploading] = React.useState(false);
  const [error, setError] = React.useState('');
  const lock = React.useRef(false);
  const canUpload = editable && hasPermission('manage_quarantine') && quarantineAttachmentsEditable(current);
  const upload = async (selected: File[]) => {
    if (!canUpload || lock.current || !selected.length || !currentUser) return;
    lock.current = true; setUploading(true); onUploadingChange?.(true); setError(''); setExpanded(true);
    try {
      for (const file of selected) await validateQuarantineFile(file);
      for (const file of selected) {
        const id = crypto.randomUUID();
        const path = `quarantine/${current.id}/${id}`;
        const content = file.type === 'application/pdf' ? file : await compressQCUploadImage(file);
        const target = ref(storage, path);
        await uploadBytes(target, content, { contentType: content.type });
        const attachment: QuarantineAttachment = { id, name: file.name, storagePath: path, contentType: content.type as QuarantineAttachment['contentType'], size: content.size, url: await getDownloadURL(target), uploadedAt: new Date().toISOString(), uploadedBy: currentUser.name, uploadedById: currentUser.id };
        await addQuarantineAttachment(current.id, attachment);
      }
    } catch (cause) { setError(cause instanceof Error ? cause.message : 'Dosya yüklenemedi. Daha önce eklenen dosyalar korunmuştur.'); }
    finally { lock.current = false; setUploading(false); onUploadingChange?.(false); }
  };
  React.useEffect(() => {
    const warn = (event: BeforeUnloadEvent) => { if (uploading) { event.preventDefault(); event.returnValue = ''; } };
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [uploading]);
  return <section className="min-w-0 space-y-3 rounded-lg border p-3" aria-label="Karantina rapor ve görselleri">
    <div className="flex flex-wrap items-center justify-between gap-2"><h3 className="flex items-center gap-2 text-sm font-semibold"><Paperclip className="h-4 w-4" />Rapor ve Görseller ({files.length})</h3><Button type="button" variant="outline" size="sm" onClick={() => setExpanded(value => !value)} aria-expanded={expanded}>{expanded ? 'Gizle' : 'Dosyaları Göster'}</Button></div>
    {canUpload && <div className="space-y-1"><Input aria-label="PDF veya görsel yükle" type="file" multiple accept="application/pdf,image/jpeg,image/png,image/webp" disabled={uploading} onChange={event => { const selected = Array.from(event.target.files || []); event.target.value = ''; void upload(selected); }} /><p className="text-xs text-muted-foreground">PDF, JPG, PNG, WEBP · Dosya başına 10 MB</p></div>}
    {uploading && <p role="status" className="flex items-center gap-2 text-sm"><Loader2 className="h-4 w-4 animate-spin" />Dosyalar yükleniyor…</p>}
    {error && <p role="alert" className="break-words text-sm text-destructive">{error}</p>}
    {expanded && <div className="grid gap-3 sm:grid-cols-2">{files.map(file => <article key={file.id} className="min-w-0 space-y-2 rounded-lg border p-2"><a href={file.url} target="_blank" rel="noopener noreferrer" className="block break-words text-sm font-medium underline">{file.contentType === 'application/pdf' ? <span className="flex items-center gap-2"><FileText className="h-6 w-6 shrink-0" />{file.name}</span> : <><img loading="lazy" src={file.url} alt={file.name} className="mb-2 h-36 w-full object-contain" />{file.name}</>}</a><div className="text-xs text-muted-foreground">{file.uploadedBy} · {Math.ceil(file.size / 1024)} KB<QCAttachmentTimestamp uploadedAt={file.uploadedAt} /></div></article>)}{!files.length && <p className="text-sm text-muted-foreground">Eklenmiş rapor veya görsel bulunmuyor.</p>}</div>}
  </section>;
}
