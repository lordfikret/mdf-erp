const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const ts = require('typescript');

const read = file => fs.readFileSync(path.resolve(__dirname, '..', file), 'utf8');
function load(file, deps = {}) {
  const { outputText } = ts.transpileModule(read(file), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  });
  const exports = {};
  new Function('exports', 'require', outputText)(exports, name => {
    assert.ok(Object.hasOwn(deps, name), name);
    return deps[name];
  });
  return exports;
}

const scoped = load('src/lib/scoped-reader.ts');
const { recentGkkTrackingRange } = load('src/lib/gkk-tracking-range.ts');

test('GKK ilk açılışta bugün dahil yedi takvim gününü alır', () => {
  const today = new Date(2026, 0, 3, 14, 30);
  const range = recentGkkTrackingRange(today);
  assert.deepEqual(range, { from: new Date(2025, 11, 28), to: new Date(2026, 0, 3) });
  assert.equal(today.getHours(), 14);
  assert.deepEqual(scoped.dateReadBounds(range), {
    from: new Date(2025, 11, 28).toISOString(),
    to: new Date(2026, 0, 3, 23, 59, 59, 999).toISOString(),
  });
});

test('uygulanan aralık tek sorguya girer, tarih değişince önceki dinleyici kapanır', () => {
  const streams = [];
  const states = [];
  let stateIndex = 0;
  let effectDeps;
  let cleanup;
  const { useGkkTrackingRecords } = load('src/hooks/use-gkk-tracking-records.ts', {
    react: {
      useState(initial) {
        const index = stateIndex++;
        if (!(index in states)) states[index] = initial;
        return [states[index], next => { states[index] = typeof next === 'function' ? next(states[index]) : next; }];
      },
      useEffect(effect, deps) {
        if (!effectDeps || deps.some((value, i) => value !== effectDeps[i])) {
          cleanup?.();
          effectDeps = deps;
          cleanup = effect();
        }
      },
    },
    'firebase/firestore': {
      collection: (_, name) => name,
      where: (...args) => args,
      orderBy: (...args) => args,
      query: (...args) => args,
      onSnapshot(query, receive, fail) {
        const stream = { query, receive, fail, closed: false };
        streams.push(stream);
        return () => { stream.closed = true; };
      },
    },
    '@/lib/firebase/config': { db: {} },
    '@/lib/scoped-reader': scoped,
  });
  const today = new Date(2026, 10, 23, 16);
  const render = (range, user = 'u1') => {
    stateIndex = 0;
    return useGkkTrackingRecords(user || undefined, range);
  };
  const rows = id => ({ docs: [{ id, data: () => ({ product: 'Örnek' }) }] });
  const recent = recentGkkTrackingRange(today);
  assert.equal(render(recent, null).loading, false);
  assert.equal(streams.length, 0);
  assert.equal(render(recent).loading, true);
  assert.deepEqual(streams[0].query, [
    'gkkItems',
    ['acceptanceDate', '>=', new Date(2026, 10, 17).toISOString()],
    ['acceptanceDate', '<=', new Date(2026, 10, 23, 23, 59, 59, 999).toISOString()],
    ['acceptanceDate', 'desc'],
  ]);
  streams[0].receive(rows('recent'));
  assert.equal(render(recentGkkTrackingRange(today)).items[0].id, 'recent');
  assert.equal(streams.length, 1);
  const historical = { from: new Date(2026, 9, 1) };
  assert.deepEqual(render(historical).items, []);
  assert.equal(streams[0].closed, true);
  streams[1].receive(rows('historical'));
  streams[0].receive(rows('stale'));
  assert.equal(render(historical).items[0].id, 'historical');
  streams[1].fail();
  const error = render(historical);
  assert.equal(error.failed, true);
  error.retry();
  assert.equal(render(historical).loading, true);
  assert.equal(streams[1].closed, true);
  cleanup();
  assert.equal(streams[2].closed, true);
});

test('GKK tarih alanları geçerli aralığı otomatik uygular ve bekleyen ara sorguyu iptal eder', () => {
  const dir = 'src/app/(dashboard)/kalite-kontrol/gkk-takip/';
  const page = read(dir + 'page.tsx');
  assert.doesNotMatch(page, /fetchGkkItems|Tüm Tarihler/);
  assert.match(page, /id="gkk-from" type="date".*onChange=\{event => setDraftFrom\(event.target.value\)\}/);
  assert.match(page, /id="gkk-to" type="date".*onChange=\{event => setDraftTo\(event.target.value\)\}/);
  assert.match(page, /validDraft = isValid\(from\) && isValid\(to\) && from <= to/);
  assert.doesNotMatch(page, />Uygula</);
  assert.match(page, /if \(!validDraft \|\| !hasDateChange\) return;\s*const timer = window\.setTimeout\(\(\) => setDate\(\{ from, to \}\), 450\);\s*return \(\) => window\.clearTimeout\(timer\)/);
});

test('GKK liste ekranı rapor editörünü ve PDF araçlarını açılışta yüklemez', () => {
  const dir = 'src/app/(dashboard)/kalite-kontrol/gkk-takip/';
  const page = read(dir + 'page.tsx');
  const dialog = read(dir + 'gkk-report-form-dialog.tsx');
  assert.match(page, /dynamic\(\(\) => import\("\.\/gkk-report-form-dialog"\)/);
  assert.match(page, /isReportOpen && reportItem && <GkkReportFormDialog/);
  assert.doesNotMatch(dialog, /from ["'](?:jspdf|html2canvas)["']/);
  assert.match(dialog.slice(dialog.indexOf('const handleDownloadPDF')), /import\('html2canvas'\), import\('jspdf'\)/);
});
