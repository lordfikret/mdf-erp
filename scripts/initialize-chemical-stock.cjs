// One-time cutover. Default: read-only audit. Never changes or deletes movement history.
// Before --apply, stop warehouse entry on old clients and refresh them after release.
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const Module = require('node:module');
const ts = require('typescript');
const dotenv = require('dotenv');
const { initializeApp, cert } = require('firebase-admin/app');
const { getFirestore } = require('firebase-admin/firestore');
const file = path.resolve(__dirname, '../src/lib/chemical-stock.ts');
const m = new Module(file, module); m.paths = module.paths;
m._compile(ts.transpileModule(fs.readFileSync(file, 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText, file);
const { buildChemicalStock, CHEMICAL_PRODUCTS } = m.exports;
for (const env of ['.env', '.env.local']) if (fs.existsSync(env)) Object.assign(process.env, dotenv.parse(fs.readFileSync(env)));
const apply = process.argv.includes('--apply');
const prepare = process.argv.includes('--prepare');
const expectedHash = process.argv.find(arg => arg.startsWith('--expected-hash='))?.slice('--expected-hash='.length);
if (apply && prepare) throw new Error('--prepare ve --apply birlikte kullanılamaz.');
async function main() {
  const credentials = process.env.GOOGLE_SERVICE_ACCOUNT_JSON ? JSON.parse(process.env.GOOGLE_SERVICE_ACCOUNT_JSON) : JSON.parse(fs.readFileSync('google-service-account.json', 'utf8'));
  if (credentials.project_id !== 'retim-takip') throw new Error('Beklenen Firebase projesi ile kimlik bilgisi uyuşmuyor.');
  const db = getFirestore(initializeApp({ projectId: 'retim-takip', credential: cert(credentials) }, 'chemical-stock-cutover'));
  const ref = db.doc('chemicalStock/current');
  const source = db.collection('chemicalLogs').limit(20001);
  const backupDir = path.resolve('.backups/chemical-warehouse');
  const result = await db.runTransaction(async tx => {
    const [existing, snapshot] = await Promise.all([tx.get(ref), tx.get(source)]);
    if (snapshot.size > 20000) throw new Error('Güvenli geçiş sınırı aşıldı; toplu aktarım planı gerekli.');
    const logs = snapshot.docs.map(doc => ({ ...doc.data(), id: doc.id }));
    const baseline = buildChemicalStock(logs);
    const hash = crypto.createHash('sha256').update(JSON.stringify(logs)).digest('hex');
    if (apply && (!expectedHash || expectedHash !== hash)) throw new Error('Onaylanan geçmiş özeti değişti veya eksik. Salt okunur denetimi tekrar yapın; bakiye yazılmadı.');
    if (existing.exists) {
      const actual = existing.data();
      const matches = actual.version === 1 && actual.movementCount === baseline.movementCount && Object.entries(CHEMICAL_PRODUCTS).every(([id, products]) => products.every(product => actual.balances?.[id]?.[product] === baseline.balances[id][product]));
      if (apply) throw new Error('Başlangıç bakiyesi zaten mevcut; üzerine yazılmadı. Önce salt okunur karşılaştırmayı inceleyin.');
      return { mode: 'audit', count: logs.length, balances: baseline.balances, summaryExists: true, matches, hash };
    }
    if (!apply && !prepare) return { mode: 'audit', count: logs.length, balances: baseline.balances, summaryExists: false, hash };
    // Persist a private, complete backup BEFORE writing any aggregate. A retried
    // transaction gets its own backup, so no backup can be silently overwritten.
    fs.mkdirSync(backupDir, { recursive: true, mode: 0o700 });
    const backupPath = path.join(backupDir, `${Date.now()}-${crypto.randomUUID()}.json`);
    fs.writeFileSync(backupPath, JSON.stringify({ project: 'retim-takip', capturedAt: new Date().toISOString(), hash, baseline, logs }), { mode: 0o600, flag: 'wx' });
    if (prepare) return { mode: 'prepared-not-activated', count: logs.length, balances: baseline.balances, hash, backupPath };
    tx.create(ref, baseline);
    tx.create(db.collection('chemicalStockMigrations').doc(), { count: logs.length, hash, timestamp: baseline.updatedAt, backupFile: path.basename(backupPath) });
    return { mode: 'initialized', count: logs.length, balances: baseline.balances, hash, backupPath };
  }, apply ? { maxAttempts: 3 } : { readOnly: true });
  console.log(JSON.stringify(result, null, 2));
}
main().catch(error => { console.error('Stok geçişi tamamlanmadı:', error.code || '', error.message); process.exitCode = 1; });
