const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const postcss = require('postcss');
const folder = path.resolve(__dirname, '../src/app/(dashboard)/tasks');
const css = fs.readFileSync(path.join(folder, 'tasks-mobile.css'), 'utf8');
test('görev yoğunluğu yalnız telefon ekranında değişir; masaüstü ve çıktı etkilenmez', () => {
  const tree = postcss.parse(css), nodes = tree.nodes.filter(node => node.type !== 'comment');
  assert.equal(nodes.length, 1);
  assert.equal(nodes[0].name, 'media');
  assert.equal(nodes[0].params, 'screen and (max-width: 639px)');
  tree.walkRules(rule => { assert.equal(rule.parent, nodes[0]); assert.ok(rule.selector.split(',').every(selector => selector.trim().startsWith('.tasks-page'))); });
});
test('mobil özetler tek satır dört sütun, dokunma alanları ve yazılar okunabilir kalır', () => {
  assert.match(css, /grid-template-columns: repeat\(4, minmax\(0, 1fr\)\)/);
  assert.match(css, /font-size: 20px; line-height: 24px/);
  assert.match(css, /min-height: 36px/);
  assert.doesNotMatch(css, /display:\s*none|transform:\s*scale|zoom:/);
  const page = fs.readFileSync(path.join(folder, 'page.tsx'), 'utf8');
  assert.match(page, /import '\.\/tasks-mobile.css'/);
  assert.match(page, /tasks-summary grid grid-cols-2 gap-3 lg:grid-cols-4/);
});
test('mobil pano bölümleri ayrı renk/çerçeve ve başlık şeridiyle ayrılır; sürükleme vurgusu korunur', () => {
  for (const title of ['Yapılacak', 'Devam Ediyor', 'İncelemede', 'Tamamlandı']) assert.ok(css.includes(`[data-task-column="${title}"] { --task-column-color:`));
  assert.match(css, /border: 2px solid rgb\(var\(--task-column-color\)/);
  assert.match(css, /border-left: 4px solid/);
  assert.match(css, /row-gap: 20px/);
  assert.match(css, /data-drag-over="true"/);
  assert.doesNotMatch(css, /article[^}]*background:\s*(rgb|#)/);
});
test('takvimde tarih alanı ve dönem geçişi mobilde de aynı satırdadır', () => {
  const calendar = fs.readFileSync(path.join(folder, 'calendar/page.tsx'), 'utf8');
  const controls = calendar.slice(calendar.indexOf('aria-label="Takvim tarih ve dönem seçimi"'), calendar.indexOf('onClick={goToday}'));
  assert.match(calendar, /grid-cols-\[8rem_minmax\(0,1fr\)\][^"]*" aria-label="Takvim tarih ve dönem seçimi"/);
  assert.match(controls, /id="task-calendar-date" type="date"/);
  assert.match(controls, /aria-label="Önceki dönem"/);
  assert.match(controls, /aria-label="Sonraki dönem"/);
});
