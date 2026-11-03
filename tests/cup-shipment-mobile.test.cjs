const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const postcss = require('postcss');
const { spawnSync } = require('node:child_process');
const folder = path.resolve(__dirname, '../src/app/(dashboard)/cup-ors-sevkiyat');
const css = fs.readFileSync(path.join(folder, 'mobile.module.css'), 'utf8');
const source = fs.readFileSync(path.join(folder, 'page.tsx'), 'utf8');

test('Cup Örs yeni stilleri sadece telefon ekranında uygulanır, masaüstü ve çıktı kapsam dışıdır', () => {
  const root = postcss.parse(css);
  const nodes = root.nodes.filter(node => node.type !== 'comment');
  assert.equal(nodes.length, 1);
  assert.equal(nodes[0].type, 'atrule');
  assert.equal(nodes[0].name, 'media');
  assert.equal(nodes[0].params, 'screen and (max-width: 639px)');
  root.walkRules(rule => assert.equal(rule.parent, nodes[0]));
  assert.match(css, /\.records button\s*\{[^}]*width: 44px; height: 44px/);
  assert.match(css, /\.dialog\s*\{[^}]*max-height: 90dvh; overflow-y: auto/);
});

test('mobil kayıtlar aynı sayfalanmış tabloda kalır ve tüm hücreler etiketlidir', () => {
  const start = source.indexOf('<Table className={mobile.records}>');
  assert.ok(start > 0);
  const table = source.slice(start, source.indexOf('</Table>', start));
  assert.match(table, /paginatedShipments\.map/);
  const cells = [...table.matchAll(/<TableCell(?:\s[^>]*)?>/g)];
  assert.equal(cells.length, 11);
  assert.ok(cells.every(cell => /data-label="[^"]+"/.test(cell[0])));
  assert.match(table, /handleOpenReviewDialog\(shipment, 'Onaylandı'\)/);
  assert.match(table, /handleDeleteClick\(shipment.id\)/);
  assert.match(table, /handleOpenQrPrint\(shipment\)/);
  assert.match(table, /data-expanded=\{expandedMobileCards.has\(shipment.id\)\}/);
  assert.match(table, /aria-expanded=\{expandedMobileCards.has\(shipment.id\)\}/);
  assert.match(css, /tr:not\(\[data-expanded='true'\]\) td:nth-child\(n\+5\):not\(:last-child\) \{ display: none; \}/);
});

test('Chrome yerleşim kontrolü: 320–639px kartlar taşmaz, 640px ve üstü tablo kalır', { skip: !fs.existsSync('/Applications/Google Chrome.app/Contents/MacOS/Google Chrome') }, () => {
  const fixture = `<style>*{box-sizing:border-box}body{margin:0;padding:12px;font:14px sans-serif;--border:210 20% 85%;--muted-foreground:210 10% 40%}.page{display:flex;flex-direction:column}.heading,.filters{display:flex;justify-content:space-between}.counters{display:grid}.history{padding:16px}table{width:100%}td{padding:16px}.filters input{max-width:320px}.filters button{width:220px}.records td:last-child{text-align:right}.dialog{position:fixed;left:50%;top:50%;transform:translate(-50%,-50%);width:512px}button{white-space:nowrap}${css}</style><main class="page"><header class="heading"><div><h1>Cup-Örs Sevkiyat</h1></div><div><button>QR Tara</button><button>Ürün Etiket Oluştur</button></div></header><section class="history"><div class="historyHeading"><div>Sevkiyat Geçmişi</div><div class="filters"><input placeholder="Lot, Ürün, Operatör"><button>KK Şartlı Kabul</button><button>Tüm Durumlar</button><button>Tüm Ürünler</button><button id="date">01 Kasım 2026 - 03 Kasım 2026</button><button>Yazdır</button><button>Excel'e Aktar</button></div></div><div style="width:100%;overflow:auto"><table class="records"><thead><tr><th>Ürün</th></tr></thead><tbody><tr>${['Ürün / Lot','Şerit / Kalınlık','Miktar','Durum','Notlar','Operatör / Kayıt Tarihi','Kalite Kontrol','KK Şartlı Kabul','Kapsül Fabrikası','KF Şartlı Kabul','İşlemler'].map(label => `<td data-label="${label}"><div>${label === 'Notlar' ? 'UzunNot'.repeat(20) : 'Cup 9mm / 1X150705'}<button>⋯</button></div></td>`).join('')}</tr></tbody></table></div></section></main><div class="dialog"><textarea></textarea></div>`;
  const html = `<html><body>${[320,390,639,640,1280].map(width => `<iframe data-width="${width}" style="width:${width}px;height:900px;border:0" srcdoc="${fixture.replaceAll('&','&amp;').replaceAll('"','&quot;')}"></iframe>`).join('')}<script>setTimeout(()=>{const rows=[...document.querySelectorAll('iframe')].map(f=>{const d=f.contentDocument,w=f.contentWindow;return {width:w.innerWidth,overflow:d.documentElement.scrollWidth>w.innerWidth,display:w.getComputedStyle(d.querySelector('tbody tr')).display,table:w.getComputedStyle(d.querySelector('table')).display}});document.body.innerHTML='<pre>'+JSON.stringify(rows)+'</pre>'},1000)</script></body></html>`;
  const result = spawnSync('/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', ['--headless', '--disable-gpu', '--no-first-run', '--no-default-browser-check', '--dump-dom', '--virtual-time-budget=2000', 'data:text/html;charset=utf-8,' + encodeURIComponent(html)], { encoding: 'utf8', timeout: 20000, maxBuffer: 2e6 });
  assert.equal(result.status, 0);
  const match = result.stdout.match(/<pre>([\s\S]*?)<\/pre>/);
  assert.ok(match, 'Chrome yerleşim sonuçları alınamadı');
  const results = JSON.parse(match[1]);
  assert.equal(results.length, 5);
  for (const row of results) {
    if (row.width < 640) { assert.equal(row.overflow, false, `Taşma: ${row.width}px`); assert.equal(row.display, 'grid'); }
    else { assert.equal(row.display, 'table-row'); assert.equal(row.table, 'table'); }
  }
});
