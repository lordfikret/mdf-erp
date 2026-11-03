// Explicit synthetic provider smoke test; no production database access.
const fs = require('node:fs');
const path = require('node:path');
const Module = require('node:module');
const ts = require('typescript');
const dotenv = require('dotenv');
const env = { ...dotenv.parse(fs.readFileSync('.env')), ...dotenv.parse(fs.readFileSync('.env.local')) };
for (const key of ['GEMINI_API_KEY','GOOGLE_API_KEY']) if (env[key] && !process.env[key]) process.env[key] = env[key];
function load(name, overrides = {}) {
  const file = path.resolve('src', name), m = new Module(file, module); m.paths = module.paths;
  m.require = request => request === 'server-only' ? {} : Object.hasOwn(overrides, request) ? overrides[request] : request.startsWith('./') ? load(path.join(path.dirname(name),request)+'.ts', overrides) : require(request);
  m._compile(ts.transpileModule(fs.readFileSync(file,'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, esModuleInterop: true } }).outputText, file);
  return m.exports;
}
(async () => {
  try {
    const { ai } = load('ai/genkit.ts');
    let syntheticReads = 0;
    const db = { collection(name) {
      if (!['machines','productionEntries','workOrders'].includes(name)) throw new Error('Unexpected access prohibited');
      const chain = { limit: () => chain, where: () => chain, orderBy: () => chain, get: async () => {
        syntheticReads++;
        return { size: 1, docs: name === 'workOrders'
          ? [{ id: 'test-order', data: () => ({ id_custom: '260150' }) }]
          : name === 'machines'
          ? [{ id: 'test-m1', data: () => ({ name: 'Kovan Pres 1', department: 'Kovan Pres', metricDefinitions: [{ name: 'Üretim', type: 'number', role: 'primary' }, { name: 'Hurda', type: 'number', role: 'scrap' }] }) }]
          : [{ id: 'test-entry', data: () => ({ machine: 'Kovan Pres 1', department: 'Kovan Pres', workOrderId: 'test-order', timestamp: '2026-10-09T10:00:00Z', queryTimestamp: '2026-10-09T10:00:00.000Z', metrics: { Üretim: 1000, Hurda: 10 } }) }] };
      } };
      return chain;
    } };
    const server = load('lib/production-assistant-server.ts', {
      '@/ai/genkit': { ai },
      './push-server': { pushActor: async () => ({ id: 'synthetic-test', data: { role: 'Admin' } }), pushDatabase: () => db },
    });
    const result = await server.askAssistant('synthetic-token', '260150 iş emrinin geçen ayki Kovan Pres üretim adetlerini ver');
    if (!result.report || result.report.totals.production !== 1000 || !result.reply.trim() || result.needsClarification) throw new Error('Chat response mismatch');
    const followup = await server.askAssistant('synthetic-token', 'BU İŞ EMRİNDEKİ TÜM MAKİNELER', [], result.report.id);
    if (!followup.report || followup.report.scope.workOrder !== '260150' || !followup.reply.trim() || followup.needsClarification) throw new Error('Followup context mismatch');
    console.log(JSON.stringify({ syntheticData: true, model: 'gemini-2.5-flash-lite', from: result.report.scope.from, to: result.report.scope.to, textReply: true, correctProduction: true, followupWorkOrderPreserved: true, syntheticReads, liveDatabaseReads: 0 }));
  } catch (error) {
    console.log(JSON.stringify({ success: false, type: error.name, message: error.name === 'AssistantError' ? error.message : 'Model testi tamamlanamadı' }));
    process.exitCode = 1;
  }
})();
