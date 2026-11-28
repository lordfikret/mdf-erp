// Provision one local preview reader; never modify Firebase accounts or claims.
const {initializeApp,cert} = require('firebase-admin/app');
const {getAuth} = require('firebase-admin/auth');
const fs = require('node:fs/promises');
const path = require('node:path');
const {homedir} = require('node:os');
(async()=>{
  const email=process.argv[2];
  if (!email || process.env.FIREBASE_AUTH_EMULATOR_HOST) throw Error('Gerçek ERP hesabı gerekli.');
  const app=initializeApp({credential:cert(require('../google-service-account.json')),projectId:'retim-takip'});
  const account=await getAuth(app).getUserByEmail(email);
  if (account.disabled) throw Error('Hesap etkin değil.');
  const dir=path.join(homedir(),'Library','Application Support','MedefERP','local-catalog');
  await fs.mkdir(dir,{recursive:true,mode:0o700});
  await fs.writeFile(path.join(dir,'readers.json'),JSON.stringify([account.uid]),{flag:'wx',mode:0o600});
  console.log('Yerel okuma izni tanımlandı.');
})().catch(e=>{ console.error('Yetki tanımlanamadı:',e.code || 'yapılandırma hatası'); process.exitCode=1; });
