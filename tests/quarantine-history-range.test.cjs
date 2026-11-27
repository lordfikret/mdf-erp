const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const Module = require('node:module');
const test = require('node:test');
const ts = require('typescript');

function load(name, mocks = {}) {
  const filename = path.resolve(__dirname, '../src/lib', name + '.ts');
  const compiled = new Module(filename, module);
  compiled.require = id => {
    assert.ok(id in mocks, `Unexpected import: ${id}`);
    return mocks[id];
  };
  compiled._compile(ts.transpileModule(fs.readFileSync(filename, 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS } }).outputText, filename);
  return compiled.exports;
}
const range = { from: '2026-11-24', to: '2026-11-24' };
function mockLoader(read) {
  return load('quarantine-history-range', {
    'firebase/firestore': {
      getDocsFromServer: read, collection: (_, name) => name, query: (...parts) => parts,
      documentId: () => 'id', orderBy: field => ['orderBy', field],
      startAfter: doc => ['after', doc.id], limit: count => ['limit', count],
    },
    './firebase/config': { db: {} },
    './quarantine-entry-date': load('quarantine-entry-date'),
    './quarantine-history': load('quarantine-history'),
  });
}

test('geçmiş işlemler KKTC gününe göre sınırları ve eski kayıtları kapsar', async () => {
  const docs = Array.from({ length: 150 }, (_, i) => ({ id: String(i), data: () => ({ entryDate: '2026-10-01' }) }));
  const timestamp = time => ({ id: time, timestamp: time });
  const history = [
    timestamp('2026-11-23T21:59:59.999Z'),
    timestamp('2026-11-23T22:00:00.000Z'),
    timestamp('2026-11-24T21:59:59.999Z'),
    timestamp('2026-11-24T22:00:00.000Z'),
  ];
  const requests = [];
  const { loadQuarantineHistoryRange } = mockLoader(async query => {
    requests.push(query);
    return requests.length === 1 ? { docs, size: docs.length } : {
      docs: [
        { id: 'changed', data: () => ({ entryDate: '2026-11-26', history }) },
        { id: 'legacy', data: () => ({ entryDate: '2026-10-01', status: 'released', releaseDate: '2026-11-24' }) },
      ], size: 2,
    };
  });
  const result = await loadQuarantineHistoryRange(range, new AbortController().signal);
  assert.deepEqual(requests, [
    ['quarantineItems', ['orderBy', 'id'], ['limit', 150]],
    ['quarantineItems', ['orderBy', 'id'], ['after', '149'], ['limit', 150]],
  ]);
  assert.deepEqual(result[0].history, history.slice(1, 3));
  assert.deepEqual(result[1].history.map(event => event.id), ['legacy-release']);
});

test('geçersiz aralık sorgulanmaz, iptal edilen sorgu sonraki sayfayı okumaz', async () => {
  let reads = 0;
  const controller = new AbortController();
  const { loadQuarantineHistoryRange } = mockLoader(async () => {
    reads++;
    controller.abort();
    return { docs: [], size: 150 };
  });
  await assert.rejects(loadQuarantineHistoryRange({ from: '2026-02-30', to: range.to }, controller.signal), /Geçerli/);
  await assert.rejects(loadQuarantineHistoryRange({ from: '2026-11-25', to: range.to }, controller.signal), /Geçerli/);
  assert.equal(reads, 0);
  await assert.rejects(loadQuarantineHistoryRange(range, controller.signal), { name: 'AbortError' });
  assert.equal(reads, 1);
});
