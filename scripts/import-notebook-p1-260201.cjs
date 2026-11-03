// User-approved, narrowly scoped transcription. No UI feature or security changes.
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const Module = require('node:module');
const ts = require('typescript');
const { initializeApp, cert } = require('firebase-admin/app');
const { getFirestore, Filter } = require('firebase-admin/firestore');
const root = path.resolve(__dirname, '..');
const SOURCE = '/Users/fikretimurge/Downloads/IMG_3785.HEIC';
const ACCOUNT = 'fikret.imurge@medefence.net';
const hash = value => crypto.createHash('sha256').update(value).digest('hex');
const canonical = value => JSON.stringify(value, (_, item) => item && typeof item === 'object' && !Array.isArray(item) ? Object.fromEntries(Object.entries(item).sort(([a],[b]) => a.localeCompare(b))) : item);
const loaded = new Map();
function load(relative) {
  const file = path.resolve(root, relative);
  if (loaded.has(file)) return loaded.get(file);
  const m = new Module(file, module); m.paths = module.paths;
  m.require = request => request.startsWith('.') ? load(path.resolve(path.dirname(file), request + '.ts')) : require(request);
  m._compile(ts.transpileModule(fs.readFileSync(file,'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText, file);
  loaded.set(file, m.exports); return m.exports;
}
const calculations = load('src/lib/production-calculations.ts');
const { ensurePackagingReportFields, packagingReportSummary } = load('src/lib/filling-line.ts');
const { fieldsForMachine } = load('src/lib/metric-synchronization.ts');
const { buildFillingProductionMetrics } = load('src/lib/filling-line-production.ts');
const { assistantBounds } = load('src/lib/production-assistant.ts');
const rows = [
  { date: '2026-10-22', tracking: '4X160929', lot: '11161024', production: 9000, scrap: 103, b: 102, values: { caseTipDeformed: 84, caseCracked: 2, coreScrap: 11, fullForm: 3, primerIncorrect: 3, shortCartridge: 2, caseSurfaceScratch: 52, coreSurfaceScratch: 3, primerDeformed: 45 } },
  { date: '2026-10-26', tracking: '3X161024', lot: '11161023', production: 4000, scrap: 611, b: 70, values: { caseTipDeformed: 2, coreScrap: 609, caseSurfaceScratch: 43, coreSurfaceScratch: 4, primerDeformed: 23 } },
  { date: '2026-10-27', tracking: '3X161024', lot: '11161023', production: 7000, scrap: 738, b: 89, values: { coreScrap: 737, primerIncorrect: 1, shortCartridge: 2, caseSurfaceScratch: 35, coreSurfaceScratch: 3, primerDeformed: 38, brandScratch: 11 } },
];
const refData = doc => ({ path: doc.ref.path, data: doc.data() });
const period = db => db.collection('productionEntries').where('queryTimestamp','>=','2026-10-20T21:00:00.000Z').where('queryTimestamp','<','2026-10-29T22:00:00.000Z').limit(2001);
function orderQuery(db, id) { return db.collection('productionEntries').where(Filter.or(...[id,'260201'].flatMap(key => [Filter.where('workOrderId','==',key), Filter.where('workOrderCustomId','==',key)]))).limit(2001); }
function checkDuplicates(documents) {
  for (const row of rows) {
    if (documents.some(doc => {
      const d = doc.data || doc;
      return d.machine === 'Paketleme 1 (9mm)' && String(d.timestamp || '').startsWith(row.date.split('-').reverse().join('.')) && (String(d.metrics?.['Lot No']) === row.lot || Number(d.metrics?.['Paketleme Adedi']) === row.production);
    })) throw Error('Potential existing row found; no duplicate import allowed.');
  }
}
function estimated(order, machines) {
  const source = fs.readFileSync(path.join(root,'src/lib/store.tsx'),'utf8');
  const ast = ts.createSourceFile('store.tsx',source,ts.ScriptTarget.Latest,true,ts.ScriptKind.TSX);
  let expression;
  const visit = node => { if (ts.isVariableDeclaration(node) && node.name.getText(ast) === 'calculateEstimatedRemainingTime') expression = node.initializer.getText(ast); ts.forEachChild(node,visit); }; visit(ast);
  if (!expression) throw Error('Existing estimate calculation unavailable.');
  const code = ts.transpileModule('return '+expression, { compilerOptions: { target: ts.ScriptTarget.ES2022 } }).outputText;
  return new Function(code)()(order,machines);
}
async function prepare(db) {
  const [ms, os, config, allMachines] = await Promise.all([
    db.collection('machines').where('name','==','Paketleme 1 (9mm)').get(),
    db.collection('workOrders').where('id_custom','==','260201').limit(2).get(),
    db.collection('fillingLineConfigurations').doc('packaging').get(),
    db.collection('machines').limit(501).get(),
  ]);
  if (ms.size !== 1 || os.size !== 1 || !config.exists || allMachines.size > 500) throw Error('Scope could not be resolved uniquely.');
  const machine = { ...ms.docs[0].data(), id: ms.docs[0].id }, order = { ...os.docs[0].data(), id: os.docs[0].id };
  if (order.status !== 'Devam Ediyor' || machine.department !== 'Paketleme Bölümü (9mm)' || order.hat !== 'Dolum Hattı (9mm)') throw Error('Scope changed.');
  const departments = await db.collection('departments').where('name','==',machine.department).limit(2).get();
  if (departments.size !== 1) throw Error('Department not unique.');
  const department = departments.docs[0].data();
  const hats = await db.collection('hats').where('name','==',department.hat).limit(2).get();
  if (hats.size !== 1 || department.hat !== order.hat) throw Error('Line hierarchy does not match order.');
  const [history, recent, existingFilling] = await Promise.all([orderQuery(db,order.id).get(),period(db).get(),db.collection('fillingLineRecords').where('workOrderId','==',order.id).limit(501).get()]);
  if (history.size > 2000 || recent.size > 2000 || existingFilling.size > 500) throw Error('Read safety bound exceeded.');
  checkDuplicates(recent.docs.map(refData));
  if (existingFilling.docs.some(doc => doc.data().machineName === machine.name && rows.some(row => row.date === doc.data().date))) throw Error('Potential filling duplicate.');
  const fields = fieldsForMachine(ensurePackagingReportFields('packaging',config.data().fields),machine);
  const sourceHash = hash(fs.readFileSync(SOURCE)), now = new Date().toISOString();
  const planned = rows.map(row => {
    const id = `notebook-${sourceHash.slice(0,20)}-${row.date.replaceAll('-','')}-0816`;
    const productionId = `filling-line-${id}`;
    const values = Object.fromEntries(fields.filter(f=>!f.computed).map(f=>[f.key,f.type==='number'?'0':'']));
    Object.assign(values,Object.fromEntries(Object.entries(row.values).map(([k,v])=>[k,String(v)])),{operator:'SANDEEP / RABİA',cartridgeTrackingNo:row.tracking,lotNo:row.lot,packagingQuantity:String(row.production),scrapTotal:String(row.scrap),secondQualityTotal:String(row.b)});
    for (const field of fields) if (field.required && !field.computed && !String(values[field.key] || '').trim()) throw Error(`Required field missing: ${field.key}`);
    const summary = packagingReportSummary(fields,[{ values }]);
    if (summary.aQuality !== row.production || summary.scrap !== row.scrap || summary.secondQuality !== row.b) throw Error(`Source sum mismatch ${row.date}`);
    const metrics = buildFillingProductionMetrics(machine,fields,values,'08:00-16:00');
    metrics['Açıklamalar'] = 'VNM MAKAROV. IMG_3785.HEIC defterinden kullanıcı onayıyla aktarıldı. Defterde saat yok; 08:00 vardiya başlangıcı temsilîdir, gerçek kayıt saati değildir.';
    const source = { fileName: 'IMG_3785.HEIC', sha256: sourceHash, datePrecision: 'day', timeBasis: 'shift-start-not-actual-entry-time', capturedOperators: 'SANDEEP / RABİA', importedAt: now, importedBy: ACCOUNT };
    const localMidnight = assistantBounds({ from:row.date,to:row.date,machineIds:[machine.id],workOrder:'260201' }).from;
    const queryTimestamp = new Date(Date.parse(localMidnight)+8*3600000).toISOString();
    const production = { machine: machine.name, metrics, workOrderId: order.id, timestamp: `${row.date.split('-').reverse().join('.')} 08:00:00`, queryTimestamp, operator: 'SANDEEP / RABİA', department: department.name, hat: department.hat, category: hats.docs[0].data().category, metricDefinitionsSnapshot: machine.metricDefinitions, fillingLineRecordId: id, fillingLineTotals: { production: row.production, scrap: row.scrap, bQuality: row.b }, sourceTranscription: source };
    const totals = calculations.calculateProductionEntryTotals(machine,{ ...production,id:productionId });
    if (totals.production !== row.production || totals.scrap !== row.scrap || totals.bQuality !== row.b) throw Error('Canonical totals mismatch.');
    const filling = { fieldsSnapshot: fields, metricDefinitionsSnapshot: machine.metricDefinitions, processType: 'packaging', date: row.date, shift: '08:00-16:00', workOrderId: order.id, workOrderNumber: '260201', machineName: machine.name, values, productionEntryId: productionId, syncStatus: 'synced', syncError: '', createdAt: now, createdBy: ACCOUNT, createdByName: 'Fikret İmurge — onaylı defter aktarımı', updatedAt: now, updatedBy: ACCOUNT, updatedByName: 'Fikret İmurge — onaylı defter aktarımı', sourceTranscription: source };
    return { productionPath:`productionEntries/${productionId}`,fillingPath:`fillingLineRecords/${id}`,production,filling,date:row.date };
  });
  const machines = allMachines.docs.map(doc=>({ ...doc.data(),id:doc.id }));
  const totals = calculations.calculateWorkOrderProductionTotals(order,[...history.docs.map(doc=>({ ...doc.data(),id:doc.id })),...planned.map(row=>({ ...row.production,id:row.productionPath.split('/')[1] }))],machines);
  const orderUpdate = { ...totals, productionRevision:(order.productionRevision || 0)+planned.length, estimatedRemainingTime:estimated({ ...order,...totals },machines) };
  if (planned.reduce((sum,row)=>sum+row.production.fillingLineTotals.production,0)!==20000) throw Error('Import totals not approved.');
  return { project:'retim-takip',sourceHash,capturedAt:now,orderPath:os.docs[0].ref.path,guards:[refData(os.docs[0]),refData(ms.docs[0]),refData(config),refData(departments.docs[0]),refData(hats.docs[0])],orderEntries:history.docs.map(refData),periodEntries:recent.docs.map(refData),fillingEntries:existingFilling.docs.map(refData),machines,planned,orderUpdate };
}
async function main() {
  const c = JSON.parse(fs.readFileSync(path.join(root,'google-service-account.json'),'utf8'));
  if (c.project_id !== 'retim-takip') throw Error('Unexpected project.');
  const db = getFirestore(initializeApp({credential:cert(c),projectId:'retim-takip'},'notebook-import'));
  const mode=process.argv[2];
  if (mode==='prepare') {
    const before=await prepare(db);
    const directory=fs.mkdtempSync('/Users/fikretimurge/Downloads/MEDEF-ERP-Yedekler/notebook-p1-260201-');fs.chmodSync(directory,0o700);
    const serialized=JSON.stringify(before,null,2);fs.writeFileSync(path.join(directory,'before-and-plan.json'),serialized,{flag:'wx',mode:0o600});fs.writeFileSync(path.join(directory,'manifest.json'),JSON.stringify({sha256:hash(serialized),sourceHash:before.sourceHash,count:3}),{flag:'wx',mode:0o600});
    console.log(JSON.stringify({backup:directory,rows:before.planned.map(r=>({date:r.date,...r.production.fillingLineTotals})),orderUpdate:before.orderUpdate}));return;
  }
  if (!['apply','verify'].includes(mode)) throw Error('Use prepare, apply or verify.');
  const directory=process.argv[3];
  if (!directory?.startsWith('/Users/fikretimurge/Downloads/MEDEF-ERP-Yedekler/notebook-p1-260201-')) throw Error('Invalid backup target.');
  const serialized=fs.readFileSync(path.join(directory,'before-and-plan.json'));const manifest=JSON.parse(fs.readFileSync(path.join(directory,'manifest.json'),'utf8'));
  if (hash(serialized)!==manifest.sha256 || hash(fs.readFileSync(SOURCE))!==manifest.sourceHash) throw Error('Backup/source checksum mismatch.');
  const before=JSON.parse(serialized);
  if (before.project!=='retim-takip'||before.planned.length!==3) throw Error('Scope mismatch.');
  if (mode==='apply') {
    if (!process.argv.includes('--approved-three-clear-rows')) throw Error('Explicit approval flag required.');
    const outcome=await db.runTransaction(async tx=>{
      const targets=before.planned.flatMap(row=>[row.productionPath,row.fillingPath]);
      const found=await tx.getAll(...targets.map(target=>db.doc(target)));
      if (found.every(doc=>doc.exists)) {before.planned.forEach((row,i)=>{if(canonical(found[i*2].data())!==canonical(row.production)||canonical(found[i*2+1].data())!==canonical(row.filling))throw Error('Existing target mismatch.');});return 'already-applied';}
      if (found.some(doc=>doc.exists)) throw Error('Partial target state; stopped.');
      const guards=await tx.getAll(...before.guards.map(item=>db.doc(item.path)));
      guards.forEach((doc,i)=>{if(!doc.exists||canonical(doc.data())!==canonical(before.guards[i].data))throw Error('Source configuration/order changed; stopped.');});
      const [history,recent,filling]=await Promise.all([tx.get(orderQuery(db,before.orderPath.split('/')[1])),tx.get(period(db)),tx.get(db.collection('fillingLineRecords').where('workOrderId','==',before.orderPath.split('/')[1]).limit(501))]);
      if (canonical(history.docs.map(refData).sort((a,b)=>a.path.localeCompare(b.path)))!==canonical([...before.orderEntries].sort((a,b)=>a.path.localeCompare(b.path)))) throw Error('Order entries changed.');
      if(recent.size>2000||filling.size>500)throw Error('Read bound changed.');checkDuplicates(recent.docs.map(refData));
      if(filling.docs.some(doc=>doc.data().machineName==='Paketleme 1 (9mm)'&&rows.some(row=>row.date===doc.data().date)))throw Error('New filling duplicate found.');
      before.planned.forEach(row=>{tx.create(db.doc(row.productionPath),row.production);tx.create(db.doc(row.fillingPath),row.filling);});
      tx.update(db.doc(before.orderPath),before.orderUpdate);return 'created';
    });
    fs.writeFileSync(path.join(directory,`apply-${Date.now()}.json`),JSON.stringify({outcome,at:new Date().toISOString(),paths:before.planned.flatMap(row=>[row.productionPath,row.fillingPath])}),{flag:'wx',mode:0o600});console.log(JSON.stringify({outcome,productionRows:3,fillingRows:3}));
  }
  const targets=await db.getAll(...before.planned.flatMap(row=>[db.doc(row.productionPath),db.doc(row.fillingPath)]));
  before.planned.forEach((row,i)=>{if(!targets[i*2].exists||!targets[i*2+1].exists||canonical(targets[i*2].data())!==canonical(row.production)||canonical(targets[i*2+1].data())!==canonical(row.filling))throw Error('Readback mismatch.');});
  const order=await db.doc(before.orderPath).get();
  for(const key of Object.keys(before.orderUpdate))if(canonical(order.data()[key])!==canonical(before.orderUpdate[key]))throw Error('Order readback mismatch.');
  console.log(JSON.stringify({verified:true,productionRows:3,fillingRows:3,production:20000,scrap:1452,bQuality:261}));
}
main().catch(error=>{console.error(JSON.stringify({error:'Import stopped safely',reason:typeof error.code==='number'?`Firestore ${error.code}`:/^(Scope|Required field|Source sum|Canonical totals|Existing target|Potential|Partial target|New filling|Order entries|Order readback|Read bound|Read safety|Backup|Import totals|Unexpected project|Department|Line hierarchy|Source configuration|Readback)/.test(error.message||'')?error.message:'Operation failed; no raw service details logged.'}));process.exitCode=1;});
