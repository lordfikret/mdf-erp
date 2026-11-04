const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const Module = require('node:module');
const test = require('node:test');
const ts = require('typescript');
const React = require('react');
const { renderToStaticMarkup } = require('react-dom/server');
const filename = path.resolve(__dirname, '../src/components/gkk-sample-label.tsx');
const helper = new Module(filename, module);
helper.filename = filename; helper.paths = module.paths;
helper._compile(ts.transpileModule(fs.readFileSync(filename, 'utf8'), {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020, jsx: ts.JsxEmit.React },
}).outputText, filename);

test('numune etiketi sandık palet eki olmadan sade lot ve numune adedi kullanır', () => {
  for (const [width, height] of [[70,100],[100,70]]) {
    const html = renderToStaticMarkup(React.createElement(helper.exports.GkkSampleLabel, {
      item: { product: 'Cup', supplier: 'Firma', rawMaterialLot: '260010138', invoiceNumber: 'F-1', quantityUnits: 5000, quantityKg: 25, shipmentDate: '2026-10-10T12:00:00Z', acceptanceDate: '2026-10-11T12:00:00Z', status: 'Şartlı Kabul' },
      width, height, quantity: '5', date: '2026-10-13', description: 'Kontrol için ayrıldı.',
    }));
    assert.match(html, /GKK NUMUNE ETİKETİ/);
    assert.match(html, /260010138/);
    assert.match(html, /13.10.2026/);
    assert.match(html, /Numune Adedi/);
    assert.match(html, /lucide-triangle-alert/);
    assert.doesNotMatch(html, /260010138-|Sandık|Palet/);
    for (const field of ['Sevk Tarihi', 'Kontrol Tarihi', 'Gelen Miktar', 'Onay Durumu', 'Şartlı Kabul', '5.000 adet', '25 kg', 'Kontrol için ayrıldı.']) assert.ok(html.includes(field), field);
    assert.match(html, new RegExp('width:' + width + 'mm'));
  }
});

test('numune etiketi isteğe bağlı son sayfadır ve boş son sayfa eklenmez', () => {
  const source = fs.readFileSync(path.resolve(__dirname, '../src/app/(dashboard)/kalite-kontrol/gkk-takip/page.tsx'), 'utf8');
  assert.match(source, /\[includeSample, setIncludeSample\] = React.useState\(false\)/);
  assert.match(source, /includeSample && <GkkSampleLabel/);
  assert.ok(source.indexOf('includeSample && <GkkSampleLabel') > source.indexOf('key={index}', source.indexOf('id="print-area"')));
  assert.match(source, /last-child \{ page-break-after: auto; \}/);
});

test('malzeme etiketi iki boyutta da kaydedilen onay durumunu gösterir', () => {
  const filename = path.resolve(__dirname, '../src/app/(dashboard)/kalite-kontrol/gkk-takip/page.tsx');
  const ast = ts.createSourceFile(filename, fs.readFileSync(filename, 'utf8'), ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
  const declaration = ast.statements.flatMap(statement => ts.isVariableStatement(statement) ? [...statement.declarationList.declarations] : []).find(node => node.name.getText(ast) === 'LabelToPrint');
  assert.ok(declaration?.initializer);
  const code = ts.transpileModule(`return ${declaration.initializer.getText(ast)};`, { fileName: 'label.tsx', compilerOptions: { jsx: ts.JsxEmit.React, target: ts.ScriptTarget.ES2022 } }).outputText;
  const Label = Function('React', 'format', 'GkkLabelStatus', code)(React, require('date-fns').format, helper.exports.GkkLabelStatus);
  for (const [width, height] of [[70, 100], [100, 70]]) {
    for (const status of ['Onaylandı', 'Şartlı Kabul', 'Reddedildi', undefined]) {
      const html = renderToStaticMarkup(React.createElement(Label, {
        item: { product: 'Ürün', shipmentDate: '2026-11-03', acceptanceDate: '2026-11-04', rawMaterialLot: '12345', status },
        width, height, labelIndex: 1, totalLabels: 2, showDescription: false, descriptionOverride: '',
      }));
      assert.ok(html.includes('ONAY DURUMU:</strong>'));
      assert.ok(html.includes(`>${status || '—'}</span>`));
      const icons = { Onaylandı: /lucide-circle-check/, Reddedildi: /lucide-circle-x/, 'Şartlı Kabul': /lucide-triangle-alert/ };
      if (status) assert.match(html, icons[status]);
      else assert.doesNotMatch(html, /<svg/);
      assert.ok(html.includes('12345-01/02'));
      assert.ok(html.includes(`width:${width}mm;height:${height}mm`));
    }
  }
});
