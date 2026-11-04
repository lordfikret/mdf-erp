// Local-only setup. Never logs or copies OAuth secrets into the repository.
const fs = require('node:fs');
const http = require('node:http');
const os = require('node:os');
const path = require('node:path');
const { randomBytes, createHash } = require('node:crypto');
const { google } = require('googleapis');

const sender = 'fikret.imurge@medefence.net';
const directory = path.join(os.homedir(), '.medef-erp');
const target = path.join(directory, 'task-gmail.json');
const sendScope = 'https://www.googleapis.com/auth/gmail.send';

async function selfTest() {
  if ((fs.statSync(target).mode & 0o077) !== 0) throw new Error('İzinler geçersiz');
  const cfg = JSON.parse(fs.readFileSync(target, 'utf8'));
  if (cfg.sender !== sender) throw new Error('Yanlış gönderici');
  const auth = new google.auth.OAuth2(cfg.clientId, cfg.clientSecret);
  auth.setCredentials({ refresh_token: cfg.refreshToken });
  const raw = Buffer.from([`From: MEDEF ERP <${sender}>`, `To: ${sender}`, 'Subject: MEDEF ERP - Gmail local test', 'MIME-Version: 1.0', 'Content-Type: text/plain; charset=UTF-8', '', 'Bu mesaj, ERP gorev e-postasi baglantisinin yerel denemesidir. Personel adreslerine gonderim yapilmadi.'].join('\r\n')).toString('base64url');
  await google.gmail({ version: 'v1', auth }).users.messages.send({ userId: 'me', requestBody: { raw } }, { retry: false, timeout: 12000 });
  console.log(`Gmail test mesajını kabul etti: ${sender}`);
}

async function setup(clientFile) {
  if (!clientFile || fs.existsSync(target)) { console.error('Masaüstü OAuth JSON dosya yolunu verin; mevcut bağlantı dosyasının üzerine yazılmaz.'); process.exitCode = 1; return; }
  const config = JSON.parse(fs.readFileSync(clientFile, 'utf8')).installed;
  if (!config?.client_id || !config.client_secret) throw new Error('Desktop OAuth client gerekli');
  const state = randomBytes(32).toString('base64url');
  const codeVerifier = randomBytes(48).toString('base64url');
  const challenge = createHash('sha256').update(codeVerifier).digest('base64url');
  let oauth;
  const server = http.createServer(async (request, response) => {
    const url = new URL(request.url || '/', 'http://127.0.0.1');
    if (request.method !== 'GET' || url.pathname !== '/oauth/callback' || url.searchParams.get('state') !== state) { response.writeHead(404).end(); return; }
    clearTimeout(expiry);
    try {
      const code = url.searchParams.get('code');
      if (!code || url.searchParams.has('error')) throw new Error('Onay yok');
      const { tokens } = await oauth.getToken({ code, codeVerifier });
      if (!tokens.id_token || !tokens.refresh_token || !tokens.scope?.split(' ').includes(sendScope)) throw new Error('Gerekli izin yok');
      const identity = (await oauth.verifyIdToken({ idToken: tokens.id_token, audience: config.client_id })).getPayload();
      if (identity?.email?.toLowerCase() !== sender || identity.email_verified !== true) throw new Error('Yanlış Google hesabı');
      fs.mkdirSync(directory, { recursive: true, mode: 0o700 });
      fs.writeFileSync(target, JSON.stringify({ sender, clientId: config.client_id, clientSecret: config.client_secret, refreshToken: tokens.refresh_token }), { flag: 'wx', mode: 0o600 });
      response.writeHead(200, { 'Content-Type': 'text/plain; charset=utf-8' }).end('MEDEF ERP Gmail bağlantısı hazır. Bu sekmeyi kapatabilirsiniz.');
      console.log('Gönderen doğrulandı ve yerel bağlantı güvenli dosyaya kaydedildi.');
    } catch {
      response.writeHead(400, { 'Content-Type': 'text/plain; charset=utf-8' }).end('Bağlantı tamamlanamadı. Doğru Google hesabını ve gönderim iznini kontrol edin.');
      console.error('Gmail onayı tamamlanamadı; bağlantı kaydedilmedi.'); process.exitCode = 1;
    } finally { server.close(); }
  });
  const expiry = setTimeout(() => { console.error('Gmail onayı için süre doldu.'); process.exitCode = 1; server.close(); }, 5 * 60000);
  server.listen(0, '127.0.0.1', () => {
    const redirectUri = `http://127.0.0.1:${server.address().port}/oauth/callback`;
    oauth = new google.auth.OAuth2(config.client_id, config.client_secret, redirectUri);
    console.log(oauth.generateAuthUrl({ access_type: 'offline', prompt: 'consent', login_hint: sender, state, code_challenge_method: 'S256', code_challenge: challenge, scope: ['openid', 'email', sendScope] }));
  });
}

(process.argv[2] === '--test' ? selfTest() : setup(process.argv[2])).catch(() => {
  console.error('Gmail işlemi tamamlanamadı. OAuth dosyasını, gönderim iznini ve Gmail API ayarını kontrol edin.'); process.exitCode = 1;
});
