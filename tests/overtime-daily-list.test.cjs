const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),Module=require('node:module'),ts=require('typescript');
const root=path.resolve(__dirname,'../src');
function load(file,mocks={}){const p=path.join(root,file),m=new Module(p,module);m.paths=module.paths;m.require=k=>k in mocks?mocks[k]:k.startsWith('./')?load(path.join(path.dirname(file),k)+'.ts',mocks):require(k);m._compile(ts.transpileModule(fs.readFileSync(p,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,jsx:ts.JsxEmit.ReactJSX,esModuleInterop:true}}).outputText,p);return m.exports;}
const logic=load('lib/overtime.ts'),groups=load('lib/overtime-request-list.ts');
const row=(id,name,decision)=>({id,personId:id,name,department:'9mm',section:'Paketleme',job:'Operatör',date:'2026-11-18',endDate:'2026-11-18',start:'08:00',end:'20:00',regularMinutes:480,breakMinutes:30,decision,note:'',decisionNote:''});
const record=(id,r)=>({id,number:'MS-'+id,startDate:'2026-11-18',endDate:'2026-11-18',createdAt:'2026-11-17T10:00:00Z',createdBy:'u',createdByName:'Hazırlayan',rows:[r]});
function fixture(complete=true,canApprove=false){
  const Button=()=>null, componentStub=()=>null;
  const records=[record('1',row('r','Zeki','pending')),record('2',row('r','Ali','approved')),record('3',row('r','Ayşe','rejected'))];
  const group=groups.dailyOvertimeGroups(records)[0], events=[];
  const state=()=>[undefined,()=>{}], localReact={useState(initial){return initial===undefined?state():[initial,()=>{}]},useRef:()=>({current:null}),useEffect(){}};
  const report=load('lib/overtime-report.ts'),sheet=load('lib/overtime-sheet.ts');
  const component=load('components/overtime-daily-list.tsx',{'react':localReact,'lucide-react':{},'@/components/ui/button':{Button},'@/components/ui/dialog':Object.fromEntries(['Dialog','DialogContent','DialogDescription','DialogTitle'].map(n=>[n,componentStub])),'@/components/ui/textarea':{Textarea:componentStub},'@/lib/overtime-request-list':groups,'@/lib/overtime':logic,'@/lib/overtime-report':report,'@/lib/overtime-sheet':sheet}).OvertimeDailyList;
  return {Button,records,component,props:{group,busy:false,canExport:true,canApprove,complete,onManage:r=>events.push(r),onReport:mode=>events.push(mode),onReview:async (...args)=>events.push(args)},events};
}
function flatten(node){if(!node||typeof node!=='object')return[];return[node,...[node.props?.children].flat(Infinity).flatMap(flatten)];}
test('günlük rapor doğrudan görünür, işlemler düğmesi gerçek talebi açar',()=>{
  const f=fixture(), nodes=flatten(f.component(f.props));
  const action=nodes.find(n=>n.type===f.Button&&n.props['aria-label']==='MS-2 işlemleri');
  action.props.onClick(); assert.equal(f.events[0],f.records[1]); assert.equal(nodes.filter(n=>n.type==='input').length,0);
  const labels=nodes.flatMap(n=>[n.props.children].flat().filter(x=>typeof x==='string')).join(' ');
  for (const label of ['Ad Soyad','Bekliyor','Onaylandı','Reddedildi']) assert(labels.includes(label));
  assert.doesNotMatch(labels,/Talebi Aç|Kısım|Mola/);
});
test('günlük PDF eksik sayfalarda engellenir; tam liste için çağrılır',()=>{
  for (const complete of [false,true]) {
    const f=fixture(complete), before=structuredClone(f.records), nodes=flatten(f.component(f.props));
    const pdf=nodes.find(n=>n.type===f.Button&&n.props['aria-label']==='Günlük PDF');
    assert.equal(pdf.props.disabled,!complete); if(complete){ pdf.props.onClick(); assert.deepEqual(f.events,['pdf']); }
    assert.deepEqual(f.records,before);
  }
});
test('yalnız onaycı, bekleyen satırlar için tümünü seçme ve tekli karar kontrollerini görür',()=>{
  const f=fixture(true,true), nodes=flatten(f.component(f.props));
  const inputs=nodes.filter(n=>n.type==='input');
  assert.deepEqual(inputs.map(n=>n.props['aria-label']),['Bekleyenlerin tümünü seç','Zeki seç']);
  const actions=nodes.filter(n=>n.type===f.Button&&/^(Onayla|Reddet)$/.test(n.props.title));
  assert.deepEqual(actions.map(n=>n.props['aria-label']),['Zeki onayla','Zeki reddet']);
});
test('tekli onay önizleme göstermeden doğru talep ve satırla başlar',()=>{
  const f=fixture(true,true), nodes=flatten(f.component(f.props));
  nodes.find(n=>n.type===f.Button&&n.props['aria-label']==='Zeki onayla').props.onClick();
  assert.deepEqual(f.events, [[[ { record:f.records[0], ids:['r'] } ],'approved','']]);
  assert(!nodes.some(n=>n.type==='iframe'));
});
