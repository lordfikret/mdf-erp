const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const Module = require("node:module");
const test = require("node:test");
const ts = require("typescript");
const filename = path.resolve(__dirname, "../src/lib/production-report-view.ts");
const helper = new Module(filename, module);
helper._compile(ts.transpileModule(fs.readFileSync(filename, "utf8"), {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 },
}).outputText, filename);
const { productionPercent, productionScopeEntries, productionActiveMachines } = helper.exports;

test("yüzdeler sıfır dahil iki ondalık basamakla gösterilir", () => {
  assert.equal(productionPercent(0), "0,00%");
  assert.equal(productionPercent(1.234), "1,23%");
  assert.equal(productionPercent(100), "100,00%");
});

test("bölüm geçişi sorgu sonucunu değiştirmeden yerel filtre uygular", () => {
  const entries = [{ id: "a", department: "Pres" }, { id: "b", department: "Optik" }];
  assert.deepEqual(productionScopeEntries(entries, "Pres").map(entry => entry.id), ["a"]);
  assert.deepEqual(productionScopeEntries(entries, "Optik").map(entry => entry.id), ["b"]);
  assert.equal(productionScopeEntries(entries, "all"), entries);
  assert.equal(entries.length, 2);
});

test("boş makine gizleme üretim sıfırken yalnız hurda bulunan makineyi korur", () => {
  const machines = [{ name: "Pres" }, { name: "Optik" }, { name: "Boş" }];
  const rows = [{ Pres__Uretim: 500, Optik__Hurda: 2 }];
  assert.deepEqual(productionActiveMachines(machines, rows).map(machine => machine.name), ["Pres", "Optik"]);
});

test("rapor iş emrinde tarih sınırı kullanmaz ve ortak liste yerine sorgu sonucunu saklar", () => {
  const source = fs.readFileSync(path.resolve(__dirname, "../src/app/(dashboard)/uretim-adetleri/page.tsx"), "utf8");
  assert.match(source, /date: selectedWorkOrder === "all" \? dateRange : undefined/);
  assert.match(source, /setReportEntries\(entries\)/);
  assert.match(source, /selectedDepartment: "all"/);
  assert.doesNotMatch(source, /toFixed\(1\)/);
  assert.match(source, /resultView === "entries" \? rawRows : displayData/);
  assert.match(source, /onClick=\{closeColumnConfig\}/);
});
