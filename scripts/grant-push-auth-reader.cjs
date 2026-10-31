// Narrow, opt-in IAM repair. Does not modify sign-in providers, ERP roles or Firestore rules.
const fs = require('node:fs');
const path = require('node:path');
const { google } = require('googleapis');
const PROJECT = 'retim-takip';
const MEMBER = 'serviceAccount:medef-drive@retim-takip.iam.gserviceaccount.com';
const ROLE = 'roles/firebaseauth.viewer';
const EMAIL = 'fikret.imurge@medefence.net';
const apply = process.argv.includes('--apply');

const stable = value => JSON.stringify(value, (_, item) => item && typeof item === 'object' && !Array.isArray(item) ? Object.fromEntries(Object.entries(item).sort(([a], [b]) => a.localeCompare(b))) : item);
function normalized(policy) {
  return stable({ bindings: (policy.bindings || []).map(binding => ({ ...binding, members: [...(binding.members || [])].sort() })).sort((a, b) => stable(a).localeCompare(stable(b))), auditConfigs: policy.auditConfigs || [] });
}

(async () => {
  const root = process.env.MEDEF_FIREBASE_TOOLS_ROOT;
  if (!root) throw new Error('Firebase CLI kitaplık yolu gerekli.');
  const cli = require(path.join(root, 'lib/auth.js'));
  const account = cli.getAllAccounts().find(account => account.user.email === EMAIL);
  if (!account) throw new Error('Onaylı yönetici hesabında CLI oturumu bulunamadı.');
  const token = await cli.getAccessToken(account.tokens.refresh_token, ['https://www.googleapis.com/auth/cloud-platform']);
  const auth = new google.auth.OAuth2(); auth.setCredentials({ access_token: token.access_token });
  const api = google.cloudresourcemanager({ version: 'v1', auth });
  const read = async () => (await api.projects.getIamPolicy({ resource: PROJECT, requestBody: { options: { requestedPolicyVersion: 3 } } })).data;
  const before = await read();
  const exists = before.bindings?.some(binding => binding.role === ROLE && !binding.condition && binding.members?.includes(MEMBER));
  console.log(JSON.stringify({ project: PROJECT, serviceAccount: MEMBER.slice('serviceAccount:'.length), role: ROLE, alreadyGranted: !!exists, mode: apply ? 'apply' : 'dry-run' }));
  if (exists || !apply) return;
  if (!before.etag) throw new Error('IAM etag bulunamadı; politika yazılmadı.');
  const after = structuredClone(before);
  const binding = after.bindings?.find(binding => binding.role === ROLE && !binding.condition);
  if (binding) binding.members = [...(binding.members || []), MEMBER];
  else (after.bindings ||= []).push({ role: ROLE, members: [MEMBER] });
  const backup = path.join('/Users/fikretimurge/Downloads/MEDEF-ERP-Yedekler', `iam-push-auth-reader-${Date.now()}`);
  fs.mkdirSync(backup, { recursive: true, mode: 0o700 });
  fs.writeFileSync(path.join(backup, 'before.json'), JSON.stringify(before, null, 2), { mode: 0o600, flag: 'wx' });
  fs.writeFileSync(path.join(backup, 'intended.json'), JSON.stringify(after, null, 2), { mode: 0o600, flag: 'wx' });
  await api.projects.setIamPolicy({ resource: PROJECT, requestBody: { policy: after } });
  const verified = await read();
  fs.writeFileSync(path.join(backup, 'verified.json'), JSON.stringify(verified, null, 2), { mode: 0o600, flag: 'wx' });
  if (normalized(verified) !== normalized(after)) throw new Error('Politika yazıldı ancak son okumada beklenmeyen fark var. Yedeği inceleyin.');
  console.log('Yalnız hedef hesabın salt-okuma rolü eklendi ve IAM politikasından doğrulandı.');
  console.log('IAM yedeği: ' + backup);
})().catch(error => {
  // Never print Google request configs: they can contain bearer credentials.
  console.error('IAM işlemi tamamlanamadı:', error.response?.status || error.code || '', error.response?.data?.error?.message || (error.response ? 'Google Cloud erişim hatası.' : error.message));
  process.exitCode = 1;
});
