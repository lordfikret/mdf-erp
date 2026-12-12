"use client"

import { useEffect, useRef, useState } from "react"
import * as T from "three"
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js"
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js"
import type { MachineLayout, FloorElement } from "@/lib/store"

type Props = {
  machines: ReadonlyArray<{id:string;name:string}>
  selectedId?:string
  layouts: Record<string, MachineLayout>
  elements: Record<string, FloorElement>
  zones: Record<string,{x:number;y:number;w:number;h:number}>
  width:number; height:number; scale:number; iso:boolean
  focus:{id:string}|null
  onSelect:(id:string|null)=>void
  fallback:()=>void
}

// Visual units only. No changes are written back to the floor plan.
const unit = 40
function concrete() {
  const c=document.createElement('canvas')
  c.width=c.height=512
  const ctx=c.getContext('2d')!
  ctx.fillStyle='#737d80';ctx.fillRect(0,0,512,512)
  for(let i=0;i<32000;i++){
    ctx.fillStyle=i%2?'#ffffff10':'#23384312'
    ctx.fillRect(Math.random()*512,Math.random()*512,2,2)
  }
  ctx.strokeStyle='#596362';ctx.lineWidth=3;ctx.strokeRect(0,0,512,512)
  const texture=new T.CanvasTexture(c)
  texture.wrapS=texture.wrapT=T.RepeatWrapping
  texture.colorSpace=T.SRGBColorSpace
  return texture
}

