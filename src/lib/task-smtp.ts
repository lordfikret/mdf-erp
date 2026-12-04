import 'server-only';
import { readFileSync, statSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
import nodemailer from 'nodemailer';
import { PushError } from './push-server';
import { isNotificationsGloballyMuted } from './notification-mute-server';

export const TASK_SMTP_SENDER = 'info@medeferp.com';
const LOCAL_TEST_RECIPIENT = 'fikret.imurge@medefence.net';

export function taskSmtpPassword(): string {
  if (process.env.TASK_EMAIL_SMTP_PASSWORD) return process.env.TASK_EMAIL_SMTP_PASSWORD;
  if (process.env.NODE_ENV === 'development') {
    try {
      const path = join(homedir(), '.medef-erp', 'task-smtp.json');
      if ((statSync(path).mode & 0o077) !== 0) throw new Error();
      const config = JSON.parse(readFileSync(path, 'utf8'));
      if (config.sender === TASK_SMTP_SENDER && typeof config.password === 'string' && config.password) return config.password;
    } catch { /* No local credentials. Never log the file contents. */ }
  }
  throw new PushError('Hostinger posta kutusu henüz ERP’ye bağlanmadı.', 503);
}

export function taskSmtpRecipients(addresses: string[], local = process.env.NODE_ENV === 'development') {
  return local ? addresses.filter(address => address === LOCAL_TEST_RECIPIENT) : addresses;
}

export async function sendTaskSmtp(password: string, addresses: string[], content: { subject: string; text: string; messageId?: string }, reportRecipients = false) {
  if (await isNotificationsGloballyMuted()) {
    return { accepted: addresses, rejected: [] as string[] };
  }
  const transport = nodemailer.createTransport({
    host: 'smtp.hostinger.com', port: 465, secure: true,
    auth: { user: TASK_SMTP_SENDER, pass: password },
    connectionTimeout: 7000, greetingTimeout: 7000, socketTimeout: 10000,
    disableFileAccess: true, disableUrlAccess: true,
  });
  try {
    const targets = addresses.map(address => ({ name: '', address }));
    const info = await transport.sendMail({
      from: { name: 'MEDEF ERP', address: TASK_SMTP_SENDER },
      ...(targets.length === 1 ? { to: targets } : { bcc: targets }),
      ...content,
    });
    const normalize = (value: unknown) => typeof value === 'string' ? value.toLowerCase() : (value as { address?: string })?.address?.toLowerCase() || '';
    const accepted = info.accepted.map(normalize).filter(value => addresses.includes(value)), rejected = info.rejected.map(normalize).filter(value => addresses.includes(value));
    if (reportRecipients && addresses.every(value => accepted.includes(value) || rejected.includes(value))) return { accepted, rejected };
    if (info.accepted.length !== targets.length || info.rejected.length) throw new Error();
    return { accepted, rejected };
  } catch (error) {
    const failure = error as { code?: string; command?: string; responseCode?: number; rejected?: string[] };
    if (reportRecipients && failure.code === 'EENVELOPE' && !(Number(failure.responseCode) >= 400 && Number(failure.responseCode) < 500) && Array.isArray(failure.rejected) && addresses.every(value => failure.rejected!.includes(value))) return { accepted: [] as string[], rejected: addresses };
    const safeToRetry = ['EAUTH','EDNS','ECONNECTION','ECONNREFUSED'].includes(failure.code || '') || ['CONN','CONNECT','GREETING','AUTH'].includes(failure.command || '') || Number(failure.responseCode) >= 400 && Number(failure.responseCode) < 500;
    throw Object.assign(new PushError('Hostinger gönderimin tamamını doğrulamadı. Görev kaydı korunuyor.', 503), { safeToRetry });
  } finally { transport.close(); }
}

export async function sendOvertimeSmtp(password: string, to: string[], cc: string[], content: { subject: string; text: string; filename?: string; pdf?: Buffer }) {
  if (await isNotificationsGloballyMuted()) return;
  if (!to.length && !cc.length) throw new PushError('E-posta alıcısı yok.');
  if (content.pdf && content.pdf.length > 10 * 1024 * 1024) throw new PushError('Mesai raporu e-posta sınırını aşıyor.');
  const local = process.env.NODE_ENV === 'development';
  const delivery = taskSmtpRecipients([...to, ...cc]);
  if (!delivery.length) throw new PushError('Yerel testte yalnızca izinli test adresine gönderilebilir.');
  const transport = nodemailer.createTransport({ host: 'smtp.hostinger.com', port: 465, secure: true, auth: { user: TASK_SMTP_SENDER, pass: password }, connectionTimeout: 7000, greetingTimeout: 7000, socketTimeout: 15000, disableFileAccess: true, disableUrlAccess: true });
  try {
    const info = await transport.sendMail({
      from: { name: 'MEDEF ERP', address: TASK_SMTP_SENDER },
      to: to.map(address => ({ name: '', address })),
      cc: cc.map(address => ({ name: '', address })),
      ...(local ? { envelope: { from: TASK_SMTP_SENDER, to: delivery } } : {}),
      subject: local ? `[YEREL TEST] ${content.subject}` : content.subject,
      text: local ? `YEREL TEST: Alıcı ve CC alanları önizlemedir. Gerçek teslimat yalnızca izinli test adresine yapılmıştır.\n\n${content.text}` : content.text,
      ...(content.pdf && content.filename ? { attachments: [{ filename: content.filename, content: content.pdf, contentType: 'application/pdf' }] } : {}),
    });
    if (info.accepted.length !== delivery.length || info.rejected.length) throw new Error('Gönderim doğrulanamadı.');
  } finally { transport.close(); }
}
