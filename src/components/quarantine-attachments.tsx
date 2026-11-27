"use client";

import * as React from 'react';
import { Download, FileText, Paperclip, Loader2, Trash2 } from 'lucide-react';
import { ref, uploadBytes, getDownloadURL } from 'firebase/storage';
import { storage } from '@/lib/firebase/config';
import type { QuarantineItem, QuarantineAttachment } from '@/lib/data';
import { useStore } from '@/lib/store';
import { compressQCUploadImage } from '@/lib/quality-control-image-upload';
import { quarantineAttachmentsEditable, validateQuarantineFile } from '@/lib/quarantine-attachments';
import { QCAttachmentTimestamp } from '@/components/qc-attachment-timestamp';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from '@/components/ui/alert-dialog';

export function QuarantineAttachments({ item, editable = false, downloadable = false, onUploadingChange }: { item: QuarantineItem; editable?: boolean; downloadable?: boolean; onUploadingChange?: (busy: boolean) => void }) {
  const { quarantineItems, addQuarantineAttachment, removeQuarantineAttachment, hasPermission, currentUser } = useStore();
  const current = quarantineItems.find(record => record.id === item.id) || item;
  const files = (current.attachments || []).filter(file => !file.deletedAt);
  const [pendingRemove, setPendingRemove] = React.useState<QuarantineAttachment | null>(null);
  const [deleting, setDeleting] = React.useState(false);
  const [uploading, setUploading] = React.useState(false);
  const [error, setError] = React.useState('');
  const [downloading, setDownloading] = React.useState<string | null>(null);
  const lock = React.useRef(false);
  const canUpload = editable && hasPermission('manage_quarantine') && quarantineAttachmentsEditable(current);
  const download = async (file: QuarantineAttachment) => {
    if (downloading) return;
    setDownloading(file.id); setError('');
    try {
      const response = await fetch(file.url, { credentials: 'omit' });
      if (!response.ok) throw new Error();
      const url = URL.createObjectURL(await response.blob());
      const link = document.createElement('a');
      link.href = url; link.download = file.name;
      document.body.append(link); link.click(); link.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 30_000);
    } catch {
      setError('Dosya indirilemedi. Dosya adına tıklayarak açmayı deneyin.');
    } finally { setDownloading(null); }
  };
  const upload = async (selected: File[]) => {
    if (!canUpload || lock.current || !selected.length || !currentUser) return;
    lock.current = true; setUploading(true); onUploadingChange?.(true); setError('');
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
  const remove = async () => {
    if (!canUpload || lock.current || !pendingRemove) return;
    lock.current = true; setDeleting(true); onUploadingChange?.(true); setError('');
    try { await removeQuarantineAttachment(current.id, pendingRemove.id); setPendingRemove(null); }
    catch (cause) { setError(cause instanceof Error ? cause.message : 'Dosya silinemedi.'); }
    finally { lock.current = false; setDeleting(false); onUploadingChange?.(false); }
  };
  React.useEffect(() => {
    const warn = (event: BeforeUnloadEvent) => { if (uploading || deleting) { event.preventDefault(); event.returnValue = ''; } };
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [uploading, deleting]);
  return <section className="min-w-0 space-y-3 rounded-lg border p-3" aria-label="Karantina rapor ve görselleri">
    <h3 className="flex items-center gap-2 text-sm font-semibold"><Paperclip className="h-4 w-4" />Rapor ve Görseller ({files.length})</h3>
    {canUpload && <div className="space-y-1"><Input aria-label="PDF veya görsel yükle" type="file" multiple accept="application/pdf,image/jpeg,image/png,image/webp" disabled={uploading || deleting} onChange={event => { const selected = Array.from(event.target.files || []); event.target.value = ''; void upload(selected); }} /><p className="text-xs text-muted-foreground">PDF, JPG, PNG, WEBP · Dosya başına 10 MB</p></div>}
    {uploading && <p role="status" className="flex items-center gap-2 text-sm"><Loader2 className="h-4 w-4 animate-spin" />Dosyalar yükleniyor…</p>}
    {error && <p role="alert" className="break-words text-sm text-destructive">{error}</p>}
    <div className="grid gap-3 sm:grid-cols-2">{files.map(file => <article key={file.id} className="min-w-0 space-y-2 rounded-lg border p-2"><a href={file.url} target="_blank" rel="noopener noreferrer" className="block break-words text-sm font-medium underline">{file.contentType === 'application/pdf' ? <span className="flex items-center gap-2"><FileText className="h-6 w-6 shrink-0" />{file.name}</span> : <><img loading="lazy" src={file.url} alt={file.name} className="mb-2 h-36 w-full object-contain" />{file.name}</>}</a><div className="text-xs text-muted-foreground">{file.uploadedBy} · {Math.ceil(file.size / 1024)} KB<QCAttachmentTimestamp uploadedAt={file.uploadedAt} /></div>{downloadable && <Button type="button" variant="outline" size="sm" className="mr-1" disabled={downloading !== null} onClick={() => void download(file)} aria-label={`${file.name} indir`}>{downloading === file.id ? <Loader2 className="mr-1 h-4 w-4 animate-spin" /> : <Download className="mr-1 h-4 w-4" />}İndir</Button>}{canUpload && <Button type="button" variant="outline" size="sm" className="text-destructive" disabled={uploading || deleting} aria-label={`${file.name} dosyasını sil`} onClick={() => { setError(''); setPendingRemove(file); }}><Trash2 className="mr-1 h-4 w-4" />Sil</Button>}</article>)}{!files.length && <p className="text-sm text-muted-foreground">Eklenmiş rapor veya görsel bulunmuyor.</p>}</div>
    <AlertDialog open={!!pendingRemove} onOpenChange={open => { if (!open && !deleting) setPendingRemove(null); }}><AlertDialogContent><AlertDialogHeader><AlertDialogTitle>Dosya silinsin mi?</AlertDialogTitle><AlertDialogDescription>{pendingRemove?.name} bu kaydın görüntülenen eklerinden kaldırılacak. Ürün bilgileri ve işlem geçmişi korunur.</AlertDialogDescription></AlertDialogHeader>{error && <p role="alert" className="text-sm text-destructive">{error}</p>}<AlertDialogFooter><AlertDialogCancel disabled={deleting}>Vazgeç</AlertDialogCancel><AlertDialogAction disabled={deleting || uploading || !canUpload} onClick={event => { event.preventDefault(); void remove(); }}>{deleting ? 'Siliniyor…' : 'Sil'}</AlertDialogAction></AlertDialogFooter></AlertDialogContent></AlertDialog>
  </section>;
}
