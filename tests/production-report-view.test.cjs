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
const { productionPercent, productionScopeEntries, productionActiveMachines, productionMachineSummary, productionDepartmentSummary } = helper.exports;

test("girişler tarih ve oranlarda sayısal sıralanır, kaynak değiştirilmez ve eksikler sonda kalır", () => {
  const rows = [
    { id: "a", _timestamp: 100, _errorRate: 10, Üretim: 100, Makine: "Makine 10" },
    { id: "b", _timestamp: 200, _errorRate: 2, Üretim: 20, Makine: "Makine 2" },
    { id: "c", _timestamp: 200, _errorRate: null, Üretim: "—", Makine: "Makine 3" },
  ];
  const sort = (column, direction) => helper.exports.sortProductionEntryRows(rows, column, direction).map(row => row.id);
  assert.deepEqual(sort("Tarih / Saat", "desc"), ["b", "c", "a"]);
  assert.deepEqual(sort("Hata %", "asc"), ["b", "a", "c"]);
  assert.deepEqual(sort("Hata %", "desc"), ["a", "b", "c"]);
  assert.deepEqual(sort("Üretim", "asc"), ["b", "a", "c"]);
  assert.deepEqual(sort("Makine", "asc"), ["b", "c", "a"]);
  assert.deepEqual(rows.map(row => row.id), ["a", "b", "c"]);
});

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

test("makineler ayrı toplanır, bölüm oranı toplam hurda üzerinden hesaplanır", () => {
  const machines = [{ name: "Pres 1", department: "Pres" }, { name: "Pres 2", department: "Pres" }, { name: "Optik 1", department: "Optik" }];
  const rows = [{ "Pres 1__Uretim": 100, "Pres 1__Hurda": 10, "Pres 1__OK": 90, "Pres 2__Uretim": 900, "Pres 2__OK": 900, "Optik 1__Uretim": 800, "Optik 1__OK": 800 }];
  const summary = productionMachineSummary(machines, rows);
  assert.deepEqual(summary.map(machine => machine.production), [100, 900, 800]);
  const departments = productionDepartmentSummary(summary);
  assert.equal(departments.find(group => group.name === "Pres").production, 1000);
  assert.equal(departments.find(group => group.name === "Pres").errorRate, 1);
  assert.equal(departments.find(group => group.name === "Optik").production, 800);
});

test("tek görünüm ve makine özeti vardır, birleşik işlem kartları kaldırılmıştır", () => {
  const source = fs.readFileSync(path.resolve(__dirname, "../src/app/(dashboard)/uretim-adetleri/page.tsx"), "utf8");
  assert.doesNotMatch(source, /Rahat görünüm|Sık görünüm|setCompact|Üretim İşlem Toplamı/);
  assert.match(source, /productionMachineSummary\(reportMachines, displayData\)/);
  assert.match(source, /group.name\} Toplamı/);
  assert.match(source, /aria-sort=/);
  assert.match(source, /\[&_th\]:text-center/);
});

test("rapor iş emrinde tarih sınırı kullanmaz ve ortak liste yerine sorgu sonucunu saklar", () => {
  const source = fs.readFileSync(path.resolve(__dirname, "../src/app/(dashboard)/uretim-adetleri/page.tsx"), "utf8");
  assert.match(source, /date: selectedWorkOrder === "all" \? dateRange : undefined/);
  assert.match(source, /setReportEntries\(entries\)/);
  assert.match(source, /selectedDepartment: "all"/);
  assert.doesNotMatch(source, /toFixed\(1\)/);
  assert.match(source, /data=\{rawRows\}/);
  assert.doesNotMatch(source, /resultView|setResultView|Tarih ve Vardiya/);
  assert.doesNotMatch(source, /closeColumnConfig|uretimAdetleriRaporuConfig|Sütunları Düzenle|Sütunları Seç/);
  assert.match(source, /productionScopeEntries\(reportEntries, selectedDepartment\)/);
});

test("sütunlar seçili bölümün bütün makinelerinden üretilir, eski kişisel seçim gerekmez", () => {
  const all = [{ name: "Kovan Pres 1", department: "Pres" }, { name: "Dolum 1", department: "Dolum" }];
  const columns = helper.exports.productionReportColumns(all.filter(machine => machine.department === "Dolum"));
  assert.deepEqual(columns.map(column => column.id), ["tarih", "vardiya", "Dolum 1__Uretim", "Dolum 1__OK", "Dolum 1__Hurda", "Dolum 1__HataOrani"]);
  assert.equal(helper.exports.productionReportColumns(all).length, 10);
  assert.equal(helper.exports.productionReportColumns([]).length, 2);
});
