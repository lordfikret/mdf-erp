"use client";

import * as React from 'react';
import { Copy, Share2, Loader2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import { Label } from '@/components/ui/label';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from '@/components/ui/dialog';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { useToast } from '@/hooks/use-toast';
import type { QCAttachment } from '@/lib/quality-control';
import { canShareQCImage, qcImageShareText, qcSharePayload, type QCImageShareContext } from '@/lib/quality-control-share';
import { readQCReportImage } from '@/lib/quality-control-report-images';

export function QCImageShare({ attachment, note, context }: { attachment: QCAttachment; note: string; context: QCImageShareContext }) {
  const [open, setOpen] = React.useState(false);
  const [file, setFile] = React.useState<File | null>(null);
  const [loading, setLoading] = React.useState(false);
  const [error, setError] = React.useState('');
  const [retry, setRetry] = React.useState(0);
  const [sharing, setSharing] = React.useState(false);
  const shareLock = React.useRef(false);
  const [downloadUrl, setDownloadUrl] = React.useState('');
  const [machine, setMachine] = React.useState(context.machines.length === 1 ? context.machines[0] : '');
  const { toast } = useToast();
  const text = qcImageShareText(context, attachment, note, machine);
  React.useEffect(() => { setFile(null); setError(''); }, [attachment.id, attachment.url, context.recordId]);
  React.useEffect(() => {
    if (!file) { setDownloadUrl(''); return; }
    const url = URL.createObjectURL(file); setDownloadUrl(url);
    return () => URL.revokeObjectURL(url);
  }, [file]);
  React.useEffect(() => {
    if (!open || file) return;
    const controller = new AbortController();
    let cancelled = false;
    setLoading(true); setError('');
    void (async () => {
      const { auth } = await import('@/lib/firebase/config');
      if (!auth.currentUser) throw new Error('Görsel için oturumunuzu yenileyin.');
      const response = await fetch('/api/quality-control/report-image', {
        method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + await auth.currentUser.getIdToken() },
        body: JSON.stringify({ recordId: context.recordId, attachmentId: attachment.id }),
        signal: controller.signal,
      });
      const blob = await readQCReportImage(response);
      if (!cancelled) { setLoading(false); setFile(new File([blob], 'Kalite-Kontrol-' + attachment.id + '.jpg', { type: blob.type })); }
    })().catch(() => { if (!cancelled) setError('Görsel hazırlanamadı. Tekrar deneyebilir veya metni kopyalayabilirsiniz.'); })
      .finally(() => { if (!cancelled) setLoading(false); });
    const timeout = setTimeout(() => controller.abort(), 35000);
    return () => { cancelled = true; clearTimeout(timeout); controller.abort(); };
  }, [open, file, attachment.id, context.recordId, retry]);
  const copy = async () => {
    try { await navigator.clipboard.writeText(text); toast({ title: 'Metin kopyalandı' }); }
    catch { toast({ title: 'Metni aşağıdaki alandan seçip kopyalayabilirsiniz.' }); }
  };
  const share = async () => {
    if (!file || shareLock.current) return;
    if (!canShareQCImage(navigator, file)) {
      setError(!window.isSecureContext
        ? 'Telefonda paylaşım için HTTPS bağlantısı gerekir. Bu bağlantıda Görseli İndir seçeneğini kullanabilirsiniz.'
        : 'Bu tarayıcı görsel paylaşımını desteklemiyor. Görseli İndir seçeneğini kullanabilirsiniz.');
      return;
    }
    // No fetch/token/copy awaits here: preserve the share button's user activation.
    shareLock.current = true; setSharing(true);
    try { await navigator.share(qcSharePayload(file)); }
    catch (failure: unknown) {
      if ((failure as { name?: string })?.name !== 'AbortError') setError('Paylaşım açılamadı. Tekrar deneyebilir veya metni kopyalayabilirsiniz.');
    } finally { shareLock.current = false; setSharing(false); }
  };
  return <>
    <Button type="button" size="sm" variant="outline" className="w-full" onClick={() => setOpen(true)}><Share2 className="mr-2 h-4 w-4" />WhatsApp’ta Paylaş</Button>
    <Dialog open={open} onOpenChange={value => { if (!sharing) setOpen(value); }}>
      <DialogContent className="max-w-lg max-h-[90dvh] overflow-y-auto">
        <DialogHeader><DialogTitle>Görseli Paylaş</DialogTitle><DialogDescription>Yalnızca görsel paylaşılır. Paylaşım ekranında WhatsApp’ı seçin. İsterseniz bilgileri ayrıca kopyalayabilirsiniz.</DialogDescription></DialogHeader>
        <img src={attachment.url} alt={note || attachment.name} className="h-40 w-full object-contain" />
        {context.machines.length > 1 && <div className="space-y-1"><Label>Makine / Hat</Label><Select value={machine || 'unspecified'} onValueChange={value => setMachine(value === 'unspecified' ? '' : value)}><SelectTrigger aria-label="Paylaşılacak görselin makinesi"><SelectValue /></SelectTrigger><SelectContent><SelectItem value="unspecified">Makine seçin (isteğe bağlı)</SelectItem>{context.machines.map(item => <SelectItem key={item} value={item}>{item}</SelectItem>)}</SelectContent></Select></div>}
        <Textarea aria-label="Paylaşım metni" readOnly value={text} rows={9} className="text-sm" onFocus={event => event.currentTarget.select()} />
        {loading && <p role="status" className="flex items-center gap-2 text-sm"><Loader2 className="h-4 w-4 animate-spin" />Görsel hazırlanıyor…</p>}
        {error && <p role="status" className="text-sm text-destructive">{error}</p>}
        <div className="flex flex-wrap gap-2">
          <Button type="button" disabled={!file || sharing || loading} onClick={() => void share()}><Share2 className="mr-2 h-4 w-4" />WhatsApp’ta Paylaş</Button>
          <Button type="button" variant="outline" onClick={() => void copy()}><Copy className="mr-2 h-4 w-4" />Metni Kopyala</Button>
          {error && !file && <Button type="button" variant="outline" disabled={loading} onClick={() => setRetry(value => value + 1)}>Tekrar Dene</Button>}
          {downloadUrl && file && <Button variant="outline" asChild><a href={downloadUrl} download={file.name}>Görseli İndir</a></Button>}
        </div>
      </DialogContent>
    </Dialog>
  </>;
}
