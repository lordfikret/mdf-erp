const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),Module=require('node:module'),ts=require('typescript');
function load(name){const file=path.resolve(__dirname,'../src/lib',name+'.ts'),m=new Module(file,module);m.paths=module.paths;m.require=id=>id.startsWith('./')?load(id.slice(2)):require(id);m._compile(ts.transpileModule(fs.readFileSync(file,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,esModuleInterop:true}}).outputText,file);return m.exports;}
const {retirePushDevice}=load('push-server');
test('son eski cihaz silinirken açık tercihin kanıtı hesapta korunur; açık kapatma ve tür tercihleri ezilmez',async()=>{
 for(const enabled of[undefined,true,false]){const profile={notificationPreferences:{assignment:{email:false,push:true}},...(enabled===undefined?{}:{pushDevicePreference:{enabled}})},before=structuredClone(profile.notificationPreferences),writes=[];let deleted=false;
 const db={collection:name=>({doc:id=>({path:name+'/'+id})}),runTransaction:async work=>work({getAll:async()=>[{exists:true,data:()=>({ownerId:'u'})},{exists:true,data:()=>profile}],update:(ref,value)=>{writes.push(ref.path);Object.assign(profile,value)},delete:()=>{deleted=true}})};
 await retirePushDevice('d','u',db);assert(deleted);assert.equal(profile.pushDevicePreference.enabled,enabled===false?false:true);assert.deepEqual(profile.notificationPreferences,before);assert.equal(writes.length,enabled===undefined?1:0);
 }
});
test('yanlış sahip için cihaz veya hesap değiştirilemez',async()=>{let writes=0;const db={collection:name=>({doc:id=>({path:name+'/'+id})}),runTransaction:async work=>work({getAll:async()=>[{exists:true,data:()=>({ownerId:'other'})},{exists:true,data:()=>({})}],update:()=>writes++,delete:()=>writes++})};await retirePushDevice('d','u',db);assert.equal(writes,0);});
