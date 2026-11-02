// User-approved server IAM repair. No sign-in providers or Security Rules changes.
const fs = require('node:fs');
const path = require('node:path');
const { google } = require('googleapis');
const PROJECT = 'retim-takip';
const MEMBER = 'serviceAccount:medef-drive@retim-takip.iam.gserviceaccount.com';
const ROLE = 'roles/datastore.user';
const EXPRESSION = 'resource.name == "projects/retim-takip/databases/(default)"';
const CONDITION = { title: 'MEDEF_Notification_Default_Database', description: 'Notification device registration and delivery receipts; default database data only.', expression: EXPRESSION };
const stable = value => JSON.stringify(value, (_, item) => item && typeof item === 'object' && !Array.isArray(item) ? Object.fromEntries(Object.entries(item).sort(([a], [b]) => a.localeCompare(b))) : item);
const normalized = policy => stable({ bindings: (policy.bindings || []).map(item => ({ ...item, members: [...(item.members || [])].sort() })).sort((a, b) => stable(a).localeCompare(stable(b))), auditConfigs: policy.auditConfigs || [] });
function plan(before) {
  const exists = before.bindings?.some(item => item.role === ROLE && item.condition?.expression === EXPRESSION && item.members?.includes(MEMBER));
  if (exists) return null;
  if (!before.etag) throw new Error('IAM etag yok; yazma durduruldu.');
  const after = structuredClone(before); after.version = 3;
  const binding = after.bindings?.find(item => item.role === ROLE && item.condition?.expression === EXPRESSION);
  if (binding) binding.members = [...(binding.members || []), MEMBER];
  else (after.bindings ||= []).push({ role: ROLE, members: [MEMBER], condition: CONDITION });
  return after;
}
async function main() {
  const cli = require(path.join(process.env.MEDEF_FIREBASE_TOOLS_ROOT, 'lib/auth.js'));
  const account = cli.getAllAccounts().find(item => item.user.email === 'fikret.imurge@medefence.net');
  if (!account) throw new Error('Onaylı yönetici CLI oturumu gerekli.');
  const token = await cli.getAccessToken(account.tokens.refresh_token, ['https://www.googleapis.com/auth/cloud-platform']);
  const auth = new google.auth.OAuth2(); auth.setCredentials({ access_token: token.access_token });
  const api = google.cloudresourcemanager({ version: 'v1', auth });
  const read = async () => (await api.projects.getIamPolicy({ resource: PROJECT, requestBody: { options: { requestedPolicyVersion: 3 } } })).data;
  const before = await read(), after = plan(before), apply = process.argv.includes('--apply');
  console.log(JSON.stringify({ project: PROJECT, member: MEMBER, role: ROLE, condition: EXPRESSION, alreadyGranted: !after, mode: apply ? 'apply' : 'dry-run' }));
  if (!after || !apply) return;
  const backup = path.join('/Users/fikretimurge/Downloads/MEDEF-ERP-Yedekler', `iam-push-database-writer-${Date.now()}`);
  fs.mkdirSync(backup, { recursive: true, mode: 0o700 });
  for (const [name, policy] of [['before', before], ['intended', after]]) fs.writeFileSync(path.join(backup, name + '.json'), JSON.stringify(policy, null, 2), { mode: 0o600, flag: 'wx' });
  await api.projects.setIamPolicy({ resource: PROJECT, requestBody: { policy: after } });
  const verified = await read();
  fs.writeFileSync(path.join(backup, 'verified.json'), JSON.stringify(verified, null, 2), { mode: 0o600, flag: 'wx' });
  if (normalized(verified) !== normalized(after)) throw new Error('IAM yazıldı ancak son okumada beklenmeyen fark bulundu. Yedeği inceleyin.');
  console.log('Yalnız hedef servis hesabına veritabanı koşullu veri rolü eklendi ve doğrulandı.');
  console.log('IAM yedeği: ' + backup);
}
module.exports = { plan, normalized, PROJECT, MEMBER, ROLE, EXPRESSION };
if (require.main === module) main().catch(error => { console.error('IAM işlemi başarısız:', error.response?.status || error.code || '', error.response?.data?.error?.message || (error.response ? 'Google Cloud erişim hatası.' : error.message)); process.exitCode = 1; });
