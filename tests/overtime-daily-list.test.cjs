const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),Module=require('node:module'),ts=require('typescript');
const root=path.resolve(__dirname,'../src');
function load(file,mocks={}){const p=path.join(root,file),m=new Module(p,module);m.paths=module.paths;m.require=k=>k in mocks?mocks[k]:k.startsWith('./')?load(path.join(path.dirname(file),k)+'.ts',mocks):require(k);m._compile(ts.transpileModule(fs.readFileSync(p,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,jsx:ts.JsxEmit.ReactJSX,esModuleInterop:true}}).outputText,p);return m.exports;}
const logic=load('lib/overtime.ts'),groups=load('lib/overtime-request-list.ts');
const row=(id,name,decision)=>({id,personId:id,name,department:'9mm',section:'Paketleme',job:'Operatör',date:'2026-11-18',endDate:'2026-11-18',start:'08:00',end:'20:00',regularMinutes:480,breakMinutes:30,decision,note:'',decisionNote:''});
const record=(id,r)=>({id,number:'MS-'+id,startDate:'2026-11-18',endDate:'2026-11-18',createdAt:'2026-11-17T10:00:00Z',createdBy:'u',createdByName:'Hazırlayan',rows:[r]});
function fixture(complete=true,canApprove=false,selection=[],inFlight=null){
  const Button=()=>null, componentStub=()=>null, DropdownMenuItem=()=>null;
  const records=[record('1',row('r','Zeki','pending')),record('2',row('r','Ali','approved')),record('3',row('r','Ayşe','rejected'))];
  const group=groups.dailyOvertimeGroups(records)[0], events=[];
  let stateIndex=0;
  const state=()=>[undefined,()=>{}], localReact={useState(initial){const index=stateIndex++; if(index===0&&selection.length) return [selection,()=>{}]; if(index===2&&inFlight) return [inFlight,()=>{}];return initial===undefined?state():[initial,()=>{}]},useRef:()=>({current:null}),useEffect(){}};
  const sheet=load('lib/overtime-sheet.ts');
  const dropdown={DropdownMenu:componentStub,DropdownMenuContent:componentStub,DropdownMenuTrigger:componentStub,DropdownMenuItem};
    const component=load('components/overtime-daily-list.tsx',{'react':localReact,'lucide-react':{},'@/components/ui/button':{Button},'@/components/ui/dialog':Object.fromEntries(['Dialog','DialogContent','DialogDescription','DialogTitle'].map(n=>[n,componentStub])),'@/components/ui/dropdown-menu':dropdown,'@/components/ui/textarea':{Textarea:componentStub},'@/lib/overtime-request-list':groups,'@/lib/overtime':logic,'@/lib/utils':{cn:(...classes)=>classes.filter(Boolean).join(' ')},'@/lib/overtime-sheet':sheet}).OvertimeDailyList;
  return {Button,DropdownMenuItem,records,component,props:{group,busy:false,canExport:true,canApprove,complete,onManage:r=>events.push(r),onReport:mode=>events.push(mode),onReview:async (...args)=>events.push(args)},events};
}
function flatten(node){if(!node||typeof node!=='object')return[];return[node,...[node.props?.children].flat(Infinity).flatMap(flatten)];}
test('günlük raporda tek başlık menüsü bulunur ve menü doğru talebi açar',()=>{
  const f=fixture(), nodes=flatten(f.component(f.props));
  assert.equal(nodes.filter(n=>n.type===f.Button&&n.props.children.includes?.('İşlemler ')).length,1);
  assert.equal(flatten(nodes.find(n=>n.type==='tbody')).filter(n=>n.type===f.Button).length,0);
  const items=nodes.filter(n=>n.type===f.DropdownMenuItem);
  assert.equal(items.length,3);
  items.find(n=>flatten(n).some(x=>x.props.children==='MS-2')).props.onSelect();
  assert.equal(f.events[0],f.records[1]); assert.equal(nodes.filter(n=>n.type==='input').length,0);
  assert(!flatten(f.component({...f.props,onManage:undefined})).some(n=>n.type===f.DropdownMenuItem));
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
test('mobil toplu karar çubuğu seçilmiş bekleyen satır varken altta sabitlenir; kayıt sırasında tekrar işlem yapılamaz',()=>{
  const f=fixture(true,true,['1--r'],'approved'), nodes=flatten(f.component(f.props));
  const toolbar=nodes.find(n=>typeof n.props.className==='string'&&n.props.className.includes('fixed inset-x-0 bottom-0'));
  assert(toolbar);
  const actions=flatten(toolbar).filter(n=>n.type===f.Button);
  assert.deepEqual(actions.map(n=>n.props.children),['Onayla','Reddet']);
  assert(actions.every(n=>n.props.disabled));
  assert(flatten(toolbar).some(n=>Array.isArray(n.props.children)&&n.props.children.includes('Kaydediliyor…')));
});
test('yönetim tek kaynak listesinde doğrudan açılır ve etkin olmayan listede mobil işlem çubuğu görünmez',()=>{
  const f=fixture(true,true,['1--r']);
  const group={...f.props.group, label:f.records[0].number, requestList:true, records:[f.records[0]]};
  const nodes=flatten(f.component({...f.props,group,selectionActive:false}));
  assert(!nodes.some(n=>typeof n.props.className==='string'&&n.props.className.includes('fixed inset-x-0 bottom-0')));
  assert(!nodes.some(n=>n.type===f.DropdownMenuItem));
  nodes.find(n=>n.type===f.Button&&n.props.children==='İşlemler').props.onClick();
  assert.equal(f.events[0],f.records[0]);
});
