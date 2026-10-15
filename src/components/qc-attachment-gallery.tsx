"use client";

import { Trash2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import type { QCAttachment } from '@/lib/quality-control';
import type { QCImageShareContext } from '@/lib/quality-control-share';
import { QCImageShare } from '@/components/qc-image-share';

export function QCAttachmentGallery({ attachments, notes, editable, onNoteChange, onRemove, shareContext }: {
  shareContext?: QCImageShareContext;
  attachments: QCAttachment[];
  notes: Record<string, string>;
  editable: boolean;
  onNoteChange: (id: string, value: string) => void;
  onRemove: (attachment: QCAttachment) => void;
}) {
  return <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">{attachments.map(attachment =>
    <div key={attachment.id} className="overflow-hidden rounded-lg border">
      <a href={attachment.url} target="_blank" rel="noreferrer"><img src={attachment.url} alt={notes[attachment.id] || attachment.name} className="h-32 w-full object-contain" /></a>
      <div className="space-y-2 p-2">
        {attachment.uploadedBy && <div className="break-words text-xs text-muted-foreground">Ekleyen: {attachment.uploadedBy}</div>}
        <div className="flex items-center gap-1"><span className="min-w-0 flex-1 truncate text-xs" title={attachment.name}>{attachment.name}</span>
          {editable && <Button size="icon" variant="ghost" aria-label={`${attachment.name} ekini kaldır`} onClick={() => onRemove(attachment)}><Trash2 className="h-4 w-4" /></Button>}
        </div>
        <label className="block text-sm font-medium" htmlFor={`qc-photo-note-${attachment.id}`}>Görsel açıklaması</label>
        <Textarea id={`qc-photo-note-${attachment.id}`} rows={3} maxLength={150} className="min-h-20 resize-y text-base" placeholder="Görsele ilişkin açıklama yazın" value={notes[attachment.id] || ''} disabled={!editable} onChange={event => onNoteChange(attachment.id, event.target.value)} />
        {shareContext && <QCImageShare attachment={attachment} note={notes[attachment.id] || ''} context={shareContext} />}
      </div>
    </div>
  )}</div>;
}
