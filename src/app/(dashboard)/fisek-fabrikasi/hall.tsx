import { useId } from 'react'

// Decorative surfaces only. All positions, labels and hit areas belong to the editor.
export function HallSurface({ editing }: { editing: boolean }) {
  const id = useId().replace(/:/g, '')
  return <svg aria-hidden className="pointer-events-none absolute inset-0 h-full w-full" width="100%" height="100%">
    <defs>
      <filter id={id+'grain'}><feTurbulence type="fractalNoise" baseFrequency=".48" numOctaves="3" stitchTiles="stitch"/></filter>
      <pattern id={id+'slab'} patternUnits="userSpaceOnUse" width="240" height="240">
        <rect width="240" height="240" fill="#b9c3c6"/>
        <rect width="240" height="240" filter={'url(#'+id+'grain)'} opacity=".21"/>
        <path d="M0 0H240M0 0V240" stroke="#647578" strokeWidth="2" opacity=".55"/>
        <path d="M1 1H240M1 1V240" stroke="#fff" opacity=".55"/>
      </pattern>
      <pattern id={id+'light'} patternUnits="userSpaceOnUse" width="720" height="720" patternTransform="skewX(-24)">
        {[0,1,2,3].map(n=><rect key={n} x={n*69} width="62" height="720" fill="white" opacity=".14"/>)}
      </pattern>
      <pattern id={id+'wall'} width="240" height="36" patternUnits="userSpaceOnUse">
        <rect width="240" height="36" fill="#475763"/>
        <rect x="14" y="5" width="212" height="21" fill="#d5ecf2" stroke="#243641" strokeWidth="3"/>
        <path d="M15 14H226 M48 4V26 M84 4V26 M120 4V26 M156 4V26 M192 4V26" stroke="#768d98" strokeWidth="2"/>
        <path d="M0 0H10V36H0Z" fill="#82939b"/><path d="M0 33H240" stroke="#26343e" strokeWidth="6"/>
      </pattern>
      <pattern id={id+'grid'} width="20" height="20" patternUnits="userSpaceOnUse"><path d="M0 0H20M0 0V20" stroke="#175e84" opacity=".45"/></pattern>
    </defs>
    <rect width="100%" height="100%" fill={'url(#'+id+'slab)'}/>
    <rect width="100%" height="100%" fill={'url(#'+id+'light)'}/>
    <rect width="100%" height="36" fill={'url(#'+id+'wall)'}/>
    <rect y="36" width="100%" height="12" fill="#23343f" opacity=".16"/>
    {editing && <rect width="100%" height="100%" fill={'url(#'+id+'grid)'}/>}
  </svg>
}

export function MachineShell({accent,rotation,signal,selected}:{accent:string;rotation:number;signal:string;selected:boolean}) {
  const id = useId().replace(/:/g, '')
  const face='url(#'+id+'steel)', glass='url(#'+id+'glass)'
  const angle=((rotation%360)+360)%360
  return <svg aria-hidden viewBox="0 0 140 132" className="pointer-events-none h-full w-full overflow-visible">
    <defs>
      <linearGradient id={id+'steel'} x2=".8" y2="1"><stop stopColor="#fff"/><stop offset=".48" stopColor="#dae2e5"/><stop offset="1" stopColor="#8c9da7"/></linearGradient>
      <linearGradient id={id+'glass'} x2=".9" y2="1"><stop stopColor="#172c3c"/><stop offset=".55" stopColor="#51727f"/><stop offset=".56" stopColor="#355462"/><stop offset="1" stopColor="#192c39"/></linearGradient>
    </defs>
    <path d="M4 94L57 64 144 95 81 130Z" fill="#172737" opacity=".38" style={{filter:'blur(4px)'}}/>
    <g transform={angle===90||angle===270?'translate(140 0) scale(-1 1)':undefined} strokeLinejoin="round">
      <path d="M4 89L56 61 136 91 82 125Z" fill={selected?'#38bdf8':'#7b898a'} stroke={selected?'#0284c7':'#fbe294'} strokeWidth="2"/>
      <path d="M12 82L81 110 127 84V94L81 119 12 91Z" fill="#233341"/>
      <g transform="matrix(1 .4 0 1 12 33)">
        <rect width="69" height="51" fill={face} stroke="#75838b"/>
        <path d="M0 4H69V10H0Z" fill={accent}/>
        {[5,30].map(x=><g key={x}>
          <rect x={x} y="14" width="23" height="32" fill={face} stroke="#85949e"/>
          <rect x={x+2} y="16" width="19" height="20" rx="1" fill={glass} stroke="#354753" strokeWidth="1.5"/>
          <path d={`M${x+4} 18h14`} stroke="#bdddea" opacity=".65"/>
          <rect x={x+17} y="39" width="4" height="2" fill="#364b5b"/>
        </g>)}
        <rect x="56" y="14" width="11" height="25" rx="1" fill="#344858"/>
        <rect x="58" y="17" width="7" height="7" fill="#82d8ed"/>
        <circle cx="61" cy="33" r="2" fill="#e69f41"/>
      </g>
      <path d="M81 60.6L127 35V86L81 111.6Z" fill="#768793" stroke="#566974"/>
      <g transform="matrix(1 -.557 0 1 81 61)">
        <rect x="4" y="5" width="38" height="41" fill="#899ba5" stroke="#556874"/>
        {Array.from({length:6},(_,n)=><path key={n} d={`M10 ${11+n*3}h25`} stroke="#40515c" strokeWidth="1.6"/>)}
        <rect x="9" y="34" width="13" height="6" fill="#c6d1d6"/>
      </g>
      <path d="M12 33L58 7 127 35 81 61Z" fill={face} stroke="#fcfeff"/>
      <path d="M22 33L59 12 116 35 80 55Z" fill="#bcc9cf" stroke="#8c9ba3"/>
      <path d="M35 32L59 18 93 32 69 46Z" fill="#e8edef" stroke="#8a99a3"/>
      {[0,1,2,3,4].map(n=><path key={n} d={`M${45+n*5} ${31+n*2}l14 -8`} stroke="#7b8c96" strokeWidth="2"/>)}
      <g transform={angle>=180?'translate(38 32)':'translate(101 39)'}>
        <ellipse rx="6" ry="3" fill="#435665"/><path d="M0 0V-14" stroke="#40505e" strokeWidth="3"/>
        <rect x="-4" y="-25" width="8" height="12" rx="2" fill={signal} stroke="#334155"/>
        <path d="M-2 -23V-16" stroke="#fff" opacity=".7"/>
      </g>
    </g>
  </svg>
}
