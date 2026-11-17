const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),Module=require('node:module'),ts=require('typescript');
function load(name,mocks={}){const file=path.resolve(__dirname,'../src/lib',name+'.ts'),m=new Module(file,module);m.paths=module.paths;m.require=id=>Object.hasOwn(mocks,id)?mocks[id]:id.startsWith('./')?load(id.slice(2),mocks):require(id);m._compile(ts.transpileModule(fs.readFileSync(file,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText,file);return m.exports;}
const core=load('attendance-roster'),person={id:'p1',name:'Fikret İMURGE',department:'Kalite',active:true};
test('bağımsız listede aynı isim ve kimlik tekrarlanmaz; pasif isim geri eklenmelidir',()=>{
 assert.deepEqual(core.validateAttendancePeople([person]),[person]);
 assert.throws(()=>core.validateAttendancePeople([person,{...person,id:'p2',name:'fikret imurge',active:false}]),/aynı isim/);
 assert.throws(()=>core.validateAttendancePeople([{...person,id:'bad/id'}]),/kontrol/);
 assert.throws(()=>core.validateAttendancePeople([{...person,name:''}]),/kontrol/);
});
function fixture({revision=0,allowed=true}={}){const writes=[],data=new Map([['users/actor',{role:allowed?'Admin':'Other',name:'Yetkili'}],['roles/Other',{permissions:{}}]]);if(revision)data.set('settings/attendance-roster',{people:[person],revision});const ref=(...args)=>({path:args.map(x=>typeof x==='string'?x:x.path).filter(Boolean).join('/')});const snap=r=>({exists:()=>data.has(r.path),data:()=>data.get(r.path)});const sdk={doc:ref,collection:ref,serverTimestamp:()=>1,getDocFromServer:async r=>snap(r),runTransaction:async(_db,work)=>work({get:async r=>{assert.equal(writes.length,0);return snap(r)},set:(r,v)=>writes.push([r.path,v])})};return{api:load('attendance-roster-repository',{'firebase/firestore':sdk,'@/lib/firebase/config':{db:{path:''}}}),writes,data};}
test('ilk kopya ayrı dokümana kaydolur; mesai ve ERP verisine yazılmaz; çakışma engellenir',async()=>{
 const f=fixture();assert.equal(await f.api.loadAttendanceRoster(),null);const result=await f.api.saveAttendanceRoster('actor',[person],0);assert.equal(result.revision,1);assert(f.writes.every(([key])=>key.startsWith('settings/attendance-roster')));
 const conflict=fixture({revision:2});await assert.rejects(conflict.api.saveAttendanceRoster('actor',[person],1),/liste.*değişti/);assert.equal(conflict.writes.length,0);
 const denied=fixture({allowed:false});await assert.rejects(denied.api.saveAttendanceRoster('actor',[person],0),/yetkiniz yok/);assert.equal(denied.writes.length,0);
});
test('çıkarma ve geri alma aynı kimliği korur; geçmiş yoklama kaydı silinmez',async()=>{
 for(const active of [false,true]){const f=fixture({revision:1});const result=await f.api.saveAttendanceRoster('actor',[{...person,active}],1);assert.equal(result.people[0].id,person.id);assert.equal(result.people[0].active,active);assert.equal(f.writes.length,2);assert(!f.writes.some(([key])=>key.startsWith('attendanceRecords')));}
});
