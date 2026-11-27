const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),Module=require('node:module'),ts=require('typescript');
function load(name,mocks={}){const file=path.resolve(__dirname,'../src',name+'.ts'),m=new Module(file,module);m.paths=module.paths;m.require=id=>Object.hasOwn(mocks,id)?mocks[id]:id.startsWith('./')?load(path.posix.join(path.posix.dirname(name),id),mocks):id.startsWith('@/')?load(id.slice(2),mocks):require(id);m._compile(ts.transpileModule(fs.readFileSync(file,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,esModuleInterop:true}}).outputText,file);return m.exports;}
const api=load('lib/task-delivery-permit'),key='fake-local-only-signing-key-123456789',scope={taskId:'task',sourceId:'task',kind:'assignment',actorId:'actor',assignmentId:'event',recipientIds:['u','v']},emails=[{id:'u',email:'u@example.test'},{id:'v',email:'v@example.test'}],now=Date.parse('2026-11-18T10:00:00Z');
test('mail işi aktör, görev, olay, alıcı ve adreslere bağlı sunucu imzasıyla doğrulanır',()=>{
 const permit=api.signTaskMail(scope,emails,key,now);assert(api.verifyTaskMail(scope,permit,key,now));assert(api.verifyTaskMail({...scope,recipientIds:['v','u']},{...permit,recipients:[...permit.recipients].reverse()},key,now));
 for(const patch of[{actorId:'bad'},{taskId:'other'},{kind:'comment'},{assignmentId:'other'},{sourceId:'other'},{recipientIds:['u','third']}])assert.equal(api.verifyTaskMail({...scope,...patch},permit,key,now),false);
 assert.equal(api.verifyTaskMail(scope,{...permit,recipients:[{id:'u',email:'changed@example.test'},emails[1]]},key,now),false);assert.equal(api.verifyTaskMail(scope,permit,'other-key-12345678901234567890123456',now),false);
 assert.equal(api.verifyTaskMail(scope,{...permit,environment:'development'},key,now),false);
});
test('imzasız, süresi dolmuş ve sahte zamanlı iş mail gönderim onayı sayılmaz',()=>{
 const permit=api.signTaskMail(scope,emails,key,now);assert.equal(api.verifyTaskMail(scope,null,key,now),false);assert.equal(api.verifyTaskMail(scope,permit,key,now+7*86400000+1),false);assert.equal(api.verifyTaskMail(scope,{...permit,issuedAt:now+120000},key,now),false);assert.throws(()=>api.signTaskMail(scope,emails,'',now));
});
test('mevcut e-posta oturumuyla onay alma kontrolü hesap değişiminde veya bozuk yanıtta kayda devam etmez',async()=>{
 const user={email:'owner@example.test',getIdToken:async()=>'fake'},auth={currentUser:user},client=load('lib/task-assignment-email-client',{'@/lib/firebase/config':{auth},'@/hooks/use-toast':{toast(){}}}),oldFetch=global.fetch;
 try {
 const permitted=api.signTaskMail(scope,emails,key);global.fetch=async()=>({ok:true,headers:new Headers({'content-type':'application/json'}),json:async()=>permitted});assert.equal((await client.authorizeTaskDelivery(user,scope)).signature,permitted.signature);
 global.fetch=async()=>({ok:true,headers:new Headers({'content-type':'application/json'}),json:async()=>({})});await assert.rejects(client.authorizeTaskDelivery(user,scope),/onayı geçersiz/);
 global.fetch=async()=>{auth.currentUser={...user};return{ok:true,headers:new Headers({'content-type':'application/json'}),json:async()=>permitted}};await assert.rejects(client.authorizeTaskDelivery(user,scope),/Hesap değişti/);
 }finally{global.fetch=oldFetch;}
});
test('onay ucu mevcut oturumu ve yetkiyi denetler; istemcinin aktör veya e-posta alanını kabul etmez',async()=>{
 class PushError extends Error{constructor(message,status=400){super(message);this.status=status}}
 let authenticated=true,role='Admin',scopeBody={...scope,actorId:'forged',emails:['forged@example.test']};
 const docs={'users/u':{email:'u@example.test'},'users/v':{email:'v@example.test'},'roles/Other':{permissions:{}},'tasks/task':{creatorId:'actor',assigneeIds:['u']}};
 const ref=p=>({path:p,doc:id=>ref(p+'/'+id),get:async()=>({data:()=>docs[p]})});
 const route=load('app/api/tasks/delivery-permit/route',{'@/lib/push-server':{PushError,pushActor:async()=>{if(!authenticated)throw new PushError('Oturum gerekli.',401);return{id:'actor',data:{role}}},readPushBody:async()=>scopeBody,pushSettings:()=>({privateKey:key}),pushDatabase:()=>({collection:ref,getAll:async(...refs)=>refs.map(r=>({data:()=>docs[r.path]}))})}});
 const req=()=>new Request('https://erp.test/api',{method:'POST'});const response=await route.POST(req());assert.equal(response.status,200);const permit=await response.json();assert(api.verifyTaskMail(scope,permit,key));assert.deepEqual(permit.recipients,emails);
 role='Other';assert.equal((await route.POST(req())).status,403);role='Admin';scopeBody={...scopeBody,kind:'comment'};assert.equal((await route.POST(req())).status,409);
 docs['tasks/task']={creatorId:'u',assigneeIds:['v'],ccIds:['actor']};
 assert.equal((await route.POST(req())).status,200);
 scopeBody={...scopeBody,kind:'update'};assert.equal((await route.POST(req())).status,403);
 authenticated=false;assert.equal((await route.POST(req())).status,401);
});
