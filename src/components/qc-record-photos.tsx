import type { QCRecord } from '@/lib/quality-control';
import { qcPhotoGrid } from '@/lib/quality-control-report-images';
import { QCAttachmentTimestamp } from '@/components/qc-attachment-timestamp';

export function QCRecordPhotos({ record }: { record: QCRecord }) {
  const photos = record.attachments || [];
  if (!photos.length) return null;
  const layout = qcPhotoGrid(photos.length);
  return <section className="qc-record-photo-sheet mt-6">
    <style>{`@media print{.qc-print-area{overflow:visible!important}.qc-record-photo-sheet{break-before:page;break-inside:avoid;height:175mm;margin:0}.qc-record-photo-grid{height:160mm!important;grid-template-columns:repeat(${layout.columns},minmax(0,1fr))!important;grid-template-rows:repeat(${layout.rows},minmax(0,1fr));gap:2mm!important}.qc-record-photo-grid figure{min-height:0;padding:1mm!important;display:flex;flex-direction:column;break-inside:avoid}.qc-record-photo-frame{flex:1;min-height:0;height:auto!important}.qc-record-photo-frame img{height:100%!important}.qc-record-photo-grid figcaption{font-size:${Math.min(10, layout.cellWidth / 40, layout.cellHeight / 20)}px!important;line-height:1.1}}`}</style>
    <h3 className="mb-3 font-semibold">Kontrol Görselleri</h3>
    <div className="qc-record-photo-grid grid grid-cols-1 gap-4 sm:grid-cols-2">
      {photos.map(photo => <figure key={photo.id} className="rounded-lg border p-3">
        <a className="qc-record-photo-frame block h-60" href={photo.url} target="_blank" rel="noreferrer"><img src={photo.url} alt={photo.name} className="h-full w-full object-contain" /></a>
        <figcaption className="mt-2 break-words text-xs"><div>{record.attachmentNotes?.[photo.id] || photo.name}</div><div className="mt-1 text-muted-foreground">Ekleyen: {photo.uploadedBy || 'Belirtilmemiş'}</div><QCAttachmentTimestamp uploadedAt={photo.uploadedAt} /></figcaption>
      </figure>)}
    </div>
  </section>;
}
