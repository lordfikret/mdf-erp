// Default is offline/read-only. Never prepare or activate without deployment approval.
const name = 'projects/retim-takip/locations/us-central1/jobs/task-delivery-outbox';
const uri = 'https://studio--retim-takip.us-central1.hosted.app/api/notifications/task-deliveries';
const accountEmail = 'medef-drive@retim-takip.iam.gserviceaccount.com';
const configuration = { name, description: 'Kalıcı görev e-posta ve telefon gönderim kuyruğu', schedule: '* * * * *', timeZone: 'Asia/Famagusta', attemptDeadline: '300s', retryConfig: { retryCount: 5, maxRetryDuration: '3600s', minBackoffDuration: '60s', maxBackoffDuration: '300s', maxDoublings: 2 }, httpTarget: { uri, httpMethod: 'POST', headers: { 'Content-Type': 'application/json' }, body: Buffer.from('{}').toString('base64'), oidcToken: { serviceAccountEmail: accountEmail, audience: uri } } };
async function main() {
  const mode = process.argv[2] || 'dry-run';
  if (mode === 'dry-run') { console.log(JSON.stringify({ mode, active: false, configuration }, null, 2)); return; }
  if (!['prepare','activate'].includes(mode)) throw Error('Kullanım: dry-run|prepare|activate');
  const path = require('node:path'), { execFileSync } = require('node:child_process');
  const auth = require(path.join(execFileSync('npm',['root','-g'],{encoding:'utf8'}).trim(),'firebase-tools/lib/auth'));
  const account = auth.getAllAccounts().find(item => item.user.email === 'fikret.imurge@medefence.net');
  if (!account) throw Error('Firebase oturumu bulunamadı.');
  const token = await auth.getAccessToken(account.tokens.refresh_token,['https://www.googleapis.com/auth/cloud-platform']);
  const api = 'https://cloudscheduler.googleapis.com/v1/';
  async function call(url, method='GET', body) {
    const response = await fetch(url,{method,headers:{Authorization:`Bearer ${token.access_token}`,'Content-Type':'application/json'},...(body?{body:JSON.stringify(body)}:{})});
    const data = await response.json(); if (!response.ok) throw Object.assign(Error('Google Cloud işlemi başarısız.'),{status:response.status}); return data;
  }
  let job; try { job=await call(api+name); } catch(error) { if(error.status!==404) throw error; }
  if(job&&(job.httpTarget?.uri!==uri||job.httpTarget?.oidcToken?.serviceAccountEmail!==accountEmail)) throw Error('Beklenmeyen zamanlayıcı hedefi.');
  if(mode==='activate') {
    if(!job||job.schedule!==configuration.schedule||job.timeZone!==configuration.timeZone||job.httpTarget?.oidcToken?.audience!==uri) throw Error('Önce prepare gereklidir.');
    const probe=await fetch(uri,{method:'POST',redirect:'manual'});if(probe.status!==401) throw Error('Güvenli endpoint doğrulanamadı.');
    if(job.state==='PAUSED') await call(api+name+':resume','POST',{});
    console.log('Görev gönderim kuyruğu aktif; her dakika sunucuda işlenir.'); return;
  }
  if(!job) job=await call(api+name.slice(0,name.lastIndexOf('/')),'POST',{...configuration,schedule:'0 0 1 1 *'});
  if(job.state!=='PAUSED') await call(api+name+':pause','POST',{});
  await call(api+name+'?updateMask=description,schedule,timeZone,attemptDeadline,retryConfig,httpTarget','PATCH',configuration);
  console.log('Görev gönderim kuyruğu zamanlayıcısı hazır ve PAUSED; deploy sonrası ayrıca activate gerekir.');
}
main().catch(()=>{console.error('Gönderim kuyruğu zamanlayıcısı yapılandırılamadı. Hedef ve yetkileri kontrol edin.');process.exitCode=1;});
