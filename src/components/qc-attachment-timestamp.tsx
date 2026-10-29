import { QC_TIME_ZONE } from '@/lib/quality-control';

export function QCAttachmentTimestamp({ uploadedAt }: { uploadedAt?: string }) {
  const date = uploadedAt ? new Date(uploadedAt) : null;
  if (!date || Number.isNaN(date.getTime())) return <div className="text-muted-foreground">Eklenme tarihi: Belirtilmemiş</div>;
  const text = new Intl.DateTimeFormat('tr-TR', { timeZone: QC_TIME_ZONE, day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(date);
  return <div className="text-muted-foreground">Eklenme: <time dateTime={date.toISOString()} title="KKTC saati">{text}</time></div>;
}
