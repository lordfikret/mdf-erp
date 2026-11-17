const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),Module=require('node:module'),ts=require('typescript');
function load(name,mocks={}){const file=path.resolve(__dirname,'../src',name+'.ts'),m=new Module(file,module);m.paths=module.paths;m.require=id=>Object.hasOwn(mocks,id)?mocks[id]:id.startsWith('./')?load(path.posix.join(path.posix.dirname(name),id),mocks):id.startsWith('@/')?load(id.slice(2),mocks):require(id);m._compile(ts.transpileModule(fs.readFileSync(file,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,esModuleInterop:true}}).outputText,file);return m.exports;}
test('ayar nedeniyle atlanan e-postalar uyarı vermez; gerçek sorun kişi/adres/neden ile görünür',async()=>{
 const notifications=[],user={email:'owner@example.test',getIdToken:async()=>'fake'};
 const client=load('lib/task-assignment-email-client',{'@/lib/firebase/config':{auth:{currentUser:user}},'@/hooks/use-toast':{toast:message=>notifications.push(message)}});
 const original=global.fetch;
 try{
  for(const result of [{sent:0,skipped:50},{sent:1,skipped:8},{sent:0,skipped:0,alreadySent:true}]){global.fetch=async()=>({ok:true,json:async()=>result});await client.sendTaskAssignmentEmail(user,'task','event');}
  assert.equal(notifications.length,0);
  global.fetch=async()=>({ok:true,json:async()=>({sent:1,skipped:1,issues:[{id:'p1',name:'Ahmet YILMAZ',email:'yanlis@',reason:'invalid_email'}]})});
  await client.sendTaskAssignmentEmail(user,'task','event');assert.equal(notifications.length,1);assert.match(notifications[0].description,/Ahmet YILMAZ \(yanlis@\): e-posta adresi geçersiz/);
 }finally{global.fetch=original;}
});
test('SMTP kısmi ret adresleri raporlanır; diğer bildirimlerin eski hata davranışı korunur',async()=>{
 const calls=[];class PushError extends Error{}
 const smtp=load('lib/task-smtp',{'server-only':{},'./push-server':{PushError},nodemailer:{createTransport:()=>({sendMail:async options=>{calls.push(options);return{accepted:['ok@example.test'],rejected:['bad@example.test']}},close(){}})}});
 const result=await smtp.sendTaskSmtp('fake',['ok@example.test','bad@example.test'],{subject:'Test',text:'Test'},true);
 assert.deepEqual(result,{accepted:['ok@example.test'],rejected:['bad@example.test']});
 await assert.rejects(smtp.sendTaskSmtp('fake',['ok@example.test','bad@example.test'],{subject:'Test',text:'Test'}),/doğrulamadı/);
 assert.equal(calls.length,2);
});
test('SMTP tüm alıcıları kesin reddettiyse kimlik bilgisi sızdırmadan adres sonucu döner; belirsiz ağ hatası yutulmaz',async()=>{
 class PushError extends Error{};let code='EENVELOPE';
 const smtp=load('lib/task-smtp',{'server-only':{},'./push-server':{PushError},nodemailer:{createTransport:()=>({sendMail:async()=>{throw Object.assign(Error('SECRET SMTP TEXT'),{code,rejected:['bad@example.test']})},close(){}})}});
 assert.deepEqual(await smtp.sendTaskSmtp('fake',['bad@example.test'],{subject:'Test',text:'Test'},true),{accepted:[],rejected:['bad@example.test']});
 code='ETIMEDOUT';await assert.rejects(smtp.sendTaskSmtp('fake',['bad@example.test'],{subject:'Test',text:'Test'},true),error=>!error.message.includes('SECRET')&&/doğrulamadı/.test(error.message));
});

function routeFixture(profiles,{filter=x=>x,delivery}={}){
 class PushError extends Error{constructor(message,status=400){super(message);this.status=status}}
 const docs={'tasks/task':{creatorId:'actor',title:'Görev',assigneeIds:Object.keys(profiles)},'tasks/task/emailAssignments/event':{actorId:'actor',recipientIds:Object.keys(profiles),assignedAt:Date.now()},...Object.fromEntries(Object.entries(profiles).map(([id,profile])=>['users/'+id,profile]))},mails=[];
 const snap=p=>({data:()=>docs[p]}),ref=p=>({path:p,collection:n=>ref(p+'/'+n),doc:n=>ref(p+'/'+n),get:async()=>snap(p),update:async value=>Object.assign(docs[p],value)}),getAll=async(...refs)=>refs.map(r=>snap(r.path));
 const db={collection:ref,getAll,runTransaction:async work=>work({getAll,update:(r,v)=>Object.assign(docs[r.path],v)})};
 const route=load('app/api/tasks/assignment-email/route',{'@/lib/push-server':{PushError,pushActor:async()=>({id:'actor',data:{role:'Admin',name:'Atayan'}}),pushDatabase:()=>db,readPushBody:async()=>({taskId:'task',assignmentId:'event'})},'@/lib/task-smtp':{taskSmtpPassword:()=> 'fake',taskSmtpRecipients:filter,sendTaskSmtp:async(_password,targets)=>{mails.push(targets);return delivery||{accepted:targets,rejected:[]}}}});
 return{call:async()=>{const response=await route.POST(new Request('https://example.test',{method:'POST'}));assert.equal(response.status,200);return response.json()},docs,mails};
}
test('gerçek görev ucu opt-out, aynı adres ve local filtreyi hatalı alıcı diye raporlamaz',async()=>{
 const f=routeFixture({a:{name:'A',email:'a@example.test',role:'Admin'},b:{name:'B',email:'a@example.test',role:'Admin'},c:{name:'C',email:'bad',role:'Admin',notificationPreferences:{assignment:{email:false}}}});
 const result=await f.call();assert.equal(result.sent,1);assert.equal(result.issues,undefined);assert.equal(f.mails.length,1);
 const local=routeFixture({a:{email:'a@example.test',role:'Admin'}},{filter:()=>[]});assert.equal((await local.call()).issues,undefined);assert.equal(local.mails.length,0);
});
test('hatalı adrese ilişkin ad ve adres döner, sağlam kişiye mail gönderilir',async()=>{
 const f=routeFixture({a:{name:'Sağlam',email:'ok@example.test',role:'Admin'},b:{name:'Hatalı Kişi',email:'wrong@',role:'Admin'}});
 const result=await f.call();assert.equal(result.sent,1);assert.deepEqual(result.issues,[{id:'b',name:'Hatalı Kişi',email:'wrong@',reason:'invalid_email'}]);assert.deepEqual(f.mails[0],['ok@example.test']);
});
test('posta sunucusunun kısmi reddi kişiyi gösterir ve yeniden çağrıda kabul edilenlere çift mail gönderilmez',async()=>{
 const f=routeFixture({a:{name:'Sağlam',email:'ok@example.test',role:'Admin'},b:{name:'Reddedilen',email:'bad@example.test',role:'Admin'}},{delivery:{accepted:['ok@example.test'],rejected:['bad@example.test']}});
 const result=await f.call();assert.equal(result.sent,1);assert.equal(result.issues[0].name,'Reddedilen');assert.equal(result.issues[0].reason,'smtp_rejected');assert.equal(f.docs['tasks/task/emailAssignments/event'].smtpDelivery,'partial');
 assert.equal((await f.call()).alreadyProcessed,true);assert.equal(f.mails.length,1);
});
