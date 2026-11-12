"use client";
import * as React from 'react';
import { Download, FileText, Loader2 } from 'lucide-react';
import type { TaskAttachment } from '@/lib/data';
import { taskAttachmentIsImage } from '@/lib/task-files';
import { Button } from '@/components/ui/button';
import { useToast } from '@/hooks/use-toast';
export function TaskFileTile({ file, children, showDescription = true }: { file: TaskAttachment; children?: React.ReactNode; showDescription?: boolean }) {
  const [busy, setBusy] = React.useState(false);
  const { toast } = useToast();
  const download = async () => {
    if (busy) return; setBusy(true);
    try {
      const response = await fetch('/api/tasks/download', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ url: file.url, name: file.name }), signal: AbortSignal.timeout(60000) });
      if (!response.ok) throw new Error();
      const blob = await response.blob(), url = URL.createObjectURL(blob);
      const link = document.createElement('a'); link.href = url; link.download = file.name || 'dosya';
      document.body.appendChild(link); link.click(); link.remove();
      setTimeout(() => URL.revokeObjectURL(url), 30000);
    } catch { toast({ title: 'Dosya indirilemedi', description: 'Dosya bağlantısını açıp tarayıcının indirme seçeneğini kullanabilirsiniz.', variant: 'destructive' }); }
    finally { setBusy(false); }
  };
  return <div className={`relative min-w-0 rounded-lg border bg-background p-2 ${taskAttachmentIsImage(file) ? 'pb-10' : 'pr-10'}`}>
    <a href={file.url} target="_blank" rel="noopener noreferrer" className="block min-w-0" title={file.name}>
      {taskAttachmentIsImage(file) ? <img loading="lazy" src={file.url} alt={file.description || file.name} className="h-20 w-full rounded bg-muted/30 object-contain" /> : <div className="flex h-9 items-center gap-2 rounded bg-muted/40 px-2"><FileText className="h-5 w-5 shrink-0" /><span className="truncate text-[11px] uppercase">{file.name.split('.').pop() || 'Dosya'}</span></div>}
      <p className="mt-1 truncate text-xs font-medium">{file.name}</p>
    </a>
    <p className="truncate text-[10px] text-muted-foreground" title={file.uploadedBy}>{file.uploadedBy} · {Math.ceil(file.size / 1024)} KB</p>
    {showDescription && file.description && <details className="mt-1 text-xs"><summary className="cursor-pointer text-muted-foreground">Açıklama</summary><p className="whitespace-pre-wrap break-words pt-1">{file.description}</p></details>}
    {children}
    <Button type="button" variant="ghost" size="icon" className="absolute bottom-1 right-1 h-8 w-8" aria-label={`${file.name} indir`} disabled={busy} onClick={() => void download()}>{busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Download className="h-4 w-4" />}</Button>
  </div>;
}
