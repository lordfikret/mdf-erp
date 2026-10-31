// Generates local-only secrets without printing their values or changing cloud settings.
const fs = require('node:fs');
const path = require('node:path');
const webpush = require('web-push');
const file = path.join(__dirname, '..', '.env.local');
const previous = fs.existsSync(file) ? fs.readFileSync(file, 'utf8') : '';
if (/^WEB_PUSH_(PUBLIC|PRIVATE)_KEY=/m.test(previous)) {
  console.log('Bildirim anahtarları zaten tanımlı; mevcut anahtarlar değiştirilmedi.');
} else {
  const keys = webpush.generateVAPIDKeys();
  fs.writeFileSync(file, previous + `\nWEB_PUSH_PUBLIC_KEY=${keys.publicKey}\nWEB_PUSH_PRIVATE_KEY=${keys.privateKey}\nWEB_PUSH_SUBJECT=mailto:fikret.imurge@medefence.net\n`, { mode: 0o600 });
  fs.chmodSync(file, 0o600);
  console.log('Yerel bildirim anahtarları .env.local içine kaydedildi. Anahtar değerleri gizlidir; dosyayı Git’e eklemeyin.');
}
