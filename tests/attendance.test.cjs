const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path'), Module = require('node:module'), ts = require('typescript');
function load(file, mocks = {}) {
  const full = path.resolve(__dirname, '../src/lib', file + '.ts'), m = new Module(full, module);
  m.paths = module.paths;
  m.require = id => Object.hasOwn(mocks, id) ? mocks[id] : require(id);
  m._compile(ts.transpileModule(fs.readFileSync(full, 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText, full);
  return m.exports;
}
const overtime = load('overtime'), core = load('attendance', { './overtime': overtime });
const input = { date: '2026-11-17', personId: 'person-1', status: 'present', note: ' Test ', revision: 0 };
test('yoklama kimliği kişi ve güne bağlı; tüm durumlar ve açıklama doğrulanır', () => {
  assert.equal(core.attendanceKey(input.date, input.personId), '2026-11-17--person-1');
  for (const status of ['', 'present', 'leave', 'sick', 'late']) assert.equal(core.validateAttendance({ ...input, status }).status, status);
  assert.equal(core.validateAttendance(input).note, 'Test');
  for (const invalid of [{ date: '2026-02-30' }, { personId: '../users/a' }, { status: 'toString' }, { status: 'absent' }, { note: 'x'.repeat(1001) }, { revision: -1 }, { revision: 1.5 }]) assert.throws(() => core.validateAttendance({ ...input, ...invalid }));
});
test('vardiya kutuları bağımsız ve boolean; eski kayıtta varsayılan boş', () => {
  const shifts = { morning: true, evening: false };
  assert.deepEqual(core.readAttendanceShifts(), { morning: false, evening: false });
  assert.deepEqual(core.validateAttendance({ ...input, shifts }).shifts, shifts);
  for (const bad of [null, {}, { morning: true }, { morning: 'true', evening: false }, { ...shifts, extra: false }]) {
    assert.throws(() => core.validateAttendance({ ...input, shifts: bad }), /Vardiya/);
  }
});
test('A-Z sırası birimden bağımsız, iki vardiya tek geldi sayılır ve geç işareti geldi sayısını değiştirmez', () => {
  const names = [{ id: 'a', name: 'Zeliha', department: 'A' }, { id: 'ç', name: 'Çağla', department: 'B' }, { id: 'a2', name: 'Ali', department: 'Z' }];
  assert.deepEqual([...names].sort(core.compareAttendanceNames).map(item => item.name), ['Ali', 'Çağla', 'Zeliha']);
  const both = { status: '', shifts: { morning: true, evening: true }, late: true };
  const lateOnly = { status: '', late: true };
  assert.deepEqual(core.summarizeAttendance([both, lateOnly, { status: 'present' }, { status: 'late' }, { status: 'leave' }, undefined]),
    { present: 3, leave: 1, sick: 0, late: 3, unmarked: 1, morning: 1, evening: 1 });
  assert.equal(core.attendanceWasPresent(lateOnly), false);
  assert.equal(core.attendanceWasLate({ status: 'late', late: false }), false);
  assert.throws(() => core.validateAttendance({ ...input, late: 'true' }), /Geç geldi/);
});
test('PDF durumunda yalnız geç işareti olan kayıt işaretlenmiş görünür', () => {
  assert.equal(core.attendanceDisplayStatus({ status: '', late: true }), 'Geç Geldi');
  assert.equal(core.attendanceDisplayStatus({ status: 'leave', late: true }), 'İzinli');
  assert.equal(core.attendanceDisplayStatus({ status: '', late: false }), 'İşaretlenmedi');
});
function fixture({ role = 'Admin', customPermissions, previous, active = true, deleted = false, personId = 'person-1', rolePermissions = {}, size = 0 } = {}) {
  const data = new Map([
    ['users/actor', { name: 'Yetkili', role, customPermissions }],
    ['roles/Engineer', { permissions: rolePermissions }],
    ['settings/attendance-roster', { people: [{ id: 'person-1', name: 'Personel', department: '9mm', active: active && !deleted }, { id: 'user-account', name: 'ERP Personeli', department: '', active: true }], revision: 1 }],
    ['overtimePersonnel/person-1', { name: 'Personel', department: '9mm', active, deleted }],
    ['users/account', { name: 'ERP Personeli' }],
  ]);
  if (previous) data.set(`attendanceRecords/2026-11-17--${personId}`, previous);
  const writes = [], reads = [], queries = [];
  const ref = (...args) => args.map(value => typeof value === 'string' ? value : value.path).filter(Boolean).join('/');
  const sdk = {
    collection: (...args) => ({ path: ref(...args) }), doc: (...args) => ({ path: ref(...args) || 'event' }),
    serverTimestamp: () => 'SERVER_TIME',
    where: (...args) => ({ where: args }), limit: n => ({ limit: n }), query: (...args) => args,
    getDocs: async q => { queries.push(q); return { size, docs: [] }; },
    runTransaction: async (_db, callback) => callback({
      get: async r => { assert.equal(writes.length, 0, 'tüm okumalar yazmalardan önce'); reads.push(r.path); return { exists: () => data.has(r.path), data: () => data.get(r.path) }; },
      set: (r, value) => writes.push([r.path, value]),
    }),
  };
  const api = load('attendance-repository', { 'firebase/firestore': sdk, '@/lib/firebase/config': { db: { path: '' } }, './attendance': core, './overtime': overtime });
  return { api, writes, reads, queries };
}
test('hesapsız personelin yoklaması ve işlem geçmişi atomik kaydedilir; personel/mesai hesabına yazılmaz', async () => {
  const f = fixture(); const row = await f.api.saveAttendance('actor', input);
  assert.equal(row.revision, 1); assert.equal(row.name, 'Personel'); assert.equal(row.department, '9mm'); assert.equal(row.note, 'Test');
  assert.equal(f.writes.length, 2);
  assert(f.writes.every(([key]) => key.startsWith('attendanceRecords/')));
  assert.equal(f.writes[1][1].actorId, 'actor'); assert.equal(f.writes[1][1].before, null);
});
test('farklı sürümün üzerine yazılmaz ve onaylanmamış yetkiyle kayıt girilmez', async () => {
  const f = fixture({ previous: { revision: 2 } });
  await assert.rejects(f.api.saveAttendance('actor', input), /başka bir kullanıcı/); assert.equal(f.writes.length, 0);
  for (const customPermissions of [{ view_attendance: true }, { manage_attendance: true }, { view_attendance: true, manage_attendance: false }, { view_attendance: false, manage_attendance: true }]) {
    const x = fixture({ role: 'Engineer', customPermissions, rolePermissions: { view_attendance: true, manage_attendance: true } });
    // Missing custom permissions inherit role; explicit false overrides it.
    if (customPermissions.manage_attendance === false || customPermissions.view_attendance === false) { await assert.rejects(x.api.saveAttendance('actor', input), /yetkiniz yok/); assert.equal(x.writes.length, 0); }
    else { const saved = await x.api.saveAttendance('actor', input); assert.equal(saved.revision, 1); assert.equal(x.writes.length, 2); }
  }
  const denied = fixture({ role: 'Engineer' }); await assert.rejects(denied.api.saveAttendance('actor', input), /yetkiniz yok/);
  assert.equal(denied.writes.length, 0);
});
test('silinmiş/pasif kişiye yeni kayıt açılmaz; geçmiş kimliği korunur ve aynı değer tekrar yazılmaz', async () => {
  for (const extra of [{ active: false }, { deleted: true }]) { const f = fixture(extra); await assert.rejects(f.api.saveAttendance('actor', input), /listesinden çıkarılmış/); assert.equal(f.writes.length, 0); }
  const previous = { ...input, note: 'Test', name: 'Eski Ad', department: 'Eski Birim', revision: 4 };
  const noChange = fixture({ previous }); await noChange.api.saveAttendance('actor', { ...input, revision: 4 }); assert.equal(noChange.writes.length, 0);
  const f = fixture({ previous }); const row = await f.api.saveAttendance('actor', { ...input, revision: 4, status: 'late' });
  assert.equal(row.name, 'Eski Ad'); assert.equal(row.department, 'Eski Birim'); assert.equal(row.revision, 5);
});
test('vardiya işareti durum ve nottan bağımsız kaydolur; vardiya alanı gönderilmezse önceki işaret korunur', async () => {
  const shifts = { morning: true, evening: true };
  const previous = { ...input, status: '', note: 'Test', name: 'Eski Ad', department: 'Eski Birim', revision: 4 };
  const initial = fixture({ previous });
  const row = await initial.api.saveAttendance('actor', { ...input, status: '', revision: 4, shifts });
  assert.deepEqual(row.shifts, shifts);
  assert.equal(row.status, '');
  assert.equal(row.note, 'Test');
  assert.deepEqual(initial.writes[1][1].before.shifts, { morning: false, evening: false });
  assert.deepEqual(initial.writes[1][1].after.shifts, shifts);
  const legacy = fixture({ previous: row });
  assert.deepEqual((await legacy.api.saveAttendance('actor', { ...input, revision: 5 })).shifts, shifts);
  const unchecked = fixture({ previous: row });
  assert.deepEqual((await unchecked.api.saveAttendance('actor', { ...input, status: '', revision: 5, shifts: { morning: false, evening: true } })).shifts, { morning: false, evening: true });
  const same = fixture({ previous: row });
  await same.api.saveAttendance('actor', { ...input, status: '', revision: 5, shifts });
  assert.equal(same.writes.length, 0);
  const denied = fixture({ previous: row, role: 'Engineer' });
  await assert.rejects(denied.api.saveAttendance('actor', { ...input, status: '', revision: 5, shifts }), /yetkiniz yok/);
  assert.equal(denied.writes.length, 0);
});
test('geç geldi kutusu durum, not ve vardiya değerlerini değiştirmeden kaydolur', async () => {
  const previous = { ...input, status: 'leave', note: 'Test', shifts: { morning: true, evening: false }, revision: 4 };
  const f = fixture({ previous });
  const row = await f.api.saveAttendance('actor', { ...input, status: 'leave', late: true, revision: 4 });
  assert.equal(row.status, 'leave');
  assert.deepEqual(row.shifts, previous.shifts);
  assert.equal(row.note, previous.note);
  assert.equal(row.late, true);
  assert.equal(f.writes[1][1].before.late, false);
  assert.equal(f.writes[1][1].after.late, true);
  const old = fixture({ previous: { ...previous, status: 'late' } });
  const cleared = await old.api.saveAttendance('actor', { ...input, status: 'late', late: false, revision: 4 });
  assert.equal(cleared.status, 'late');
  assert.equal(cleared.late, false);
});
test('yalnız seçilen gün sorgulanır; geçmişin tamamı okunmaz', async () => {
  const f = fixture(); await f.api.listAttendance('2026-11-17');
  assert.deepEqual(f.queries[0].slice(1), [{ where: ['date', '==', '2026-11-17'] }, { limit: 2001 }]);
  await assert.rejects(f.api.listAttendance('2026-02-30'), /Tarihi/);
  const capped = fixture({ size: 2001 }); await assert.rejects(capped.api.listAttendance(input.date), /liste eksik gösterilmedi/);
});
test('mesai listesindeki ERP kaynaklı kişi de mevcut kimliğiyle işlenebilir', async () => {
  const f = fixture(); const saved = await f.api.saveAttendance('actor', { ...input, personId: 'user-account' });
  assert.equal(saved.name, 'ERP Personeli'); assert.equal(saved.personId, 'user-account');
  assert(!f.reads.includes('users/account')); assert(f.reads.includes('settings/attendance-roster')); assert(f.writes.every(([key]) => !key.startsWith('users/')));
});
test('ayrı yetkiler, renkli durumlar ve otomatik kayıt geri bildirimi ekranda bulunur', () => {
  const source = fs.readFileSync(path.resolve(__dirname, '../src/app/(dashboard)/yoklama/page.tsx'), 'utf8');
  for (const value of ['view_attendance', 'manage_attendance', 'Kaydediliyor', 'Kaydedildi', 'İşaretlenmedi', 'beforeunload', 'aria-pressed', 'Yenile', 'Tekrar Dene']) assert(source.includes(value));
  assert(!source.includes('onSnapshot')); assert(source.includes('visible.map(person'));
  assert(!source.includes('visible.slice(')); assert(!source.includes('setPage'));
});
test('personel yönetimi yoklamadan bağımsız yapılır; yalnız yoklama sayfasının kenar boşluğu kaldırılır', () => {
  const read = file => fs.readFileSync(path.resolve(__dirname, '../src', file), 'utf8');
  const page = read('app/(dashboard)/yoklama/page.tsx');
  assert(!page.includes('href="/mesailer?tab=personnel"'));
  assert(page.includes('loadAttendanceRoster()'));
  assert(page.includes('yalnızca yoklama listesinden çıkar')); assert(page.includes('yoklama listesine geri ekle')); assert(page.includes('Çıkarılanları göster'));
  assert(page.includes('event.preventDefault()')); assert(page.includes('space-y-3 p-0'));
  assert(read('app/(dashboard)/layout.tsx').includes("pathname === '/yoklama' ? 'p-0'"));
  assert(read('app/(dashboard)/mesailer/mesailer-workspace.tsx').includes("setTab(personnelShortcut ? 'personnel'"));
});
test('personel çıkarma küçük kırmızı simgedir; kişi adı erişilebilir etikette ve onayda açıktır', () => {
  const page = fs.readFileSync(path.resolve(__dirname, '../src/app/(dashboard)/yoklama/page.tsx'), 'utf8');
  const row = page.slice(page.indexOf('function AttendanceRow('), page.indexOf('export default function AttendancePage'));
  assert(row.includes('Trash2')); assert(row.includes('border-red-300 bg-red-50 text-red-700'));
  assert(row.includes('aria-label={`${person.name}:'));
  assert(row.indexOf('yalnızca yoklama listesinden çıkar') < row.indexOf('yoklama durumu'));
  assert(row.includes('h-7 w-7')); assert(!row.includes("'Personeli çıkar'"));
  assert(row.includes('Yoklama işaretini temizle'));
  assert(row.includes('mesai listesi ve ERP hesabı korunur'));
});
test('vardiyalar birimden sonra ve durumdan önce gelir; mobilde satırlar bölünmez', () => {
  const page = fs.readFileSync(path.resolve(__dirname, '../src/app/(dashboard)/yoklama/page.tsx'), 'utf8');
  const row = page.slice(page.indexOf('function AttendanceRow('), page.indexOf('export default function AttendancePage'));
  assert.match(row, /return <tr/);
  assert.match(row, /type="checkbox" checked=\{shifts\[shift\]\} disabled=\{!editable \|\| saving\}/);
  assert.deepEqual(Object.values(core.attendanceShiftLabels), ['08:00–16:00', '16:00–24:00']);
  const header = page.slice(page.indexOf('<thead'), page.indexOf('</thead>'));
  assert.match(header, />Birim<\/th>[\s\S]+attendanceShiftLabels\[shift\][\s\S]+>Durum<\/th>/);
  assert.match(page, /overflow-x-auto/);
  assert.match(page, /const statusButtons = \['leave', 'sick'\] as const/);
  assert.match(row, /onChange=\{event => \{ setError\(''\); setLate\(event.currentTarget.checked\); \}\}/);
  assert.match(page, /sort\(compareAttendanceNames\)/);
  assert.match(page, /rows: visible.map\(person => \(\{ \.\.\.person, record: recordMap.get\(person.id\) \}\)\)/);
});
test('telefon tablosunda sekiz sütun toplam %100 genişliktedir ve kayıt işlemleri erişilebilir kalır', () => {
  const page = fs.readFileSync(path.resolve(__dirname, '../src/app/(dashboard)/yoklama/page.tsx'), 'utf8');
  const cols = page.slice(page.indexOf('<colgroup>'), page.indexOf('</colgroup>'));
  const widths = Array.from(cols.matchAll(/w-\[(\d+)%\]/g), match => Number(match[1]));
  assert.equal(widths.length, 8);
  assert.equal(widths.reduce((sum, width) => sum + width, 0), 100);
  assert.match(page, /sm:min-w-\[1050px\]/);
  assert.doesNotMatch(page, /"w-full min-w-\[1050px\]/);
  for (const panel of ['person', 'status', 'note']) assert.match(page, new RegExp(`openMobilePanel\\('${panel}', event.currentTarget\\)`));
  const nameButton = page.split('\n').find(line => line.includes("openMobilePanel('person'"));
  assert.match(nameButton, /whitespace-normal.*\[overflow-wrap:anywhere\]/);
  assert.doesNotMatch(nameButton, /truncate|line-clamp/);
  const departmentCell = page.split('\n').find(line => line.includes('title={person.department}'));
  assert.match(departmentCell, /whitespace-normal.*\[overflow-wrap:anywhere\].*sm:truncate/);
  assert.match(page, /Notu Kaydet/);
  assert.match(page, /setNote\(draftNote\)/);
  const header = page.slice(page.indexOf('<header'), page.indexOf('</header>'));
  assert.match(header, /flex-nowrap[^"]*" role="group" aria-label="Personel ve liste işlemleri">[\s\S]+Personel Yönetimi[\s\S]+Yenile/);
});
test('PDF A4 dikey ve Türkçe fontlu; açıklama uzunluğundan bağımsız sayfada 60 satır sığar', () => {
  const pdf = load('attendance-pdf', { './attendance': core });
  const assets = { font: fs.readFileSync(path.resolve(__dirname, '../public/fonts/NotoSans-Regular.ttf'), 'base64'), logo: fs.readFileSync(path.resolve(__dirname, '../public/MEDEF_LOGO.png'), 'base64') };
  const rows = Array.from({ length: 61 }, (_, index) => ({
    name: `Örnek Personel ${index + 1}`, department: 'Kalite Kontrol',
    record: { status: index === 2 ? 'leave' : '', late: index % 4 === 0, shifts: { morning: index < 60 && index % 2 === 0, evening: index < 60 && index % 3 === 0 }, note: index === 0 ? 'Örnek Türkçe açıklama; vardiya kaydı için uzun not. '.repeat(18) : '' },
  }));
  const report = { date: input.date, rows, department: 'Kalite Kontrol', search: '', showRemoved: false };
  const sixty = pdf.buildAttendancePdf({ ...report, rows: rows.slice(0, 60) }, assets);
  const result = pdf.buildAttendancePdf(report, assets);
  assert(result.internal.pageSize.getWidth() < result.internal.pageSize.getHeight());
  assert.equal(sixty.getNumberOfPages(), 1);
  assert.equal(result.getNumberOfPages(), 2);
  const data = Buffer.from(result.output('arraybuffer'));
  assert.equal(data.subarray(0, 4).toString(), '%PDF');
  assert(data.includes(Buffer.from('/Subtype /Image')));
  if (process.env.ATTENDANCE_PDF_PREVIEW) fs.writeFileSync(process.env.ATTENDANCE_PDF_PREVIEW, data);
});
