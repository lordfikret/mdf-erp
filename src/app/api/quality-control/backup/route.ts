import { NextRequest, NextResponse } from 'next/server';
import { createHash } from 'crypto';
import { app } from '@/lib/firebase/config';
import { createDriveFolder, listDriveFolders, uploadDriveBackup } from '@/lib/google-drive';
import { QC_BACKUP_FOLDER, QC_BACKUP_PDF_LIMIT, qcBackupSnapshot, validQCBackupDate } from '@/lib/quality-control-backup';
import { qcProductionDateFilter, qcRecordsForProductionDate, type QCRecord, type QCTemplate } from '@/lib/quality-control';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const maxDuration = 300;
const activeDates = new Set<string>();

function fieldValue(value: any): any {
  if ('stringValue' in value) return value.stringValue;
  if ('integerValue' in value) return Number(value.integerValue);
  if ('doubleValue' in value) return value.doubleValue;
  if ('booleanValue' in value) return value.booleanValue;
  if ('timestampValue' in value) return value.timestampValue;
  if ('nullValue' in value) return null;
  if ('arrayValue' in value) return (value.arrayValue.values || []).map(fieldValue);
  if ('mapValue' in value) return Object.fromEntries(Object.entries(value.mapValue.fields || {}).map(([key, child]) => [key, fieldValue(child)]));
  return null;
}

async function boundedForm(request: NextRequest) {
  const limit = QC_BACKUP_PDF_LIMIT + 1024 * 1024;
  if (Number(request.headers.get('content-length')) > limit) throw new Error('SIZE');
  const reader = request.body?.getReader();
  if (!reader) throw new Error('FORM');
  const chunks: Uint8Array[] = []; let size = 0;
  try {
    while (true) {
      const { done, value } = await reader.read(); if (done) break;
      size += value.byteLength;
      if (size > limit) { await reader.cancel(); throw new Error('SIZE'); }
      chunks.push(value);
    }
  } finally { reader.releaseLock(); }
  return new Response(Buffer.concat(chunks), { headers: { 'Content-Type': request.headers.get('content-type') || '' } }).formData();
}

export async function POST(request: NextRequest) {
  const authorization = request.headers.get('authorization');
  if (!authorization?.startsWith('Bearer ')) return NextResponse.json({ error: 'Oturum gerekli.' }, { status: 401 });
  let lockedDate: string | undefined;
  try {
    const form = await boundedForm(request);
    const date = form.get('date'); const signature = form.get('signature'); const file = form.get('pdf');
    if (!validQCBackupDate(date) || typeof signature !== 'string' || !/^[a-f0-9]{64}$/.test(signature) || !file || typeof file === 'string') return NextResponse.json({ error: 'Geçersiz yedekleme isteği.' }, { status: 400 });
    if (file.type !== 'application/pdf' || file.size > QC_BACKUP_PDF_LIMIT || file.size < 8) return NextResponse.json({ error: 'PDF geçersiz veya 50 MB sınırını aşıyor.' }, { status: 400 });
    const pdf = Buffer.from(await file.arrayBuffer());
    if (pdf.subarray(0, 5).toString() !== '%PDF-') return NextResponse.json({ error: 'Geçerli bir PDF gerekli.' }, { status: 400 });
    if (activeDates.has(date)) return NextResponse.json({ error: 'Bu tarih için yedekleme devam ediyor. Lütfen bekleyin.' }, { status: 409 });
    activeDates.add(date); lockedDate = date;
    // The caller's token, not the privileged service account, controls record access.
    const base = `https://firestore.googleapis.com/v1/projects/${app.options.projectId}/databases/(default)/documents`;
    const response = await fetch(`${base}:runQuery`, { method: 'POST', headers: { Authorization: authorization, 'Content-Type': 'application/json' }, body: JSON.stringify({ structuredQuery: { from: [{ collectionId: 'qualityControlRecords' }], where: qcProductionDateFilter(date) } }), cache: 'no-store', signal: AbortSignal.timeout(30000) });
    if (!response.ok) return NextResponse.json({ error: 'Kalite kayıtlarını okuma yetkiniz doğrulanamadı.' }, { status: response.status === 401 ? 401 : 403 });
    const result = await response.json();
    const records: QCRecord[] = qcRecordsForProductionDate(result.filter((row: any) => row.document).map(({ document }: any) => ({ ...fieldValue({ mapValue: { fields: document.fields } }), id: document.name.split('/').pop() })), date);
    if (!records.length) return NextResponse.json({ error: 'Bu tarihte kayıt bulunamadı.' }, { status: 400 });
    const templates: QCTemplate[] = [];
    for (const id of new Set(records.filter(record => !record.templateSnapshot).map(record => record.templateId))) {
      const res = await fetch(`${base}/qualityControlTemplates/${encodeURIComponent(id)}`, { headers: { Authorization: authorization }, cache: 'no-store', signal: AbortSignal.timeout(10000) });
      if (!res.ok) return NextResponse.json({ error: 'Eski kayıtların şablonu okunamadı. Yedekleme tamamlanmadı.' }, { status: 409 });
      const document = await res.json(); templates.push({ ...fieldValue({ mapValue: { fields: document.fields } }), id });
    }
    const actualSignature = createHash('sha256').update(qcBackupSnapshot(records, templates)).digest('hex');
    if (actualSignature !== signature) return NextResponse.json({ error: 'Rapor hazırlanırken kayıtlar veya şablonlar değişti. Kayıtları yenileyip tekrar yedekleyin.' }, { status: 409 });
    const folders = await listDriveFolders(QC_BACKUP_FOLDER);
    const folder = folders.find(item => item.name === date) || await createDriveFolder(date, QC_BACKUP_FOLDER);
    if (!folder.id) throw new Error('FOLDER');
    const suffix = actualSignature.slice(0, 16);
    const archive = Buffer.from(JSON.stringify({ schemaVersion: 1, date, backedUpAt: new Date().toISOString(), records, templates }, null, 2));
    await uploadDriveBackup(folder.id, `Kalite-Kayitlari-${date}-${suffix}.json`, 'application/json', archive);
    const report = await uploadDriveBackup(folder.id, `Tum-Hatlar-${date}-${suffix}.pdf`, 'application/pdf', pdf);
    return NextResponse.json({ success: true, count: records.length, folderUrl: `https://drive.google.com/drive/folders/${folder.id}`, reportUrl: report.webViewLink || `https://drive.google.com/file/d/${report.id}/view` }, { headers: { 'Cache-Control': 'private, no-store' } });
  } catch (error) {
    const large = error instanceof Error && error.message === 'SIZE';
    return NextResponse.json({ error: large ? 'Yedekleme dosyası 50 MB sınırını aşıyor.' : 'Yedekleme tamamlanamadı. Drive bağlantısını kontrol edip tekrar deneyin.' }, { status: large ? 413 : 502 });
  } finally { if (lockedDate) activeDates.delete(lockedDate); }
}
