// Run prepare before deployment, then activate only after the new endpoint is live.
// Reuses Firebase CLI login; never writes credentials into the repository.
const path = require('node:path');
const { execFileSync } = require('node:child_process');
const auth = require(path.join(execFileSync('npm', ['root', '-g'], { encoding: 'utf8' }).trim(), 'firebase-tools/lib/auth'));
const project = 'retim-takip', projectNumber = '153276903098';
const parent = `projects/${project}/locations/us-central1`;
const name = `${parent}/jobs/quality-control-daily-backup`;
const uri = 'https://studio--retim-takip.us-central1.hosted.app/api/quality-control/scheduled-backup';
const mode = process.argv[2];
if (!['prepare', 'activate'].includes(mode)) throw Error('Kullanım: node scripts/configure-quality-backup.cjs prepare|activate');
(async () => {
  const account = auth.getAllAccounts().find(item => item.user.email === 'fikret.imurge@medefence.net');
  if (!account) throw Error('Firebase oturumu bulunamadı.');
  const token = await auth.getAccessToken(account.tokens.refresh_token, ['https://www.googleapis.com/auth/cloud-platform']);
  const call = async (url, method = 'GET', body) => {
    const response = await fetch(url, { method, headers: { Authorization: `Bearer ${token.access_token}`, 'Content-Type': 'application/json' }, ...(body ? { body: JSON.stringify(body) } : {}) });
    const result = await response.json();
    if (!response.ok) { const error = Error(`Google Cloud işlemi başarısız (${response.status}, ${result.error?.status || 'bilinmiyor'}).`); error.status = response.status; throw error; }
    return result;
  };
  const api = 'https://cloudscheduler.googleapis.com/v1/';
  if (mode === 'activate') {
    const endpoint = await fetch(uri, { method: 'POST', redirect: 'manual' });
    if (endpoint.status !== 401) throw Error('Yeni güvenli yedekleme endpointi canlıda doğrulanamadı; görev açılmadı.');
    const job = await call(api + name);
    if (job.httpTarget?.uri !== uri || job.schedule !== '55 23 * * *' || job.timeZone !== 'Europe/Istanbul') throw Error('Görev yapılandırması beklenen değerlerle eşleşmiyor.');
    if (job.state === 'PAUSED') await call(api + name + ':resume', 'POST', {});
    console.log('Günlük kalite yedeği AKTİF: 23:55 Europe/Istanbul.'); return;
  }
  const serviceUrl = `https://serviceusage.googleapis.com/v1/projects/${projectNumber}/services/cloudscheduler.googleapis.com`;
  const service = await call(serviceUrl);
  if (service.state !== 'ENABLED') {
    const operation = await call(serviceUrl + ':enable', 'POST', {});
    for (let attempt = 0; attempt < 20; attempt++) {
      const status = await call(`https://serviceusage.googleapis.com/v1/${operation.name}`);
      if (status.done) { if (status.error) throw Error('Cloud Scheduler API etkinleştirilemedi.'); break; }
      await new Promise(resolve => setTimeout(resolve, 2000));
    }
  }
  let job;
  try { job = await call(api + name); } catch (error) { if (error.status !== 404) throw error; }
  const configuration = { name, description: 'Kalite form kayıtları günlük PDF ve veri yedeği', schedule: '55 23 * * *', timeZone: 'Europe/Istanbul', attemptDeadline: '300s', retryConfig: { retryCount: 3, maxRetryDuration: '7200s', minBackoffDuration: '60s', maxBackoffDuration: '600s', maxDoublings: 3 }, httpTarget: { uri, httpMethod: 'POST', headers: { 'Content-Type': 'application/json' }, body: Buffer.from('{}').toString('base64'), oidcToken: { serviceAccountEmail: 'medef-drive@retim-takip.iam.gserviceaccount.com', audience: uri } } };
  if (!job) job = await call(api + parent + '/jobs', 'POST', { ...configuration, schedule: '0 0 1 1 *' });
  if (job.state !== 'PAUSED') await call(api + name + ':pause', 'POST', {});
  await call(api + name + '?updateMask=description,schedule,timeZone,attemptDeadline,retryConfig,httpTarget', 'PATCH', configuration);
  console.log('Görev hazır ve PAUSED: 23:55 Europe/Istanbul. Deploy sonrasında activate çalıştırılmalı.');
})().catch(error => { console.error(error.message.includes('Google Cloud') || error.message.includes('Görev') || error.message.includes('endpoint') ? error.message : 'Kurulum tamamlanamadı. Google oturumunu/yetkilerini kontrol edin.'); process.exitCode = 1; });