function buildHall(scene:T.Scene,p:Props){
  const w=p.width/unit,d=p.height/unit
  const texture=concrete()
  texture.repeat.set(w/4,d/4)
  const floor=new T.Mesh(new T.PlaneGeometry(w,d),new T.MeshStandardMaterial({map:texture,roughness:.48,metalness:.15}))
  floor.rotation.x=-Math.PI/2;floor.position.set(w/2,0,d/2);floor.receiveShadow=true;scene.add(floor)
  const roof=new T.Group();scene.add(roof)
  const metal=new T.MeshStandardMaterial({metalness:.46,roughness:.37})
  const matte=new T.MeshStandardMaterial({roughness:.76})
  const lamp=new T.MeshBasicMaterial()
  const glass=new T.MeshStandardMaterial({metalness:.28,roughness:.19})
  const geometry=new T.BoxGeometry()
  const groups=new Map<T.Object3D,Map<T.Material,Array<[T.Matrix4,string,string|null]>>>()
  let owner:string|null=null
  const rollers:T.Matrix4[]=[]
  const part=new T.Object3D(),parent=new T.Object3D()
  let layer:T.Object3D=scene
  function box(x:number,y:number,z:number,a:number,b:number,c:number,color:string,material:T.Material=metal,tilt=0) {
    part.position.set(x,y,z);part.scale.set(a,b,c);part.rotation.z=tilt;part.updateMatrix()
    if(!groups.has(layer)) groups.set(layer,new Map())
    const batch=groups.get(layer)!
    if(!batch.has(material)) batch.set(material,[])
    batch.get(material)!.push([new T.Matrix4().multiplyMatrices(parent.matrix,part.matrix),color,owner])
  }
  const dark='#354654',steel='#82939b',ivory='#e1e6e5',yellow='#f3bd38'
  layer=roof
  box(w/2,9.2,d/2,w,.1,d,'#9babb0',matte)
  for(let z=0;z<=d;z+=6){
    for(const y of [7.6,8.85]) box(w/2,y,z,w,.16,.18,dark)
    for(let x=0;x<w;x+=2) box(x+1,8.22,z,2.38,.085,.09,steel,metal,x%4?.55:-.55)
    for(let x=3;x<w;x+=6){
      box(x,7.36,z,3.8,.22,.52,dark)
      box(x,7.23,z,3.65,.06,.47,'#fffdf4',lamp)
    }
  }
  for(let side=0;side<4;side++){
    const length=side%2?d:w
    parent.position.set(side===1||side===2?w:0,0,side>=2?d:0)
    parent.rotation.y=-side*Math.PI/2;parent.updateMatrix()
    box(length/2,4.5,-.2,length,9,.25,'#c7ced0',matte)
    box(length/2,.7,0,length,1.4,.15,'#527081')
    for(let x=0;x<length;x+=6){
      box(x,4.5,.1,.3,9,.42,dark)
      box(x,.52,.33,.32,1.04,.08,yellow)
      box(x+3,5.6,0,5.6,2.8,.1,'#e1f6ff',lamp)
      for(let j=1;j<=5;j++)box(x+j,5.6,.07,.07,2.8,.08,steel)
      box(x+3,5.6,.06,5.6,.08,.1,steel)
    }
  }
  layer=scene
  parent.position.set(0,0,0);parent.rotation.y=0;parent.updateMatrix()
  for(const area of Object.values(p.zones)){
    const x=area.x/unit,z=area.y/unit,a=area.w/unit,b=area.h/unit
    for(const t of [0,1]){
      box(x+a/2,.008,z+b*t,a,.012,.075,yellow,matte)
      box(x+a*t,.008,z+b/2,.075,.012,b,yellow,matte)
    }
  }
  for(const e of Object.values(p.elements)){
    const a=e.width/unit,b=e.height/unit
    parent.position.set((e.x+e.width/2)/unit,0,(e.y+e.height/2)/unit)
    parent.rotation.y=-(e.rotation||0)*Math.PI/180;parent.updateMatrix()
    if(e.type==='conveyor'){
      const count=Math.max(2,Math.min(120,Math.round(a/.19)))
      for(let i=0;i<count;i++){
        const axis=new T.Matrix4().makeRotationX(Math.PI/2)
        axis.scale(new T.Vector3(Math.min(.079,a/count*.45),b*.91,Math.min(.079,a/count*.45)))
        axis.setPosition((i+.5)*a/count-a/2,.95,0)
        rollers.push(axis.premultiply(parent.matrix))
      }
      for(const side of [-1,1]){
        const z=side*b*.46
        box(0,.88,z,a,.23,.09,dark)
        box(0,.99,z,a,.045,.095,e.color||yellow)
        box(0,.31,z,a*.91,.065,.065,steel)
        const spans=Math.max(1,Math.ceil(a/2.5))
        for(let i=0;i<=spans;i++){
          const x=a*.9*(i/spans-.5)
          box(x,.42,z,.09,.84,.09,steel)
          box(x,.04,z,.2,.08,.2,dark)
          box(x,.89,z+side*.05,.045,.045,.02,ivory)
        }
      }
      continue
    }
    if(e.type==='empty_room'){ box(0,.01,0,a,.01,b,'#95aaa9',matte);continue }
    if(e.type==='industrial_shelf'||e.type==='warehouse_stock'){
      for(const i of [-1,1]) for(const j of [-1,1]) box(i*a*.48,1.65,j*b*.44,.1,3.3,.1,dark)
      for(let n=0;n<3;n++){
        box(0,n+.2,0,a,.13,b,'#e48127')
        for(let i=-1;i<=1;i++)box(i*a*.31,n+.59,0,a*.29,.62,b*.85,'#bc9161',matte)
      }
    }else{
      box(0,.1,0,a,.2,b,'#876340',matte)
      if(e.type!=='pallet')box(0,.59,0,a*.97,.78,b*.97,e.type==='box'?'#ca9d67':steel,matte)
    }
  }
  const placed=Object.values(p.layouts).filter(m=>m.visible!==false)
  for(const [index,m] of placed.entries()){
    owner=m.id
    parent.position.set((m.x+70*p.scale)/unit,0,(m.y+70*p.scale)/unit)
    parent.scale.setScalar(p.scale)
    parent.rotation.y=-(m.rotation||0)*Math.PI/180;parent.updateMatrix()
    const accent=({sky:'#167dc1',red:'#b13d34',amber:'#d5901b',emerald:'#218475',purple:'#7857ab'} as Record<string,string>)[m.color||'']||'#ea5823'
    if(index%3!==2){
      box(0,.24,0,2.95,.48,2.05,'#24292c')
      box(0,1.43,0,2.78,1.91,1.91,'#43565d',glass)
      box(.3,2.5,-.35,1.16,.16,.74,dark)
      for(let j=0;j<7;j++)box(.3,2.59,-.65+j*.1,.9,.025,.045,steel)
      for(const x of [-1.25,1.25])for(const z of [-.8,.8])box(x,.05,z,.26,.1,.24,steel)
      box(0,2.42,0,2.94,.11,2.05,accent)
      for(const s of [-1,1]){
        for(let i=0;i<5;i++){
          box(0,.51+i*.47,s,2.94,.086,.07,accent)
          box(s*1.43,.51+i*.47,0,.08,.086,2,accent)
        }
        for(let i=0;i<5;i++)box(-1.41+i*.705,1.45,s*1.01,.095,1.96,.07,accent)
        for(let i=0;i<3;i++)box(s*1.43,1.45,i-1,.095,1.96,.095,accent)
        for(const y of [.8,1.35,2.1])box(s*1.405,y,1.075,.055,.14,.045,dark)
        box(s*.08,1.48,1.1,.035,.43,.06,dark)
      }
      box(-1.24,2.18,1.18,.075,1.02,.08,steel)
      box(-1.24,1.67,1.23,.72,.72,.21,ivory)
      box(-1.24,1.74,1.345,.5,.37,.025,'#172a3d',glass)
      for(let j=0;j<4;j++)box(-1.48+j*.16,1.43,1.36,.06,.06,.05,[yellow,dark,'#b53927',steel][j])
      continue
    }
    // Generic sheet-metal cabinets: recessed windows, beveled trim, plinth and ventilation.
    box(0,.025,0,3.04,.04,2.1,'#566263',matte)
    box(0,.18,0,2.7,.3,1.74,dark)
    box(0,1.27,0,2.9,1.96,1.93,ivory)
    box(0,.49,0,2.94,.39,1.97,accent)
    box(0,2.21,0,2.96,.14,1.99,accent)
    box(0,2.31,0,2.86,.06,1.91,steel)
    for(const side of [-1,1]){
      const x=side*.51-.26
      box(x,1.42,.975,.99,1.4,.036,steel)
      box(x,1.42,1,.96,1.36,.04,ivory)
      box(x,1.53,1.03,.82,.92,.05,dark)
      box(x,1.53,1.06,.74,.84,.025,'#315565',glass)
      box(x-side*.38,1.35,1.11,.034,.42,.055,dark)
      box(side*1.46,1.41,0,.03,1.19,1.63,steel)
      box(side*1.48,1.41,0,.03,1.15,1.59,ivory)
      for(let i=0;i<7;i++)box(side*1.5,1.78-i*.066,0,.03,.028,1.06,dark)
    }
    box(1.11,1.55,1.03,.49,.8,.18,dark)
    box(1.11,1.67,1.13,.37,.31,.02,'#7ebed3',lamp)
    for(let i=0;i<3;i++)box(.99+i*.12,1.31,1.15,.055,.055,.04,[yellow,steel,'#b33832'][i])
  }
  const cylinder=new T.CylinderGeometry(1,1,1,16)
  if(rollers.length){
    const belt=new T.InstancedMesh(cylinder,metal,rollers.length)
    rollers.forEach((matrix,i)=>belt.setMatrixAt(i,matrix))
    belt.castShadow=true;belt.receiveShadow=true;scene.add(belt)
  }
  for(const [target,batches] of groups)for(const [mat,items] of batches){
    const mesh=new T.InstancedMesh(geometry,mat,items.length)
    mesh.userData.owners=items.map(item=>item[2])
    items.forEach(([matrix,color],i)=>{mesh.setMatrixAt(i,matrix);mesh.setColorAt(i,new T.Color(color))})
    mesh.castShadow=target!==roof;mesh.receiveShadow=true;target.add(mesh)
  }
  return {roof,placed,dispose(){
    scene.traverse(obj=>{if(obj instanceof T.InstancedMesh)obj.dispose()})
    cylinder.dispose();geometry.dispose();floor.geometry.dispose();floor.material.dispose();texture.dispose()
    for(const mat of [metal,matte,glass,lamp])mat.dispose()
  }}
}

