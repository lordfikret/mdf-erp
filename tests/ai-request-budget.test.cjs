const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const Module = require('node:module');
const ts = require('typescript');
const file = path.resolve(__dirname, '../src/lib/ai-request-budget.ts');
const compiled = new Module(file, module);
compiled.paths = module.paths;
compiled.require = name => name === 'server-only' ? {} : name === '@/ai/genkit' ? { ai: {} } : require(name);
compiled._compile(ts.transpileModule(fs.readFileSync(file, 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText, file);
const {quotaDetails, budgetedAi, AiQuotaError} = compiled.exports;

test('402 ön ödeme eksikliği kota hatası olarak gösterilmez', () => {
  const detail = quotaDetails({status: 402, message: 'RESOURCE_EXHAUSTED: Your prepayment credits are depleted.'});
  assert.equal(detail.payment, true);
  assert.equal(detail.quota, false);
  assert.equal(quotaDetails({code: 429, message: 'requests_per_day quota exceeded; retry in 38877s'}).daily, true);
});

test('bakiye hatası otomatik tekrarlanmaz; sonraki kullanıcı isteği çalışabilir', async () => {
  let calls = 0;
  await assert.rejects(budgetedAi('payment-test', async () => {
    calls++;
    throw {status: 402, message: 'secret-provider-detail RESOURCE_EXHAUSTED'};
  }), error => error instanceof AiQuotaError && /bakiye/.test(error.message) && !error.message.includes('secret-provider-detail'));
  assert.equal(calls, 1);
  assert.equal(await budgetedAi('payment-test', async () => 'ok'), 'ok');
});

test('429 sonrası aynı model için gereksiz tekrar çağrısı durdurulur', async () => {
  let calls = 0;
  const request = () => {calls++; throw {status: 429, message: 'requests_per_day quota exceeded'};};
  await assert.rejects(budgetedAi('daily-test', request), /günlük kotası/);
  await assert.rejects(budgetedAi('daily-test', request), /Gereksiz tekrar/);
  assert.equal(calls, 1);
});

test('iki eşzamanlı istek sınırı ve başarısızlık sonrası kilit bırakma', async () => {
  let finish;
  const gate = new Promise(resolve => {finish = resolve;});
  const a = budgetedAi('parallel-test', () => gate);
  const b = budgetedAi('parallel-test', () => gate);
  await assert.rejects(budgetedAi('parallel-test', async () => 'blocked'), /iki isteği/);
  finish('ok');
  assert.deepEqual(await Promise.all([a, b]), ['ok', 'ok']);
  await assert.rejects(budgetedAi('parallel-test', async () => {throw Error('network');}), /network/);
  assert.equal(await budgetedAi('parallel-test', async () => 'released'), 'released');
});
