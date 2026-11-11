const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const Module = require('node:module');
const ts = require('typescript');
const file = path.resolve(__dirname, '../src/lib/task-comments-data.ts');
const m = new Module(file, module);
m._compile(ts.transpileModule(fs.readFileSync(file, 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText, file);
const { readTaskComments } = m.exports;

test('yorum değeri dizi, map, tek nesne veya geçersiz tür olsa da her zaman güvenli dizi döner', () => {
  for (const input of [null, undefined, {}, true, 5, 'yanlış', new Date()]) assert.deepEqual(readTaskComments(input), []);
  assert.equal(readTaskComments({ c1: { text: 'Eski yorum' } })[0].id, 'c1');
  assert.equal(readTaskComments({ id: 'c1', text: 'Tek yorum' })[0].text, 'Tek yorum');
  const array = readTaskComments([null, 'yanlış', 5, { id: 'c1', text: 'Doğru' }]);
  assert.equal(array.length, 1); assert.equal(array[0].id, 'c1');
});

test('eski yorum ve dosya mapleri okunur; ham kayıt, kimlik, metin, kişi ve hash korunur', () => {
  const original = Object.freeze({ c1: Object.freeze({ text: 'Geçmiş kayıt', authorId: 'person', authorName: 'Personel', pushDispatchHash: 'HASH', attachments: Object.freeze({ f1: Object.freeze({ name: 'Rapor.pdf', url: 'https://example.test/file', size: 100 }) }) }) });
  const before = JSON.stringify(original), result = readTaskComments(original);
  assert.equal(result[0].id, 'c1'); assert.equal(result[0].authorId, 'person'); assert.equal(result[0].text, 'Geçmiş kayıt'); assert.equal(result[0].pushDispatchHash, 'HASH');
  assert.equal(result[0].attachments[0].id, 'f1'); assert.equal(result[0].attachments[0].name, 'Rapor.pdf');
  assert.equal(JSON.stringify(original), before); assert.notEqual(result[0], original.c1);
});

test('bozuk iç değerler hata vermez; eski tarih nesnesi gerçek tarihiyle dönüştürülür', () => {
  const date = new Date('2026-11-11T18:00:00Z');
  assert.equal(readTaskComments([{ timestamp: { toDate: () => date } }])[0].timestamp, date.toISOString());
  const value = readTaskComments([{ text: 8, authorName: {}, timestamp: 'bozuk', attachments: { f: { name: {}, description: 5, size: 'bozuk' } } }])[0];
  assert.equal(value.text, ''); assert.equal(value.authorName, ''); assert.equal(value.timestamp, '');
  assert.equal(value.attachments[0].name, 'Dosya'); assert.equal(value.attachments[0].size, 0);
});