export default function Scene(props:Props){
  const host=useRef<HTMLDivElement>(null)
  const redraw=useRef<()=>void>(()=>{})
  useEffect(()=>{redraw.current()},[props.selectedId])
  const [reset,setReset]=useState(0)
  const movement=useRef(new Set<string>())
  const latest=useRef(props)
  latest.current=props
  useEffect(()=>{
    const el=host.current!
    let renderer:T.WebGLRenderer
    try {renderer=new T.WebGLRenderer({antialias:true})}
    catch {latest.current.fallback();return}
    const scene=new T.Scene(), w=props.width/unit,d=props.height/unit
    const canvas=renderer.domElement
    el.append(canvas);canvas.style.touchAction='none';canvas.tabIndex=0
    canvas.setAttribute('aria-label','3D salon. Sürükleyerek bakın, ok tuşlarıyla hareket edin.')
    renderer.setPixelRatio(Math.min(window.devicePixelRatio,1.6))
    renderer.toneMapping=T.ACESFilmicToneMapping
    renderer.toneMappingExposure=1.15
    scene.background=new T.Color('#c7d4da')
    if(!props.iso)scene.fog=new T.FogExp2('#c7d4da',.013)
    const env=new RoomEnvironment(),pmrem=new T.PMREMGenerator(renderer)
    const reflections=pmrem.fromScene(env,.04)
    scene.environment=reflections.texture;scene.environmentIntensity=.58
    env.dispose();pmrem.dispose()
    const hall=buildHall(scene,props)
    hall.roof.visible=!props.iso
    scene.add(new T.HemisphereLight(0xfffbef,0xaab5c2,1.55))
    const sun=new T.DirectionalLight(0xfff3d9,2.3)
    sun.position.set(w*.5-24,42,d*.5+18);sun.target.position.set(w*.5,0,d*.5)
    scene.add(sun,sun.target)
    const radius=Math.hypot(w,d)*.55
    Object.assign(sun.shadow.camera,{left:-radius,right:radius,top:radius,bottom:-radius,far:radius*3+120})
    sun.shadow.camera.updateProjectionMatrix()
    sun.shadow.mapSize.set(2048,2048);sun.shadow.normalBias=.018;sun.castShadow=true
    renderer.shadowMap.enabled=true;renderer.shadowMap.type=T.PCFSoftShadowMap
    renderer.shadowMap.autoUpdate=false;renderer.shadowMap.needsUpdate=true
    const ortho=new T.OrthographicCamera(-1,1,1,-1,.05,1000)
    const eye=new T.PerspectiveCamera(67,1,.045,1000)
    const camera=props.iso?ortho:eye
    const focus=hall.placed.find(m=>m.id===props.focus?.id)
    const first=focus||hall.placed.slice().sort((a,b)=>a.y-b.y||a.x-b.x)[0]
    const center=first?new T.Vector3((first.x+70*props.scale)/unit,1.4,(first.y+70*props.scale)/unit):new T.Vector3(w/2,1.4,d/2)
    const orbit=props.iso?new OrbitControls(ortho,el):null
    if(orbit){
      orbit.target.copy(focus?center:new T.Vector3(w/2,0,d/2))
      ortho.position.copy(orbit.target).add(new T.Vector3(1,1,1).multiplyScalar(radius*2))
      orbit.maxPolarAngle=Math.PI*.48;orbit.minZoom=.4;orbit.maxZoom=80;orbit.update()
    }else{
      const direction=(first?.rotation||0)*Math.PI/180
      const dx=-3.6*Math.cos(direction)-3.4*Math.sin(direction)
      const dz=-3.6*Math.sin(direction)+3.4*Math.cos(direction)
      const candidates=[[dx,dz],[-dx,dz],[dx,-dz],[-dx,-dz],[0,4.6],[0,-4.6],[4.6,0],[-4.6,0]]
      const position=candidates.map(([x,z])=>new T.Vector3(center.x+x,1.68,center.z+z))
        .find(v=>v.x>.4&&v.z>.4&&v.x<w-.4&&v.z<d-.4&&hall.placed.every(m=>
          Math.hypot(v.x-(m.x+70*props.scale)/unit,v.z-(m.y+70*props.scale)/unit)>2*props.scale))
      eye.position.copy(position??new T.Vector3(.6,1.68,.6))
      eye.rotation.order='YXZ';eye.lookAt(center)
    }
    let frame=0,last=0,drag:number|undefined,x=0,y=0
    const keys=movement.current
    const labels=props.iso?document.createElement('div'):null
    if(labels){
      labels.className='pointer-events-none absolute inset-0 overflow-hidden'
      el.append(labels)
    }
    const names=new Map(props.machines.map(m=>[m.id,m.name]))
    const tags=labels?hall.placed.map(m=>{
      const button=document.createElement('button')
      button.type='button'
      button.textContent=names.get(m.id)||''
      button.title=button.textContent
      button.onpointerdown=e=>e.stopPropagation()
      button.className='pointer-events-auto absolute left-0 top-0 max-w-[190px] truncate rounded-md border border-white/60 px-2 py-1 text-[11px] font-semibold leading-4 text-white shadow-md hover:brightness-125 focus-visible:ring-2 focus-visible:ring-sky-400'
      button.onclick=()=>latest.current.onSelect(m.id)
      labels.append(button)
      return {id:m.id,button,point:new T.Vector3((m.x+70*props.scale)/unit,2.65*props.scale,(m.y+70*props.scale)/unit)}
    }):[]
    const projected=new T.Vector3()
    function positionLabels(){
      if(!labels)return
      const w=el.clientWidth,h=el.clientHeight
      const taken=[{x:0,y:0,right:278,bottom:48},{x:w-165,y:h-62,right:w,bottom:h}]
      const priority=(id:string)=>id===latest.current.selectedId?2:id===focus?.id?1:0
      const measured=tags.map(tag=>({...tag,width:tag.button.offsetWidth,height:tag.button.offsetHeight}))
      measured.sort((a,b)=>priority(b.id)-priority(a.id))
      for(const {button,id,point,width,height} of measured){
        projected.copy(point).project(ortho)
        const x=Math.round((projected.x+1)*w/2-width/2)
        const y=Math.round((1-projected.y)*h/2-height-3)
        const right=x+width,bottom=y+height
        const hide=!button.textContent||x<2||y<2||right>w-2||bottom>h-2||
          taken.some(r=>x<r.right+4&&right>r.x-4&&y<r.bottom+3&&bottom>r.y-3)
        button.style.visibility=hide?'hidden':'visible'
        if(hide)continue
        taken.push({x,y,right,bottom})
        button.style.transform='translate('+x+'px,'+y+'px)'
        button.style.background=id===latest.current.selectedId?'#0369a1':'rgba(15,32,49,.92)'
      }
    }
    function render(time:number){
      frame=0
      if(!orbit&&keys.size){
        const distance=Math.min(.05,(time-last)/1000)*4
        const dx=Number(keys.has('right'))-Number(keys.has('left'))
        const dz=Number(keys.has('down'))-Number(keys.has('up'))
        const yaw=eye.rotation.y
        eye.position.x=T.MathUtils.clamp(eye.position.x+distance*(dx*Math.cos(yaw)+dz*Math.sin(yaw)),.4,w-.4)
        eye.position.z=T.MathUtils.clamp(eye.position.z+distance*(dz*Math.cos(yaw)-dx*Math.sin(yaw)),.4,d-.4)
        invalidate()
      }
      last=time;renderer.render(scene,camera)
      positionLabels()
    }
    function invalidate(){if(!frame)frame=requestAnimationFrame(render)}
    redraw.current=invalidate
    orbit?.addEventListener('change',invalidate)
    const resize=new ResizeObserver(()=>{
      const {clientWidth:a,clientHeight:b}=el
      if(!a||!b)return
      renderer.setSize(a,b)
      eye.aspect=a/b
      const extent=focus?6:Math.max((w+d)*.23,(w+d)*.375/eye.aspect)
      ortho.top=extent;ortho.bottom=-extent;ortho.right=extent*eye.aspect;ortho.left=-ortho.right
      camera.updateProjectionMatrix();invalidate()
    })
    resize.observe(el)
    const ray=new T.Raycaster()
    let tap: {id:number;x:number;y:number}|null=null
    canvas.addEventListener('pointerdown',e=>{
      tap=e.isPrimary&&e.button===0?{id:e.pointerId,x:e.clientX,y:e.clientY}:null
    })
    canvas.addEventListener('pointercancel',()=>{tap=null})
    canvas.addEventListener('pointermove',e=>{
      if(tap&&Math.hypot(e.clientX-tap.x,e.clientY-tap.y)>6)tap=null
    })
    canvas.addEventListener('pointerup',e=>{
      if(!tap||tap.id!==e.pointerId)return
      tap=null
      const rect=canvas.getBoundingClientRect()
      camera.updateMatrixWorld()
      scene.updateMatrixWorld()
      ray.setFromCamera(new T.Vector2((e.clientX-rect.left)*2/rect.width-1,1-(e.clientY-rect.top)*2/rect.height),camera)
      const hit=ray.intersectObjects(scene.children.filter(child=>child.visible),true)[0]
      latest.current.onSelect(hit?.object.userData.owners?.[hit.instanceId??-1]??null)
      canvas.focus()
    })
    if(!orbit){
      canvas.onpointerdown=e=>{drag=e.pointerId;x=e.clientX;y=e.clientY;canvas.setPointerCapture(drag);canvas.focus()}
      canvas.onlostpointercapture=()=>{drag=undefined}
      canvas.onpointermove=e=>{
        if(drag!==e.pointerId)return
        eye.rotation.y-=(e.clientX-x)*.005
        eye.rotation.x=T.MathUtils.clamp(eye.rotation.x-(e.clientY-y)*.005,-1.25,1.25)
        x=e.clientX;y=e.clientY;invalidate()
      }
      const map:Record<string,string>={ArrowUp:'up',ArrowDown:'down',ArrowLeft:'left',ArrowRight:'right',KeyW:'up',KeyS:'down',KeyA:'left',KeyD:'right'}
      canvas.onkeydown=e=>{if(map[e.code]){e.preventDefault();keys.add(map[e.code]);invalidate()}}
      canvas.onkeyup=e=>keys.delete(map[e.code])
      canvas.onblur=()=>keys.clear()
    }
    const stop=()=>keys.clear()
    window.addEventListener('blur',stop)
    el.parentElement!.addEventListener('pointerdown',invalidate)
    return ()=>{
      window.removeEventListener('blur',stop);el.parentElement?.removeEventListener('pointerdown',invalidate)
      keys.clear();resize.disconnect();cancelAnimationFrame(frame);orbit?.dispose()
      redraw.current=()=>{};labels?.remove()
      hall.dispose();reflections.dispose();sun.shadow.dispose();renderer.dispose();canvas.remove()
    }
  },[props.machines,props.layouts,props.zones,props.elements,props.scale,props.width,props.height,props.iso,props.focus,reset])
  return <section className="relative min-w-0 flex-1 overflow-hidden bg-slate-200">
    <div ref={host} className="absolute inset-0"/>
    <div className="absolute left-3 top-3 rounded-lg bg-slate-950/75 px-3 py-2 text-xs text-white pointer-events-none">
      {props.iso?'Sürükle: döndür · Tekerlek: yakınlaş':'Sürükle: etrafa bak · Oklar: hareket'}
    </div>
    <button className="absolute bottom-4 right-4 rounded-lg bg-white px-3 py-2 text-sm text-slate-900 shadow" onClick={()=>setReset(n=>n+1)}>Görünümü sıfırla</button>
    {!props.iso&&<div className="absolute bottom-4 left-3 grid grid-cols-3 gap-1">
      {['left','up','right','down'].map((dir,i)=><button key={dir} aria-label={['Sol','İleri','Sağ','Geri'][i]}
        className={'size-10 touch-none select-none rounded-lg bg-slate-950/75 text-white active:bg-sky-600 '+(i===3?'col-start-2':'')}
        onPointerDown={e=>{e.preventDefault();e.currentTarget.setPointerCapture(e.pointerId);movement.current.add(dir)}}
        onLostPointerCapture={()=>movement.current.delete(dir)}>{['←','↑','→','↓'][i]}</button>)}
    </div>}
  </section>
}
