const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const Module = require("node:module");
const test = require("node:test");
const ts = require("typescript");
const filename = path.resolve(__dirname, "../src/lib/gkk-report-logo.ts");
const helper = new Module(filename, module);
helper._compile(ts.transpileModule(fs.readFileSync(filename, "utf8"), {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 },
}).outputText, filename);
const { GKK_REPORT_LOGO, prepareGkkReportLogo } = helper.exports;

test("GKK PDF logosu yerel PNG verisiyle gömülür ve çizimden önce decode edilir", async () => {
  const originalFetch = global.fetch;
  const png = fs.readFileSync(path.resolve(__dirname, "../public/MEDEF_LOGO.png"));
  let decoded = false;
  const logo = { src: "", naturalWidth: 842, naturalHeight: 297, async decode() { decoded = true; } };
  global.fetch = async (url, options) => {
    assert.equal(url, GKK_REPORT_LOGO);
    assert.equal(options.cache, "force-cache");
    return { ok: true, arrayBuffer: async () => png.buffer.slice(png.byteOffset, png.byteOffset + png.byteLength) };
  };
  try {
    await prepareGkkReportLogo({ querySelector: () => logo });
    assert.equal(decoded, true);
    assert.deepEqual(Buffer.from(logo.src.split(",")[1], "base64"), png);
  } finally { global.fetch = originalFetch; }
});

test("eksik veya hatalı logo sessizce boş PDF oluşturmaz", async () => {
  const originalFetch = global.fetch;
  try {
    await assert.rejects(prepareGkkReportLogo({ querySelector: () => null }), /bulunamadı/);
    global.fetch = async () => ({ ok: false });
    await assert.rejects(prepareGkkReportLogo({ querySelector: () => ({}) }), /yüklenemedi/);
    global.fetch = async () => ({ ok: true, arrayBuffer: async () => new TextEncoder().encode("<!DOCTYPE html>").buffer });
    await assert.rejects(prepareGkkReportLogo({ querySelector: () => ({}) }), /PNG değil/);
  } finally { global.fetch = originalFetch; }
});

test("logo boyutu sabittir ve ekran görüntüsü alınmadan hazırlanır", () => {
  const source = fs.readFileSync(path.resolve(__dirname, "../src/app/(dashboard)/kalite-kontrol/gkk-takip/gkk-report-form-dialog.tsx"), "utf8");
  assert.ok(source.indexOf("await prepareGkkReportLogo(reportElement)") < source.indexOf("await html2canvas(reportElement"));
  assert.match(source, /data-gkk-report-logo src=\{GKK_REPORT_LOGO\}/);
  assert.match(source, /width=\{96\} height=\{35\} loading="eager"/);
});
