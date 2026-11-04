import 'server-only';
import { readFileSync, statSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { PushError } from './push-server';

export const TASK_GMAIL_SENDER = 'fikret.imurge@medefence.net';
type GmailCredentials = { clientId: string; clientSecret: string; refreshToken: string };

export function taskGmailCredentials(): GmailCredentials {
  const { TASK_EMAIL_GMAIL_CLIENT_ID: clientId, TASK_EMAIL_GMAIL_CLIENT_SECRET: clientSecret, TASK_EMAIL_GMAIL_REFRESH_TOKEN: refreshToken } = process.env;
  if (clientId && clientSecret && refreshToken) return { clientId, clientSecret, refreshToken };
  if (process.env.NODE_ENV === 'development') {
    try {
      const path = join(homedir(), '.medef-erp', 'task-gmail.json');
      if ((statSync(path).mode & 0o077) !== 0) throw new Error();
      const config = JSON.parse(readFileSync(path, 'utf8'));
      if (config.sender === TASK_GMAIL_SENDER && [config.clientId, config.clientSecret, config.refreshToken].every(value => typeof value === 'string' && value)) return config;
    } catch { /* No local authorization. Never log credentials. */ }
  }
  throw new PushError('Görev e-postası için Gmail hesabı henüz bağlanmadı.', 503);
}

export function taskGmailRecipients(addresses: string[], local = process.env.NODE_ENV === 'development') {
  return local ? addresses.filter(email => email === TASK_GMAIL_SENDER) : addresses;
}

export async function taskGmailAccessToken(credentials: GmailCredentials) {
  const response = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST', body: new URLSearchParams({ client_id: credentials.clientId, client_secret: credentials.clientSecret, refresh_token: credentials.refreshToken, grant_type: 'refresh_token' }),
    signal: AbortSignal.timeout(6000), cache: 'no-store',
  });
  if (!response.ok) throw new PushError('Gmail gönderim yetkisi doğrulanamadı. Hesabı yeniden bağlayın.', 503);
  const token = (await response.json()).access_token;
  if (typeof token !== 'string' || !token) throw new PushError('Gmail erişim anahtarı alınamadı.', 503);
  return token;
}

export function taskGmailRaw(addresses: string[], content: { subject: string; text: string }) {
  if (!addresses.length || addresses.some(address => !/^[a-z0-9.!#$%&'*+/=?^_`{|}~-]+@[a-z0-9.-]+\.[a-z]{2,}$/i.test(address))) throw new PushError('Gmail alıcısı geçersiz.');
  const subject = content.subject.match(/.{1,10}/gu)?.map(chunk => `=?UTF-8?B?${Buffer.from(chunk).toString('base64')}?=`).join('\r\n ') || '';
  const body = Buffer.from(content.text, 'utf8').toString('base64').match(/.{1,76}/g)?.join('\r\n') || '';
  const recipients = addresses.length === 1 ? `To: ${addresses[0]}` : `Bcc: ${addresses.join(',\r\n ')}`;
  return Buffer.from([`From: MEDEF ERP <${TASK_GMAIL_SENDER}>`, recipients, `Subject: ${subject}`, 'MIME-Version: 1.0', 'Content-Type: text/plain; charset=UTF-8', 'Content-Transfer-Encoding: base64', '', body].join('\r\n'), 'utf8').toString('base64url');
}

export async function sendTaskGmail(token: string, raw: string) {
  const response = await fetch('https://gmail.googleapis.com/gmail/v1/users/me/messages/send', {
    method: 'POST', headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' }, body: JSON.stringify({ raw }), signal: AbortSignal.timeout(10000), cache: 'no-store',
  });
  if (!response.ok) throw new PushError('Gmail gönderimi kabul etmedi. Görev kaydı korunuyor.', 503);
}
