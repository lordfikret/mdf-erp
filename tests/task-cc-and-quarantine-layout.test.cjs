const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
const test = require('node:test');
const ts = require('typescript');

const read = file => fs.readFileSync(path.resolve(__dirname, '..', file), 'utf8');
function load(file) {
  const exports = {};
  const js = ts.transpileModule(read(file), { compilerOptions: { module: ts.ModuleKind.CommonJS } }).outputText;
  new Function('exports', js)(exports);
  return exports;
}

test('CC yorum yazabilir, ancak atanan veya düzenleyebilen kişi sayılmaz', () => {
  const { isTaskCcOnly, canEditTask, canParticipateInTask, canDiscussTask } = load('src/lib/task-access.ts');
  const task = { creatorId: 'owner', assigneeIds: ['assignee'], ccIds: ['cc', 'owner', 'assignee'] };
  assert.equal(isTaskCcOnly(task, 'cc'), true);
  assert.equal(canParticipateInTask(task, 'cc'), false);
  assert.equal(canEditTask(task, 'cc', true), false);
  assert.equal(canDiscussTask(task, 'cc'), true);
  assert.equal(canDiscussTask(task, 'outsider'), false);
  assert.equal(isTaskCcOnly(task, 'owner'), false);
  assert.equal(isTaskCcOnly(task, 'assignee'), false);
  assert.equal(isTaskCcOnly(task, 'outsider'), false);
  const store = read('src/lib/store.tsx');
  assert.match(store, /where\("ccIds", "array-contains", currentUser.id\)/);
  assert.match(store, /t.assigneeIds.includes\(currentUser.id\) && t.status/);
});

test('karantina süresi KKTC takvimine göre ve karantina formu tek menü girişiyle gösterilir', () => {
  const { quarantineElapsedDays } = load('src/lib/quarantine-entry-date.ts');
  assert.equal(quarantineElapsedDays('2026-11-23T21:55:00Z', new Date('2026-11-23T22:05:00Z')), 1);
  assert.equal(quarantineElapsedDays('2026-11-23T22:00:00Z', new Date('2026-11-23T22:05:00Z')), 0);
  assert.equal(quarantineElapsedDays('bozuk', new Date()), null);
  const page = read('src/app/(dashboard)/karantina/page.tsx');
  assert.match(page, /<TableHead>Ürün<\/TableHead><TableHead>Lot<\/TableHead>/);
  assert.match(page, /<TableHead>Karantina Sebebi<\/TableHead><TableHead>Raporlar<\/TableHead>/);
  assert.match(page, /onPrint\("decision-and-release"\)/);
  assert.doesNotMatch(page, /onPrint\("(decision|release)"\)/);
  assert.match(page, /src="\/MEDEF_LOGO.png"/);
  assert.match(page, /<QuarantineReportsButton item=\{item\} editable=\{canManage\}/);
  const activeTable = page.slice(page.indexOf('<TabsContent value="active">'), page.indexOf('<TabsContent value="approvals"'));
  assert.match(activeTable, /min-w-\[1360px\] table-fixed/);
  assert.match(activeTable, /<colgroup>[\s\S]*w-\[168px\][\s\S]*w-\[142px\]/);
  assert.match(activeTable, /<p className="whitespace-pre-line text-sm leading-relaxed">\{item.reason\}<\/p>/);
  assert.doesNotMatch(activeTable, /truncate|line-clamp|decoration-dotted|<details/);
});

test('CEO bilgilendirmesine yalnızca onaylanmış ve silinmemiş kararlar girer', () => {
  const { approvedQuarantineDecisions } = load('src/lib/quarantine-history.ts');
  const records = [
    { id: 'old', releaseRequest: { status: 'approved', reviewedAt: '2026-11-20' } },
    { id: 'pending', releaseRequest: { status: 'pending' } },
    { id: 'red', releaseRequest: { status: 'rejected' } },
    { id: 'new', releaseRequest: { status: 'approved', reviewedAt: '2026-11-27' } },
    { id: 'deleted', deletedAt: '2026-11-26', releaseRequest: { status: 'approved' } },
  ];
  assert.deepEqual(approvedQuarantineDecisions(records).map(item => item.id), ['new', 'old']);
  const page = read('src/app/(dashboard)/karantina/page.tsx');
  assert.match(page, /if \(isCeo\) return .*<CeoDecisionList items=\{ceoDecisions\}/);
  assert.match(page, /<QuarantineReportsButton item=\{item\} editable=\{false\}/);
});

