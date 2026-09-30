const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const Module = require('node:module');
const test = require('node:test');
const ts = require('typescript');

function loadHelper(name) {
  const filename = path.resolve(__dirname, '../src/lib', `${name}.ts`);
  const compiled = new Module(filename, module);
  compiled.filename = filename;
  compiled.paths = module.paths;
  compiled._compile(ts.transpileModule(fs.readFileSync(filename, 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2017 },
  }).outputText, filename);
  return compiled.exports;
}

const {
  defaultFillingLineConfiguration,
  fillingLineForProcess,
  fillingLineProcessesByLine,
  fillingLineValuesTotal,
  packagingReportSummary,
} = loadHelper('filling-line');

test('5.56 hattında kapsül çakma, dolum ve paketleme bölümleri bulunur', () => {
  assert.deepEqual(fillingLineProcessesByLine['5.56'], [
    'primer556', 'filling556', 'sorting', 'optical', 'packaging556',
  ]);
  for (const process of ['primer556', 'filling556', 'packaging556']) {
    assert.equal(fillingLineForProcess(process), '5.56');
  }
});

test('5.56 bölümleri doğru ERP bölümlerine bağlıdır', () => {
  assert.equal(defaultFillingLineConfiguration('primer556').departmentName, 'Kapsül Çakma (5.56mm)');
  assert.equal(defaultFillingLineConfiguration('filling556').departmentName, 'Dolum Bölümü (5.56mm)');
  assert.equal(defaultFillingLineConfiguration('packaging556').departmentName, 'Paketleme Bölümü (5.56mm)');
});

test('5.56 kapsül ve dolum sütunları makine metrikleriyle eşleşir', () => {
  const primerLabels = defaultFillingLineConfiguration('primer556').fields.map(field => field.label);
  const fillingLabels = defaultFillingLineConfiguration('filling556').fields.map(field => field.label);
  assert.deepEqual(primerLabels, [
    'Kovan Takip Numarası', 'Kapsül Takip Numarası', 'Kapsüllü Kovan Takip No',
    'Üretim Adedi', 'Hurda Adedi', 'Açıklamalar',
  ]);
  assert.deepEqual(fillingLabels, [
    'Kapsüllü Kovan Takip No', 'Barut Lot No', 'Barut Gramaj', 'FMJ Takip No',
    'Fişek Takip No', 'Üretim Adedi', 'Hurda Adedi', 'Açıklamalar',
  ]);
});

test('5.56 paketleme toplamları hurda ve B kaliteyi ayrı hesaplar', () => {
  const fields = defaultFillingLineConfiguration('packaging556').fields;
  const values = {
    caseTipDeformed: '2',
    caseCracked: '3',
    shortCartridge: '4',
    brandScratch: '5',
    packagingQuantity: '1000',
  };
  assert.equal(fillingLineValuesTotal(fields, values, 'scrap'), 5);
  assert.equal(fillingLineValuesTotal(fields, values, 'secondQuality'), 9);
  assert.equal(fillingLineValuesTotal(fields, values, 'production'), 1000);
});

test('paketleme alanlarında şahit numune ve yeni kalite sonuçları bulunur', () => {
  for (const process of ['packaging', 'packaging556']) {
    const keys = defaultFillingLineConfiguration(process).fields.map(field => field.key);
    assert.ok(keys.includes('witnessSampleQuantity'));
    assert.ok(keys.includes('stainedProduct'));
    assert.ok(keys.includes('coreScrap'));
  }
});

test('paketleme raporu A kalite, B kalite, hurda ve şahit numuneyi ortak toplamda hesaplar', () => {
  const fields = defaultFillingLineConfiguration('packaging556').fields;
  const records = [{
    values: {
      packagingQuantity: '1000',
      shortCartridge: '4',
      stainedProduct: '1',
      caseTipDeformed: '2',
      coreScrap: '3',
      witnessSampleQuantity: '10',
    },
  }];
  const summary = packagingReportSummary(fields, records);
  assert.equal(summary.aQuality, 1000);
  assert.equal(summary.secondQuality, 5);
  assert.equal(summary.scrap, 5);
  assert.equal(summary.witnessSample, 10);
  assert.equal(summary.totalProduction, 1020);
  assert.equal(summary.secondQualityDetails.find(item => item.key === 'stainedProduct').quantity, 1);
  assert.equal(summary.scrapDetails.find(item => item.key === 'coreScrap').quantity, 3);
  assert.equal(Number(summary.aQualityRate.toFixed(2)), 98.04);
});
