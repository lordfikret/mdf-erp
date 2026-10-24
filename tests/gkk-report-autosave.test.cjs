const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const Module = require('node:module');
const test = require('node:test');
const ts = require('typescript');
const filename = path.resolve(__dirname, '../src/lib/latest-save-queue.ts');
const loaded = new Module(filename, module); loaded.paths = module.paths;
loaded._compile(ts.transpileModule(fs.readFileSync(filename, 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 } }).outputText, filename);
const { createLatestSaveQueue } = loaded.exports;
const deferred = () => { let resolve, reject; const promise = new Promise((a, b) => { resolve = a; reject = b; }); return { promise, resolve, reject }; };

test('ilk açılış kayıt yazmaz, hızlı değişiklikler tek güncel kayda birleşir', async () => {
  const writes = [];
  const queue = createLatestSaveQueue({ value: '' }, async value => { writes.push(value); }, () => {});
  await queue.flush();
  assert.equal(writes.length, 0);
  queue.set({ value: '1' }); queue.set({ value: '12' }); queue.set({ value: '12.89' });
  await queue.flush();
  assert.deepEqual(writes, [{ value: '12.89' }]);
  assert.equal(queue.state().dirty, false);
  assert.equal(queue.state().error, null);
  assert.ok(queue.state().savedAt);
  queue.set({ value: '12.89' }); await queue.flush();
  assert.equal(writes.length, 1);
});

test('yazma sürerken yapılan değişiklik sırayla kaydedilir, çift flush paralel istek üretmez', async () => {
  const gate = deferred();
  const writes = [];
  const queue = createLatestSaveQueue('ilk', async value => { writes.push(value); if (writes.length === 1) await gate.promise; }, () => {});
  queue.set('eski');
  const running = queue.flush();
  await Promise.resolve();
  queue.set('yeni');
  assert.equal(queue.flush(), running);
  assert.deepEqual(writes, ['eski']);
  assert.equal(queue.state().saving, true);
  gate.resolve(); await running;
  assert.deepEqual(writes, ['eski', 'yeni']);
  assert.equal(queue.state().saving, false);
  assert.equal(queue.state().dirty, false);
});

test('başarısız kayıt başarı göstermez, en son değişiklik tekrar denenebilir', async () => {
  let fail = true;
  const writes = [];
  const queue = createLatestSaveQueue('ilk', async value => { if (fail) throw new Error('Bağlantı yok'); writes.push(value); }, () => {});
  queue.set('değişiklik');
  await assert.rejects(queue.flush(), /Bağlantı yok/);
  assert.equal(queue.state().dirty, true);
  assert.equal(queue.state().savedAt, null);
  assert.equal(queue.state().error, 'Bağlantı yok');
  queue.set('en son'); fail = false;
  await queue.flush();
  assert.deepEqual(writes, ['en son']);
  assert.equal(queue.state().error, null);
});

test('kayıt sürerken ilk değere geri dönmek de kaydedilir', async () => {
  const gate = deferred(); const writes = [];
  const queue = createLatestSaveQueue('ilk', async value => { writes.push(value); if (writes.length === 1) await gate.promise; }, () => {});
  queue.set('değişik'); const running = queue.flush(); await Promise.resolve();
  queue.set('ilk'); gate.resolve(); await running;
  assert.deepEqual(writes, ['değişik', 'ilk']);
});

test('rapor otomatik kaydı formu yeniden yüklemez, kapatmadan önce kayıt beklenir', () => {
  const source = fs.readFileSync(path.resolve(__dirname, '../src/app/(dashboard)/kalite-kontrol/gkk-takip/gkk-report-form-dialog.tsx'), 'utf8');
  const hook = fs.readFileSync(path.resolve(__dirname, '../src/hooks/use-report-autosave.ts'), 'utf8');
  assert.match(source, /if \(initializedItem.current === item.id\) return/);
  assert.match(source, /ready: !!item && loadedItemId === item.id/);
  assert.match(source, /paused: uploadingPhotos/);
  assert.match(source, /await autosave.flush\(\);\s+setOpen\(false\)/);
  assert.doesNotMatch(source, /Raporu Kaydet|onClick=\{handleSave\}/);
  assert.match(source, /Tekrar Dene/);
  assert.match(hook, /900/);
  assert.match(hook, /beforeunload/);
  assert.match(hook, /addEventListener\('online'/);
});