test('Direktör onayı tek başına çıkışa yetmez, Genel Müdür reddi yeni talebe dönüşe izin verir', () => {
  const { awaitsQuarantineGeneralManager, hasFinalQuarantineApproval, reviewQuarantineAsGeneralManager } = load('src/lib/quarantine-history.ts');
  const item = { status: 'active', approxQuantity: 10, releaseRequest: { status: 'approved', quantity: 4, requestedAt: 'r1', reviewedById: 'director' } };
  const actor = { id: 'gm', name: 'Genel Müdür', role: 'CEO' };
  const review = (record, status, user = actor, request = 'r1') => reviewQuarantineAsGeneralManager(record, request, status, '', user, '2026-11-27T08:00:00Z', 'entry');
  assert.equal(awaitsQuarantineGeneralManager(item), true);
  assert.equal(hasFinalQuarantineApproval(item.releaseRequest), false);
  assert.throws(() => review(item, 'approved', { ...actor, role: 'Admin' }), /yalnızca Genel Müdür/);
  assert.throws(() => review(item, 'approved', { ...actor, id: 'director' }), /farklı kişilerce/);
  assert.throws(() => review(item, 'approved', actor, 'r0'), /Talep değişti/);
  const approved = review(item, 'approved');
  assert.equal(hasFinalQuarantineApproval(approved.releaseRequest), true);
  assert.equal(approved.entry.action, 'general_manager_approved');
  assert.throws(() => review({ ...item, releaseRequest: approved.releaseRequest }, 'rejected'), /artık Genel Müdür onayı beklemiyor/);
  const rejected = review(item, 'rejected');
  assert.equal(rejected.releaseRequest.status, 'rejected');
  assert.equal(rejected.releaseRequest.reviewedById, 'director');
  assert.equal(rejected.entry.action, 'general_manager_rejected');
  assert.equal(hasFinalQuarantineApproval(rejected.releaseRequest), false);
  assert.equal(item.approxQuantity, 10);
  const store = read('src/lib/store.tsx');
  assert.match(store, /releaseRequest: result.releaseRequest, history: arrayUnion\(result.entry\)/);
  assert.match(store, /!hasFinalQuarantineApproval\(releaseRequest\)/);
});

test('çıkış onayı kartlarında ekler ve uzun açıklamalar inceleme penceresinde kalır', () => {
  const page = read('src/app/(dashboard)/karantina/page.tsx');
  const approvals = page.slice(page.indexOf('<TabsContent value="approvals"'), page.indexOf('<TabsContent value="history"'));
  const review = page.slice(page.indexOf('function ReviewDialog'), page.indexOf('function DocumentDialog'));
  assert.match(approvals, /gap-2 p-3 lg:grid-cols-2 2xl:grid-cols-3/);
  assert.match(approvals, /canApprove \? "Talebi İncele" : "Ayrıntılar"/);
  assert.doesNotMatch(approvals, /onClick=\{\(\) => setApprovalToRemove\(item\)\}/);
  assert.doesNotMatch(approvals, /<QuarantineAttachments|qualityControlExplanation/);
  assert.match(review, /<QuarantineAttachments item=\{item\} \/>/);
  assert.match(review, /canDecide && <Button/);
});

test('Admin açık talebi iptal eder; tamamlanan kararın yalnızca liste görünümü kaldırılır', () => {
  const { approvedQuarantineDecisions, quarantineReleaseVersion, removeQuarantineReleaseFromApprovals, hasFinalQuarantineApproval } = load('src/lib/quarantine-history.ts');
  const actor = { id: 'a', name: 'Admin', role: 'Admin' };
  const request = { status: 'pending', requestedAt: '2026-11-27T08:00:00Z', quantity: 4 };
  const item = { id: 'a', status: 'active', approxQuantity: 10, releaseRequest: request, history: [{ id: 'first' }] };
  const remove = (record, user = actor, version = quarantineReleaseVersion(record.releaseRequest)) =>
    removeQuarantineReleaseFromApprovals(record, version, user, '2026-11-27T09:00:00Z', 'remove');
  const cancelled = remove(item);
  assert.deepEqual(Object.keys(cancelled).sort(), ['history', 'releaseRequest']);
  assert.equal(cancelled.releaseRequest, null);
  assert.equal(hasFinalQuarantineApproval(cancelled.releaseRequest), false);
  assert.equal(cancelled.history[0].id, 'first');
  assert.deepEqual(cancelled.history[1].releaseRequestSnapshot, request);
  assert.throws(() => remove(item, { ...actor, role: 'CEO' }), /yalnızca Admin/);
  const completed = { ...item, status: 'released', releaseRequest: { ...request, status: 'approved', completedAt: '2026-11-27T08:30:00Z' } };
  assert.throws(() => remove(completed, actor, quarantineReleaseVersion(request)), /Talep değişti/);
  const hidden = remove(completed);
  assert.equal(hidden.releaseRequest.completedAt, completed.releaseRequest.completedAt);
  assert.equal(hidden.releaseRequest.status, 'approved');
  assert.deepEqual(approvedQuarantineDecisions([{ ...completed, ...hidden }]), []);
  const page = read('src/app/(dashboard)/karantina/page.tsx');
  assert.match(page, /onRemove=\{isAdmin \? setApprovalToRemove : undefined\}/);
  assert.match(page, /open=\{isAdmin && !!approvalToRemove\}/);
});
