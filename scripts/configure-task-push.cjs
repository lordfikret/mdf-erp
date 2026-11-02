// Copies existing local VAPID keys to Secret Manager. Never prints values or deploys.
const fs = require('node:fs');
const path = require('node:path');
const { createECDH } = require('node:crypto');
const { google } = require('googleapis');
const dotenv = require('dotenv');
const PROJECT = 'retim-takip', PROJECT_NUMBER = '153276903098';
const VARIABLES = ['WEB_PUSH_PUBLIC_KEY', 'WEB_PUSH_PRIVATE_KEY', 'WEB_PUSH_SUBJECT'];
function validate(values) {
  const key = createECDH('prime256v1');
  try { key.setPrivateKey(Buffer.from(values.WEB_PUSH_PRIVATE_KEY || '', 'base64url')); }
  catch { throw new Error('Yerel VAPID private key geçersiz.'); }
  if (key.getPublicKey().toString('base64url') !== values.WEB_PUSH_PUBLIC_KEY) throw new Error('Yerel VAPID anahtar çifti eşleşmiyor.');
  if (!/^mailto:[^\s@]+@[^\s@]+$/.test(values.WEB_PUSH_SUBJECT || '')) throw new Error('Bildirim iletişim adresi geçersiz.');
}
function grantPlan(before, runtime, serviceAgent) {
  const after = structuredClone(before); after.version = 3; after.bindings ||= [];
  for (const [role, member] of [
    ['roles/secretmanager.secretAccessor', runtime],
    ['roles/secretmanager.viewer', runtime],
    ['roles/secretmanager.secretVersionManager', serviceAgent],
  ]) {
    let binding = after.bindings.find(item => item.role === role && !item.condition);
    if (!binding) after.bindings.push(binding = { role, members: [] });
    if (!binding.members.includes(member)) binding.members.push(member);
  }
  return after;
}
function normalized(policy) {
  return JSON.stringify((policy.bindings || []).map(item => ({ ...item, members: [...item.members].sort() })).sort((a, b) => JSON.stringify(a).localeCompare(JSON.stringify(b))));
}
async function main() {
  const values = dotenv.parse(fs.readFileSync(path.join(__dirname, '../.env.local'))); validate(values);
  const root = process.env.MEDEF_FIREBASE_TOOLS_ROOT;
  if (!root) throw new Error('Firebase CLI kitaplık yolu gerekli.');
  const cli = require(path.join(root, 'lib/auth.js'));
  const account = cli.getAllAccounts().find(item => item.user.email === 'fikret.imurge@medefence.net');
  if (!account) throw new Error('Onaylı yönetici CLI oturumu gerekli.');
  const token = await cli.getAccessToken(account.tokens.refresh_token, ['https://www.googleapis.com/auth/cloud-platform']);
  const auth = new google.auth.OAuth2(); auth.setCredentials({ access_token: token.access_token });
  const { data: backend } = await auth.request({ url: `https://firebaseapphosting.googleapis.com/v1beta/projects/${PROJECT}/locations/us-central1/backends/studio` });
  if (backend.serviceAccount !== 'firebase-app-hosting-compute@retim-takip.iam.gserviceaccount.com') throw new Error('Beklenmeyen backend kimliği; kurulum durduruldu.');
  // Preserve the existing live server identity during the source deployment.
  // Do not swap credentials, generate a service-account key or print its value.
  const { data: service } = await auth.request({ url: `https://run.googleapis.com/v2/projects/${PROJECT_NUMBER}/locations/us-central1/services/studio` });
  const existingCredential = service.template?.containers?.flatMap(item => item.env || []).find(item => item.name === 'GOOGLE_SERVICE_ACCOUNT_JSON');
  if (!existingCredential?.value) throw new Error('Mevcut canlı servis kimliği güvenli biçimde korunamadı; deploy yapılmamalı.');
  let credential;
  try { credential = JSON.parse(existingCredential.value); } catch { throw new Error('Mevcut servis kimliği biçimi geçersiz.'); }
  if (credential.client_email !== 'medef-drive@retim-takip.iam.gserviceaccount.com' || credential.project_id !== PROJECT || !credential.private_key) throw new Error('Beklenmeyen canlı servis kimliği.');
  values.GOOGLE_SERVICE_ACCOUNT_JSON = existingCredential.value;
  const runtime = `serviceAccount:${backend.serviceAccount}`;
  const serviceAgent = 'serviceAccount:' + require(path.join(root, 'lib/gcp/apphosting.js')).serviceAgentEmail(PROJECT_NUMBER);
  const api = google.secretmanager({ version: 'v1', auth });
  const plans = [];
  // Preflight every value before any mutation. Never rotate existing keys.
  for (const variable of [...VARIABLES, 'GOOGLE_SERVICE_ACCOUNT_JSON']) {
    const name = `projects/${PROJECT}/secrets/${variable}`;
    let exists = false, version;
    try { await api.projects.secrets.get({ name }); exists = true; }
    catch (error) { if (error.response?.status !== 404 && error.code !== 404) throw error; }
    if (exists) {
      const { data } = await api.projects.secrets.versions.access({ name: name + '/versions/latest' });
      if (Buffer.from(data.payload?.data || '', 'base64').toString() !== values[variable]) throw new Error(`${variable} mevcut bulut değeriyle eşleşmiyor; anahtar döndürülmedi.`);
      version = data.name.split('/').pop();
    }
    plans.push({ variable, name, exists, version });
  }
  console.log(JSON.stringify({ project: PROJECT, backend: 'studio', mode: process.argv.includes('--apply') ? 'apply' : 'dry-run', secrets: plans.map(({ variable, exists, version }) => ({ variable, exists, version })) }));
  if (!process.argv.includes('--apply')) return;
  const backup = path.join('/Users/fikretimurge/Downloads/MEDEF-ERP-Yedekler', `task-push-secret-setup-${Date.now()}`);
  fs.mkdirSync(backup, { recursive: true, mode: 0o700 });
  for (const plan of plans) {
    if (!plan.exists) {
      await api.projects.secrets.create({ parent: `projects/${PROJECT}`, secretId: plan.variable, requestBody: { replication: { automatic: {} }, labels: { 'firebase-managed': 'apphosting', 'medef-purpose': 'task-push' } } });
      const { data } = await api.projects.secrets.addVersion({ parent: plan.name, requestBody: { payload: { data: Buffer.from(values[plan.variable]).toString('base64') } } });
      plan.version = data.name.split('/').pop();
    }
    const { data: before } = await api.projects.secrets.getIamPolicy({ resource: plan.name, 'options.requestedPolicyVersion': 3 });
    if (!before.etag && before.bindings?.length) throw new Error('Secret IAM etag eksik; mevcut politika değiştirilmedi.');
    const after = grantPlan(before, runtime, serviceAgent);
    fs.writeFileSync(path.join(backup, plan.variable + '-iam-before.json'), JSON.stringify(before, null, 2), { mode: 0o600, flag: 'wx' });
    if (normalized(before) !== normalized(after)) await api.projects.secrets.setIamPolicy({ resource: plan.name, requestBody: { policy: after } });
    const { data: verified } = await api.projects.secrets.getIamPolicy({ resource: plan.name, 'options.requestedPolicyVersion': 3 });
    fs.writeFileSync(path.join(backup, plan.variable + '-iam-verified.json'), JSON.stringify(verified, null, 2), { mode: 0o600, flag: 'wx' });
    if (normalized(after) !== normalized(verified)) throw new Error('Secret IAM son okuması hedefle uyuşmuyor.');
    const { data: check } = await api.projects.secrets.versions.access({ name: plan.name + '/versions/' + plan.version });
    if (Buffer.from(check.payload?.data || '', 'base64').toString() !== values[plan.variable]) throw new Error('Secret değer doğrulaması başarısız.');
    console.log(JSON.stringify({ secret: plan.variable, version: plan.version, valueVerified: true, backendAccessVerified: true }));
  }
  console.log('Yalnız Secret Manager kurulumu tamamlandı; deploy yapılmadı. IAM yedeği: ' + backup);
}
module.exports = { validate, grantPlan, normalized, VARIABLES };
if (require.main === module) main().catch(error => {
  // Never print Google errors/configs: requests may carry base64 private keys.
  console.error('Bildirim secret kurulumu tamamlanamadı:', error.response?.status || error.code || 'validation', error.response ? 'Google Cloud işlemi başarısız; hassas ayrıntılar gizlendi.' : error.message);
  process.exitCode = 1;
});
