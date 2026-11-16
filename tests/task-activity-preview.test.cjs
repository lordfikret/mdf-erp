const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const ts = require('typescript');
const source = fs.readFileSync(path.resolve(__dirname, '../src/components/task-activity.tsx'), 'utf8');
const ast = ts.createSourceFile('activity.tsx', source, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
let expression;
function visit(node) { if (ts.isVariableDeclaration(node) && node.name.getText(ast) === 'load') expression = node.initializer.getText(ast); ts.forEachChild(node, visit); } visit(ast);
function fixture(count) {
  const records = Array.from({ length: count }, (_, i) => ({ id: `r${i}`, data: () => ({ details: `İşlem ${i}` }) }));
  const state = { rows: [], busy: false, more: false, expanded: false, error: '' }, calls = [];
  let failOn = 0, stopOn = 0;
  const deps = { allowed: true, lock: { current: false }, stop: { current: false }, pendingRefresh: { current: false }, load: (...args) => load(...args), cursor: { current: undefined }, version: { current: 1 }, db: {}, taskId: 't',
    setBusy: value => { state.busy = value; }, setMore: value => { state.more = value; }, setExpanded: value => { state.expanded = value; }, setError: value => { state.error = value; }, setRows: fn => { state.rows = fn(state.rows); },
    collection: () => 'activity', query: (...args) => args, orderBy: () => ({ order: true }), startAfter: doc => ({ after: doc.id }), limit: count => ({ count }),
    getDocs: async args => {
      const limit = args.find(item => item?.count)?.count, after = args.find(item => item?.after)?.after;
      calls.push({ limit, after });
      if (calls.length === failOn) throw Error('Bağlantı');
      const first = after ? records.findIndex(item => item.id === after) + 1 : 0, docs = records.slice(first, first + limit);
      if (calls.length === stopOn) deps.stop.current = true;
      return { docs, size: docs.length };
    },
  };
  const load = Function(...Object.keys(deps), ts.transpileModule('return ' + expression, { compilerOptions: { target: ts.ScriptTarget.ES2022 } }).outputText)(...Object.values(deps));
  return { load, state, calls, deps, failOn: value => { failOn = value; }, stopOn: value => { stopOn = value; } };
}
test('ilk açılış yalnız 5 okur, tümünü göster tek çağrıda kalan bütün geçmişi getirir', async () => {
  const f = fixture(117);
  await f.load(true); assert.equal(f.state.rows.length, 5); assert.deepEqual(f.calls.map(item => item.limit), [5]); assert.equal(f.state.expanded, false);
  await f.load(); assert.equal(f.state.rows.length, 117); assert.equal(new Set(f.state.rows.map(item => item.id)).size, 117);
  assert.deepEqual(f.calls.map(item => item.limit), [5, 50, 50, 50]); assert.equal(f.state.more, false); assert.equal(f.state.expanded, true); assert.equal(f.state.busy, false);
});
test('yükleme hatası geçmişi silmez; tekrar kalan cursor konumundan devam eder', async () => {
  const f = fixture(117); await f.load(true); f.failOn(3); await f.load();
  assert.equal(f.state.rows.length, 55); assert.ok(f.state.error); assert.equal(f.state.more, true);
  f.failOn(0); await f.load(); assert.equal(f.state.rows.length, 117); assert.equal(f.state.error, '');
  await f.load(true); assert.equal(f.state.rows.length, 5); assert.equal(f.state.expanded, false);
});
test('duraklatma ve görev değişikliği eski isteğin kayıtlarını yeni ekrana eklemez', async () => {
  const f = fixture(117); await f.load(true); f.stopOn(2); await f.load(); assert.equal(f.state.rows.length, 5);
  f.stopOn(0); await f.load(); assert.equal(f.state.rows.length, 117);
  const g = fixture(8); const original = g.deps.getDocs; g.deps.getDocs = async args => { const value = await original(args); g.deps.version.current++; return value; };
  // Kapanmış ekranın isteğini denetlemek için yeni closure oluştur.
  const stale = Function(...Object.keys(g.deps), ts.transpileModule('return ' + expression, { compilerOptions: { target: ts.ScriptTarget.ES2022 } }).outputText)(...Object.values(g.deps));
  await stale(true); assert.equal(g.state.rows.length, 0);
});
test('devam eden okumada anket değişikliği gelirse bitince yalnız son beş kayıt yeniden alınır',async()=>{const f=fixture(20);f.deps.pendingRefresh.current=true;await f.load(true);await new Promise(resolve=>setImmediate(resolve));assert.deepEqual(f.calls.map(item=>item.limit),[5,5]);assert.equal(f.state.rows.length,5);assert.equal(f.state.busy,false);assert.equal(f.deps.pendingRefresh.current,false);});
