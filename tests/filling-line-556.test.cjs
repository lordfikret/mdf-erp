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
