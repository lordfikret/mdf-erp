const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),Module=require('node:module'),ts=require('typescript');
const file=path.resolve(__dirname,'../src/components/overtime-personnel-row-editor.tsx');
function editor({save=async()=>{},busy=false,draft={}}={}){
  const person={id:'user-person',name:'Ali Veli',department:'Kalite',job:'Teknisyen',active:false,userId:'person',code:''};
  let index=0,cancelled=0;const state=[{...person,...draft},''],ref={current:false};
  const react={createElement:(type,props,...children)=>({type,props:{...props,children}}),useState:()=>{const key=index++;return[state[key],value=>{state[key]=typeof value==='function'?value(state[key]):value;}];},useRef:()=>ref};
  const m=new Module(file,module);m.paths=module.paths;m.require=key=>key==='react'?react:key.includes('/button')?{Button:'Button'}:key.includes('/input')?{Input:'Input'}:require(key);
  m._compile(ts.transpileModule(fs.readFileSync(file,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,jsx:ts.JsxEmit.React}}).outputText,file);
  const form=m.exports.OvertimePersonnelRowEditor({person,busy,save,cancel:()=>cancelled++});
  return{person,state,ref,form,submit:()=>form.props.onSubmit({preventDefault(){}}),get cancelled(){return cancelled;}};
}
test('satır kaydı kimlik/hesap/pasif durumunu korur; yalnız ad soyad, birim ve görev güncellenir',async()=>{
  let saved;const f=editor({draft:{name:' Ali Yılmaz ',department:' Üretim ',job:' Mühendis ',id:'fake',active:true,userId:'fake'},save:async value=>{saved=value;}});await f.submit();
  assert.equal(saved.name,'Ali Yılmaz');assert.equal(saved.department,'Üretim');assert.equal(saved.job,'Mühendis');assert.equal(saved.id,f.person.id);assert.equal(saved.userId,'person');assert.equal(saved.active,false);assert.equal(f.cancelled,1);
});
test('kayıt hatasında satır açık kalır ve girilen değerler kaybolmaz',async()=>{const f=editor({draft:{name:'Taslak İsim'},save:async()=>{throw Error('Bu isim zaten var.');}});await f.submit();assert.equal(f.cancelled,0);assert.equal(f.state[0].name,'Taslak İsim');assert.equal(f.state[1],'Bu isim zaten var.');assert.equal(f.ref.current,false);});
test('çift tıklama ve bekleme sırasında ikinci kayıt engellenir',async()=>{let count=0,done;const pending=new Promise(resolve=>done=resolve);const f=editor({save:async()=>{count++;await pending;}});const first=f.submit();await f.submit();assert.equal(count,1);done();await first;assert.equal(f.cancelled,1);const busy=editor({busy:true,save:async()=>count++});await busy.submit();assert.equal(count,1);});
test('Vazgeç kayıt yapmaz; düzenleyici aynı tablo satırında açılır ve liste yenilenirken kaldırılmaz',()=>{
  const f=editor();function flatten(node){if(!node||typeof node!=='object')return[];return[node,...(node.props?.children||[]).flat(Infinity).flatMap(flatten)];}const cancel=flatten(f.form).find(node=>node.type==='Button'&&node.props.children.includes('Vazgeç'));cancel.props.onClick();assert.equal(f.cancelled,1);
  const source=fs.readFileSync(path.resolve(__dirname,'../src/app/(dashboard)/mesailer/mesailer-workspace.tsx'),'utf8');assert.match(source,/editingPersonId === item.id/);assert.match(source,/colSpan=\{6\}/);assert.doesNotMatch(source,/onClick=\{\(\) => setPerson\(\{ \.\.\.item \}\)\}/);assert.match(source,/peopleBusy && !peopleReady/);
});
