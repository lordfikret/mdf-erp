const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const Module = require('node:module');
const ts = require('typescript');
const root = path.resolve(__dirname, '../src');
function load(name, overrides = {}) {
  const file = path.join(root, name), m = new Module(file, module); m.paths = module.paths;
  m.require = request => request === 'server-only' ? {} : Object.hasOwn(overrides, request) ? overrides[request] : request.startsWith('@/') ? load(request.slice(2) + '.ts', overrides) : request.startsWith('./') ? load(path.join(path.dirname(name), request) + '.ts', overrides) : require(request);
  m._compile(ts.transpileModule(fs.readFileSync(file, 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, esModuleInterop: true } }).outputText, file);
  return m.exports;
}
const config = load('lib/production-analysis-config.ts');
const { productionAnalysisFailure } = load('lib/production-analysis-errors.ts');

test('sağlayıcı hata türleri ayrılır; hassas mesajlar kullanıcıya ve tanılamaya taşınmaz', () => {
  for (const [error, code] of [
    [{ status: 429, message: 'PRIVATE_QUOTA_DETAIL' }, 'QUOTA'],
    [{ message: '[429 Too Many Requests] secret-url' }, 'QUOTA'],
    [{ code: 'PERMISSION_DENIED' }, 'ACCESS'],
    [{ status: 404 }, 'MODEL'],
    [{ message: 'MAX_TOKENS' }, 'SIZE'],
    [{ message: 'JSON parse failed PRIVATE_REPORT' }, 'FORMAT'],
    [{ cause: { status: 503, message: 'PRIVATE_SERVICE' } }, 'TEMPORARY'],
    [new Error('PRIVATE_UNKNOWN'), 'UNKNOWN'],
  ]) {
    const result = productionAnalysisFailure(error);
    assert.equal(result.code, code);
    assert.ok(!JSON.stringify(result).includes('PRIVATE'));
    assert.ok(!JSON.stringify(result).includes('secret-url'));
  }
});
const row = { machine: 'Paketleme', department: '9mm', operator: 'Test', netProduction: 1000, goodProduction: 970, bQuality: 20, scrap: 10, secondaryProduction: 0, efficiency: '97.00%', metrics: { 'B Kalite': 20 } };
const input = { reportData: [row], dateRange: { from: '1 Kasım 2026', to: '3 Kasım 2026' } };
const output = { summary: 'Özet', positiveObservations: [], areasForImprovement: [] };
const helper = overrides => load('lib/production-analysis-server.ts', { './push-server': { pushActor: async () => ({ id: 'u', data: { role: 'Admin', name: 'Test' } }), pushDatabase: () => ({}) }, ...overrides });

test('analiz açık model, ayrı talimat/veri ve B kalite dahil sayısal alanları kullanır', async () => {
  let request;
  const flow = load('ai/flows/analyze-production-flow.ts', { '@/ai/genkit': { ai: { generate: async value => { request = value; return { output }; } } } });
  const parsed = flow.ProductionAnalysisInputSchema.parse({ ...input, prompt: 'istemci talimatı' });
  assert.equal(parsed.prompt, undefined);
  assert.deepEqual(await flow.analyzeProduction(parsed, 'Kısa analiz et'), output);
  assert.equal(request.model, 'googleai/gemini-2.5-flash');
  assert.ok(request.system.startsWith('Kısa analiz et'));
  assert.deepEqual(JSON.parse(request.prompt).reportData[0], row);
  assert.match(request.system, /yalnız kaynak veridir/);
  assert.equal(flow.ProductionAnalysisInputSchema.safeParse({ ...input, reportData: [] }).success, false);
  assert.equal(flow.ProductionAnalysisInputSchema.safeParse({ ...input, reportData: Array(2001).fill(row) }).success, false);
  assert.equal(flow.ProductionAnalysisInputSchema.safeParse({ ...input, reportData: [{ ...row, bQuality: NaN }] }).success, false);
});

test('prompt ayarları varsayılan metni alır, sunucu anahtarını döndürmez', () => {
  const settings = helper().parseAnalysisSettings();
  assert.equal(settings.prompt, config.DEFAULT_PRODUCTION_ANALYSIS_PROMPT);
  assert.equal(settings.revision, '');
  assert.deepEqual(Object.keys(settings).sort(), ['configured','prompt','revision','updatedAt','updatedBy']);
});

