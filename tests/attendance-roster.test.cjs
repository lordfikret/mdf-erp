const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),Module=require('node:module'),ts=require('typescript');
function load(name,mocks={}){const file=path.resolve(__dirname,'../src/lib',name+'.ts'),m=new Module(file,module);m.paths=module.paths;m.require=id=>Object.hasOwn(mocks,id)?mocks[id]:id.startsWith('./')?load(id.slice(2),mocks):require(id);m._compile(ts.transpileModule(fs.readFileSync(file,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText,file);return m.exports;}
const core=load('attendance-roster'),person={id:'p1',name:'Fikret İMURGE',department:'Kalite',active:true};
test('bağımsız listede aynı isim ve kimlik tekrarlanmaz; pasif isim geri eklenmelidir',()=>{
 assert.deepEqual(core.validateAttendancePeople([person]),[person]);
 assert.throws(()=>core.validateAttendancePeople([person,{...person,id:'p2',name:'fikret imurge',active:false}]),/aynı isim/);
 assert.throws(()=>core.validateAttendancePeople([{...person,id:'bad/id'}]),/kontrol/);
 assert.throws(()=>core.validateAttendancePeople([{...person,name:''}]),/kontrol/);
});
function fixture({revision=0,allowed=true,history=false}={}){const writes=[],queries=[],data=new Map([['users/actor',{role:allowed?'Admin':'Other',name:'Yetkili'}],['roles/Other',{permissions:{}}]]);if(revision)data.set('settings/attendance-roster',{people:[person],revision});const ref=(...args)=>({path:args.map(x=>typeof x==='string'?x:x.path).filter(Boolean).join('/')});const snap=r=>({exists:()=>data.has(r.path),data:()=>data.get(r.path)});const sdk={doc:ref,collection:ref,serverTimestamp:()=>1,query:(...args)=>args,where:(...args)=>({where:args}),limit:n=>({limit:n}),getDocsFromServer:async q=>{queries.push(q);return{empty:!history}},getDocFromServer:async r=>snap(r),runTransaction:async(_db,work)=>work({get:async r=>{assert.equal(writes.length,0);return snap(r)},set:(r,v)=>writes.push([r.path,v])})};return{api:load('attendance-roster-repository',{'firebase/firestore':sdk,'@/lib/firebase/config':{db:{path:''}}}),writes,data,queries};}
test('ilk kopya ayrı dokümana kaydolur; mesai ve ERP verisine yazılmaz; çakışma engellenir',async()=>{
 const f=fixture();assert.equal(await f.api.loadAttendanceRoster(),null);const result=await f.api.saveAttendanceRoster('actor',[person],0);assert.equal(result.revision,1);assert(f.writes.every(([key])=>key.startsWith('settings/attendance-roster')));
 const conflict=fixture({revision:2});await assert.rejects(conflict.api.saveAttendanceRoster('actor',[person],1),/liste.*değişti/);assert.equal(conflict.writes.length,0);
 const denied=fixture({allowed:false});await assert.rejects(denied.api.saveAttendanceRoster('actor',[person],0),/yetkiniz yok/);assert.equal(denied.writes.length,0);
});
test('çıkarma ve geri alma aynı kimliği korur; geçmiş yoklama kaydı silinmez',async()=>{
 for(const active of [false,true]){const f=fixture({revision:1});const result=await f.api.saveAttendanceRoster('actor',[{...person,active}],1);assert.equal(result.people[0].id,person.id);assert.equal(result.people[0].active,active);assert.equal(f.writes.length,2);assert(!f.writes.some(([key])=>key.startsWith('attendanceRecords')));}
});
test('yalnız çıkarılan ve geçmişi olmayan kişi kalıcı silinir; tek kayıt kontrolü yeterlidir',async()=>{
 const f=fixture({revision:1}),roster={people:[{...person,active:false}],revision:1};f.data.set('settings/attendance-roster',roster);
 const result=await f.api.purgeAttendancePerson('actor',roster,person.id);assert.deepEqual(result.people,[]);assert.equal(result.revision,2);assert.deepEqual(f.queries[0].slice(1),[{where:['personId','==','p1']},{limit:1}]);
 assert(f.writes.every(([key])=>key.startsWith('settings/attendance-roster')));assert.equal(f.writes[1][1].action,'permanently_removed');
});
test('geçmişi olan, aktif veya sonradan geri yüklenen personel kalıcı silinmez',async()=>{
 const roster={people:[{...person,active:false}],revision:1};
 const history=fixture({revision:1,history:true});await assert.rejects(history.api.purgeAttendancePerson('actor',roster,person.id),/geçmiş yoklama kaydı var/);assert.equal(history.writes.length,0);
 const active=fixture({revision:1});await assert.rejects(active.api.purgeAttendancePerson('actor',{people:[person],revision:1},person.id),/önce personeli/);assert.equal(active.queries.length,0);
 const restored=fixture({revision:2});await assert.rejects(restored.api.purgeAttendancePerson('actor',roster,person.id),/liste.*değişti/);assert.equal(restored.writes.length,0);
});
test('personel düzenleme izni kalıcı silmeye yetmez; standart kaydet ile sessiz silme yapılamaz',async()=>{
 const f=fixture({revision:1}),roster={people:[{...person,active:false}],revision:1};f.data.set('settings/attendance-roster',roster);f.data.set('users/actor',{role:'Other',customPermissions:{view_attendance:true,manage_attendance_personnel:true}});
 await assert.rejects(f.api.purgeAttendancePerson('actor',roster,person.id),/Kalıcı.*yetkiniz yok/);assert.equal(f.writes.length,0);
 await assert.rejects(f.api.saveAttendanceRoster('actor',[],1),/Kalıcı silme ayrı işlem/);assert.equal(f.writes.length,0);
});
