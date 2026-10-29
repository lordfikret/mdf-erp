const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const Module = require('node:module');
const ts = require('typescript');
const React = require('react');
const { renderToStaticMarkup } = require('react-dom/server');
const test = require('node:test');
const file = path.resolve(__dirname, '../src/components/quarantine-inventory-report.tsx');
const compiled = new Module(file, module);
compiled.paths = module.paths;
compiled._compile(ts.transpileModule(fs.readFileSync(file, 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.React, target: ts.ScriptTarget.ES2022 } }).outputText, file);
const { QuarantineInventoryReport, QUARANTINE_INVENTORY_CSS, fitQuarantineInventory } = compiled.exports;
const item = { id: '1', status: 'active', entryDate: '2026-10-28T22:30:00Z', quarantineCode: 'QA-1', workOrderNumber: '260150', caliber: '9mm', productType: 'Fişek', marking: 'MEDEF', grain: '124', approxQuantity: 12000, weightKg: 45.5, reason: 'Kovan yüzeyinde çizik' };
const render = items => renderToStaticMarkup(React.createElement(QuarantineInventoryReport, { items, generatedAt: '2026-10-29T08:00:00Z' }));

test('yalnız aktif ürünler sıralanır, kalan miktarlar ve KKTC tarihi gösterilir', () => {
  const html = render([item, { ...item, id: '2', quarantineCode: 'RELEASED', status: 'released', approxQuantity: 1000 }, { ...item, id: '3', quarantineCode: 'DELETED', deletedAt: 'now' }]);
  assert.match(html, /29\.10\.2026/);
  assert.match(html, /12\.000/);
  assert.match(html, /45,5 kg/);
  assert.match(html, /MEDEF \/ 124/);
  assert.doesNotMatch(html, /RELEASED|DELETED/);
  assert.equal((html.match(/scope="col"/g) || []).length, 10);
  const headings = ['S.N.', 'TARİH', 'KARANTİNA\nKODU', 'İŞ EMRİ NO', 'KALİBRE', 'ÜRÜN TÜRÜ', 'MARKALAMA /\nGRAİN', 'YAKLAŞIK ADET', 'AĞIRLIK', 'KARANTİNAYA ALINMA SEBEBİ'];
  let previous = -1;
  for (const heading of headings) { const index = html.indexOf('>' + heading + '</th>'); assert.ok(index > previous, heading); previous = index; }
});

test('uzun sebepler kesilmez, kullanıcı metni HTML olarak çalışmaz ve boş liste desteklenir', () => {
  const reason = 'Uzun açıklama '.repeat(100) + '<script>alert(1)</script>';
  const html = render([{ ...item, reason }]);
  assert.ok(html.includes('Uzun açıklama '.repeat(100)));
  assert.match(html, /&lt;script&gt;alert\(1\)&lt;\/script&gt;/);
  assert.doesNotMatch(html, /<script>/);
  assert.match(render([]), /Aktif karantina kaydı bulunmuyor/);
});

test('A4 yatay, tekrarlayan başlıklar ve bölünmeyen satırlar kullanılır', () => {
  assert.match(QUARANTINE_INVENTORY_CSS, /size: A4 landscape/);
  assert.match(QUARANTINE_INVENTORY_CSS, /table-header-group/);
  assert.match(QUARANTINE_INVENTORY_CSS, /page-break-inside:avoid/);
  assert.match(QUARANTINE_INVENTORY_CSS, /overflow-wrap:anywhere/);
  const page = fs.readFileSync(path.resolve(__dirname, '../src/app/(dashboard)/karantina/page.tsx'), 'utf8');
  assert.match(page, /Karantina Listesi Yazdır/);
  assert.match(page, /QuarantineInventoryReport items=\{activeItems\}/);
});

test('giriş sayfasındaki logo ve kalın ortalanmış başlık raporda yer alır', () => {
  assert.match(render([item]), /src="\/MEDEF_LOGO.png"/);
  assert.match(QUARANTINE_INVENTORY_CSS, /font-weight:800/);
  assert.match(QUARANTINE_INVENTORY_CSS, /grid-template-columns:35mm 1fr 35mm/);
});

test('tek sayfa modu tüm içeriği orantılı küçültür, küçük raporu büyütmez', () => {
  const content = { scrollWidth: 1000, scrollHeight: 2000, style: { transform: 'old' } };
  const frame = { clientWidth: 1000, clientHeight: 700, querySelector: () => content };
  fitQuarantineInventory(frame);
  assert.equal(content.style.transform, 'scale(0.35)');
  content.scrollHeight = 500;
  fitQuarantineInventory(frame);
  assert.equal(content.style.transform, 'scale(1)');
  fitQuarantineInventory(null);
  const html = renderToStaticMarkup(React.createElement(QuarantineInventoryReport, { items: [item], generatedAt: item.entryDate, singlePage: true }));
  assert.match(html, /class="q-inventory-single-page"/);
  assert.match(QUARANTINE_INVENTORY_CSS, /height:189mm/);
});
