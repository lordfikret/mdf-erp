const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const vm = require('node:vm');
const ts = require('typescript');
const React = require('react');
const { renderToStaticMarkup } = require('react-dom/server');

const source = fs.readFileSync(path.join(__dirname, '../src/app/(dashboard)/shipments/page.tsx'), 'utf8');
const qrSource = fs.readFileSync(path.join(__dirname, '../src/app/(dashboard)/shipments/pallet/[shipmentId]/[palletId]/page.tsx'), 'utf8');
const dialogSource = fs.readFileSync(path.join(__dirname, '../src/components/shipment-planning/pallet-card-print-dialog.tsx'), 'utf8');
const cardSource = fs.readFileSync(path.join(__dirname, '../src/components/shipment-planning/pallet-introduction-card.tsx'), 'utf8');
const scriptSource = fs.readFileSync(path.join(__dirname, '../src/lib/pallet-card-print.ts'), 'utf8');
const scriptExports = {};
new Function('exports', ts.transpileModule(scriptSource, { compilerOptions: { module: ts.ModuleKind.CommonJS } }).outputText)(scriptExports);
const { palletCardLotFitCss, palletCardLotFitScript, palletCardInPagePrintCss } = scriptExports;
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
    React, renderToStaticMarkup, palletCardLotFitCss, palletCardLotFitScript, selected: { id: 'plan-a', workOrderNumber: '001' }, workOrders: [], getShipmentMarking: () => '',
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
  assert.match(html, /beforeprint', \(\) => fitPalletCardLots\(\)/);
  assert.match(html, /max-width:100%;min-width:0/);
  assert.match(cardSource, /data-pallet-card-lots[\s\S]*?>Şahit Numune<\/div>/);
  assert.match(source, /disabled=\{!pallets.length\} onSelect=\{onPrintAllCards\}/);
});

test('mobil sevkiyat ve QR sayfası aynı sekmede hazır kartı kullanıcı dokunuşuyla yazdırır', () => {
  assert.match(source, /matchMedia\('\(pointer: coarse\), \(max-width: 767px\)'\)[\s\S]*?setPalletPrintTarget/);
  assert.match(qrSource, /if \(!isTokenValid\)[\s\S]*?<PalletCardPrintDialog[\s\S]*?>Palet Tanıtım Kartı/);
  assert.match(dialogSource, /await loadPrintImage\(dataUrl\)[\s\S]*?setPrepared/);
  assert.match(dialogSource, /const print = \(\) => \{[\s\S]*?fitPalletCardLots\(root\);\s*window.print\(\);/);
  assert.match(dialogSource, /<Button disabled=\{!ready\} onClick=\{print\}/);
  assert.doesNotMatch(dialogSource, /window\.open|window\.onload|window\.onafterprint/);
  assert.match(palletCardInPagePrintCss, /body\.pallet-card-printing>\*:not\(\.pallet-card-print-root\)\{display:none!important/);
  assert.match(palletCardInPagePrintCss, /@page\{size:A4 portrait;margin:10mm\}/);
});

test('yalnızca taşan lot tablosu küçülür, kartın diğer alanları değişmez', () => {
  const pages = [210, 1250].map(height => {
    const lots = { style: { setProperty(key, value) { this[key] = value; } } };
    return { lots, height, style: {}, querySelector: selector => selector === '[data-pallet-card-lots]' ? lots : null,
      getBoundingClientRect() { return { height: 400 + this.height * Number(lots.style['--pallet-lot-scale'] || 1) }; } };
  });
  let fit;
  vm.runInNewContext(palletCardLotFitScript, {
    window: { addEventListener: (type, callback) => { if (type === 'beforeprint') fit = callback; } },
    document: { querySelectorAll: () => pages },
  });
  fit();
  assert.equal(pages[0].lots.style['--pallet-lot-scale'], '1');
  assert.ok(Number(pages[1].lots.style['--pallet-lot-scale']) < 1);
  assert.ok(pages[1].getBoundingClientRect().height <= 276 * 96 / 25.4);
  assert.deepEqual(pages[1].style, {});
  pages[1].height = 200;
  fit();
  assert.equal(pages[1].lots.style['--pallet-lot-scale'], '1');
  assert.equal(pages[1].lots.style.width, undefined);
  assert.equal(pages[1].lots.style.zoom, undefined);
});
