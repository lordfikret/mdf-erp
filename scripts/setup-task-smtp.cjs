// Local-only Hostinger setup. Reads mailbox password without echoing it.
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const readline = require('node:readline/promises');
const { Writable } = require('node:stream');
const nodemailer = require('nodemailer');

const sender = 'info@medeferp.com';
const recipient = 'fikret.imurge@medefence.net';
const dir = path.join(os.homedir(), '.medef-erp');
const file = path.join(dir, 'task-smtp.json');

async function main() {
  const test = process.argv[2] === '--test';
  let password;
  if (test) {
    if ((fs.statSync(file).mode & 0o077) !== 0) throw new Error();
    const config = JSON.parse(fs.readFileSync(file, 'utf8'));
    if (config.sender !== sender) throw new Error();
    password = config.password;
  } else {
    if (!process.stdin.isTTY) { console.error('Parolayı gizli girmek için bu komutu kendi terminalinizde çalıştırın.'); process.exitCode = 1; return; }
    if (fs.existsSync(file)) { console.error('Yerel bağlantı zaten var. Test için --test kullanın.'); process.exitCode = 1; return; }
    const muted = new Writable({ write(_chunk, _encoding, done) { done(); } });
    const input = readline.createInterface({ input: process.stdin, output: muted, terminal: true });
    console.log(`${sender} posta kutusu parolası (yazarken görünmez):`);
    try { password = await input.question(''); } finally { input.close(); }
  }
  if (typeof password !== 'string' || !password) throw new Error();
  const transport = nodemailer.createTransport({
    host: 'smtp.hostinger.com', port: 465, secure: true, auth: { user: sender, pass: password },
    connectionTimeout: 7000, greetingTimeout: 7000, socketTimeout: 10000,
    disableFileAccess: true, disableUrlAccess: true,
  });
  try {
    if (test) {
      const result = await transport.sendMail({ from: { name: 'MEDEF ERP', address: sender }, to: recipient, subject: 'MEDEF ERP – yerel e-posta testi', text: 'Bu test mesajı yalnızca ERP yöneticisine gönderildi. Görev kaydı oluşturulmadı.' });
      if (result.accepted.length !== 1 || result.rejected.length) throw new Error();
      console.log(`Hostinger test mesajını kabul etti: ${recipient}`);
    } else {
      await transport.verify();
      fs.mkdirSync(dir, { recursive: true, mode: 0o700 });
      fs.writeFileSync(file, JSON.stringify({ sender, password }), { flag: 'wx', mode: 0o600 });
      console.log('Hostinger SMTP bağlantısı doğrulandı. Ayar repo dışında kaydedildi; henüz e-posta gönderilmedi.');
    }
  } finally { transport.close(); }
}

main().catch(() => { console.error('Hostinger SMTP işlemi tamamlanamadı. Posta kutusu parolasını ve SMTP erişimini kontrol edin.'); process.exitCode = 1; });
