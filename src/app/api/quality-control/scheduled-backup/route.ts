import { NextRequest, NextResponse } from 'next/server';
import { google } from 'googleapis';
import { createHash } from 'crypto';
import { createDriveFolder, getBackupGoogleAuth, hasDriveBackupFile, listDriveFolders, uploadDriveBackup } from '@/lib/google-drive';
import { QC_BACKUP_FOLDER, qcBackupSnapshot } from '@/lib/quality-control-backup';
import { QC_SCHEDULE_ACCOUNT, QC_SCHEDULE_NAME, QC_SCHEDULE_URL, firestoreBackupValue, qcScheduledDates } from '@/lib/quality-control-schedule';
import { createServerQCReport } from '@/lib/quality-control-server-pdf';
import { qcProductionDateFilter, qcRecordsForProductionDate, type QCRecord, type QCTemplate } from '@/lib/quality-control';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const maxDuration = 300;
let busy = false;

export async function POST(request: NextRequest) {
  const token = request.headers.get('authorization')?.match(/^Bearer (.+)$/)?.[1];
  if (!token) return NextResponse.json({ error: 'Yetkisiz istek.' }, { status: 401 });
  try {
    const ticket = await new google.auth.OAuth2().verifyIdToken({ idToken: token, audience: QC_SCHEDULE_URL });
    const claims = ticket.getPayload();
    if (claims?.email !== QC_SCHEDULE_ACCOUNT || claims.email_verified !== true || !['accounts.google.com', 'https://accounts.google.com'].includes(claims.iss)) throw new Error('AUTH');
  } catch { return NextResponse.json({ error: 'Yetkisiz zamanlayıcı.' }, { status: 403 }); }
  // App Hosting's proxy can remove Google-reserved headers. The verified
  // service-account identity and exact audience remain mandatory above.
  const jobName = request.headers.get('x-cloudscheduler-jobname');
  if (jobName && jobName !== QC_SCHEDULE_NAME) return NextResponse.json({ error: 'Geçersiz görev.' }, { status: 403 });
  const scheduleTime = request.headers.get('x-cloudscheduler-scheduletime') || new Date().toISOString();
  if (busy) return NextResponse.json({ error: 'Yedekleme devam ediyor.' }, { status: 503 });
  busy = true;
  try {
    // Scheduled time, rather than retry time, preserves the correct date after midnight.
    const client = await getBackupGoogleAuth().getClient();
    const base = 'https://firestore.googleapis.com/v1/projects/retim-takip/databases/(default)/documents';
    const results: { date: string; count: number }[] = [];
    for (const date of qcScheduledDates(scheduleTime)) {
    const response = await client.request<any[]>({ url: `${base}:runQuery`, method: 'POST', data: { structuredQuery: { from: [{ collectionId: 'qualityControlRecords' }], where: qcProductionDateFilter(date) } }, timeout: 30000 });
    const records: QCRecord[] = qcRecordsForProductionDate(response.data.filter(row => row.document).map(({ document }) => ({ ...firestoreBackupValue({ mapValue: { fields: document.fields } }), id: document.name.split('/').pop() })), date);
    if (!records.length) { results.push({ date, count: 0 }); continue; }
    const templates: QCTemplate[] = [];
    for (const id of new Set(records.filter(record => !record.templateSnapshot).map(record => record.templateId))) {
      const result = await client.request<any>({ url: `${base}/qualityControlTemplates/${encodeURIComponent(id)}`, timeout: 10000 });
      templates.push({ ...firestoreBackupValue({ mapValue: { fields: result.data.fields } }), id });
    }
    const signature = createHash('sha256').update(qcBackupSnapshot(records, templates)).digest('hex').slice(0, 16);
    const folders = await listDriveFolders(QC_BACKUP_FOLDER);
    const folder = folders.find(item => item.name === date) || await createDriveFolder(date, QC_BACKUP_FOLDER);
    if (!folder.id) throw new Error('FOLDER');
    const jsonName = `Kalite-Kayitlari-${date}-${signature}.json`, pdfName = `Tum-Hatlar-${date}-${signature}.pdf`;
    const existing = await Promise.all([hasDriveBackupFile(folder.id, jsonName), hasDriveBackupFile(folder.id, pdfName)]);
    if (!existing.every(Boolean)) {
      const pdf = await createServerQCReport(records, templates);
      await uploadDriveBackup(folder.id, jsonName, 'application/json', Buffer.from(JSON.stringify({ schemaVersion: 1, date, backedUpAt: new Date().toISOString(), records, templates }, null, 2)));
      await uploadDriveBackup(folder.id, pdfName, 'application/pdf', pdf);
    }
    console.info('Kalite günlük yedeği tamamlandı', { date, count: records.length });
    results.push({ date, count: records.length });
    }
    return NextResponse.json({ success: true, results });
  } catch { console.error('Kalite günlük yedeği başarısız; zamanlayıcı tekrar deneyecek.'); return NextResponse.json({ error: 'Yedekleme tamamlanamadı.' }, { status: 500 }); }
  finally { busy = false; }
}
