const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const ts = require('typescript');
const React = require('react');
const { renderToStaticMarkup } = require('react-dom/server');

const source = fs.readFileSync(path.join(__dirname, '../src/app/(dashboard)/shipments/page.tsx'), 'utf8');
const ast = ts.createSourceFile('page.tsx', source, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
let implementation;
function visit(node) {
  if (ts.isVariableDeclaration(node) && node.name.getText(ast) === 'printPalletCards') implementation = node.initializer.getText(ast);
  ts.forEachChild(node, visit);
}
visit(ast);

test('toplu yazdırma tek pencerede her karta kendi QR kodunu ve ayrı sayfa başlangıcını verir', async () => {
  const opened = [];
  const qrUrls = [];
  let html = '';
  const deps = {
    React, renderToStaticMarkup, selected: { id: 'plan-a', workOrderNumber: '001' }, workOrders: [], getShipmentMarking: () => '',
    window: { location: { origin: 'https://example.test' }, open: (...args) => {
      opened.push(args);
      return { document: { body: {}, open() {}, write(value) { html = value; }, close() {} }, close() {} };
    } },
    document: { querySelectorAll: () => [] },
    QRCode: { toDataURL: async url => { qrUrls.push(url); return 'data:image/png;base64,dGVzdA=='; } },
    PalletIntroductionCard: ({ pallet }) => React.createElement('div', null, pallet.code),
    toast: () => assert.fail('Beklenmeyen yazdırma hatası'),
  };
  const compiled = ts.transpileModule('return ' + implementation, { compilerOptions: { jsx: ts.JsxEmit.React, target: ts.ScriptTarget.ES2022 } }).outputText;
  const print = new Function(...Object.keys(deps), compiled)(...Object.values(deps));
  await print([], true);
  assert.equal(opened.length, 0);
  await print([{ id: 'a', code: 'Örnek A', qrToken: 'a-token' }, { id: 'b', code: 'Örnek B', qrToken: 'b-token' }], true);
  assert.equal(opened.length, 1);
  assert.deepEqual(qrUrls.map(url => new URL(url).pathname), ['/shipments/pallet/plan-a/a', '/shipments/pallet/plan-a/b']);
  assert.equal((html.match(/class="pallet-card-page"/g) || []).length, 2);
  assert.match(html, /Örnek A.*Örnek B/);
  assert.match(html, /break-before:page/);
  assert.match(html, /Tümünü Yazdır/);
  assert.match(source, /disabled=\{!pallets.length\} onSelect=\{onPrintAllCards\}/);
});