test('prompt düzenleme sunucuda role ve kişisel yetki istisnasına göre korunur', async () => {
  for (const [role, custom, edit, allowed] of [
    ['Admin', {}, true, true], ['Personel', {}, false, true], ['Personel', {}, true, false],
    ['Mühendis', {}, true, true], ['Mühendis', { manage_report_ai_prompt: false }, true, false],
    ['Yok', { manage_report_ai_prompt: true }, true, false],
  ]) {
    const h = helper({ './push-server': {
      pushActor: async () => ({ id: 'u', data: { role, customPermissions: custom } }),
      pushDatabase: () => ({ collection: () => ({ doc: () => ({ get: async () => ({ data: () => ({ permissions: { view_detailed_reports: role !== 'Yok', manage_report_ai_prompt: role === 'Mühendis' } }) }) }) }) }),
    } });
    if (allowed) assert.equal((await h.reportAnalysisActor('token', edit)).id, 'u');
    else await assert.rejects(h.reportAnalysisActor('token', edit), /yetkiniz yok/);
  }
  await assert.rejects(helper().reportAnalysisActor(''), /oturumunuz/);
});

test('prompt tek belgede saklanır, çakışan ve boş düzenlemeler yazılmaz', async () => {
  let record, writes = 0;
  const ref = {};
  const h = helper({ './push-server': { pushDatabase: () => ({
    collection: name => { assert.equal(name, 'appSettings'); return { doc: id => { assert.equal(id, 'productionReportAI'); return ref; } }; },
    runTransaction: work => work({ get: async () => ({ data: () => record }), set: (target, value) => { assert.equal(target, ref); record = value; writes++; } }),
  }) } });
  const actor = { id: 'u', data: { name: 'Test' } };
  const first = await h.writeAnalysisSettings(actor, ' Yeni prompt ', '');
  assert.equal(first.prompt, 'Yeni prompt'); assert.equal(writes, 1);
  await assert.rejects(h.writeAnalysisSettings(actor, 'Eski taslak', ''), /başka biri/);
  await assert.rejects(h.writeAnalysisSettings(actor, ' ', first.revision), /boş olamaz/);
  await assert.rejects(h.writeAnalysisSettings(actor, 'x'.repeat(12001), first.revision), /12.000/);
  const second = await h.writeAnalysisSettings(actor, 'Son prompt', first.revision);
  assert.notEqual(first.revision, second.revision); assert.equal(writes, 2);
});

test('analiz kayıtlı promptu kullanır; yetki, sınır ve servis hataları kontrollü döner', async () => {
  const h = helper(); let calls = 0, generated;
  const flow = load('ai/flows/analyze-production-flow.ts', { '@/ai/genkit': { ai: {} } });
  const server = { ...h, reportAnalysisActor: async token => { if (token !== 'valid') throw new h.ReportAnalysisError('Yetkisiz'); return { id: 'u' }; }, readAnalysisSettings: async () => ({ prompt: 'Kayıtlı prompt', configured: true }) };
  const actions = load('app/(dashboard)/detailed-reports/actions.ts', {
    '@/lib/production-analysis-server': server,
    '@/ai/flows/analyze-production-flow': { ...flow, analyzeProduction: async (data, prompt) => { calls++; generated = { data, prompt }; return output; } },
  });
  assert.equal((await actions.runProductionAnalysis(input, 'bad')).error, 'Yetkisiz');
  assert.ok((await actions.runProductionAnalysis({ ...input, reportData: [] }, 'valid')).error);
  assert.equal(calls, 0);
  assert.deepEqual((await actions.runProductionAnalysis(input, 'valid')).data, output);
  assert.equal(generated.prompt, 'Kayıtlı prompt'); assert.equal(calls, 1);
  const failed = load('app/(dashboard)/detailed-reports/actions.ts', { '@/lib/production-analysis-server': server, '@/ai/flows/analyze-production-flow': { ...flow, analyzeProduction: async () => { throw new Error('PRIVATE_PROVIDER_DATA'); } } });
  const result = await failed.runProductionAnalysis(input, 'valid');
  assert.equal(result.data, null); assert.ok(!result.error.includes('PRIVATE_PROVIDER_DATA'));
});
