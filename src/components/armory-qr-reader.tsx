'use client';

import { useEffect, useId, useRef, useState } from 'react';
import type { Html5Qrcode } from 'html5-qrcode';
import { Camera, ScanLine } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { catalogQrNumber } from '@/lib/armory-qr';

export function ArmoryQrReader({ onFound, onClose }: {onFound:(number:number)=>boolean; onClose:()=>void}) {
  const readerId = 'armory-reader-' + useId().replace(/[^a-zA-Z0-9_-]/g, '');
  const [running,setRunning] = useState(false), [ready,setReady] = useState(false), [error,setError] = useState('');
  const onResult=useRef(onFound);
  const previous=useRef(Promise.resolve());
  useEffect(()=>{onResult.current=onFound;},[onFound]);
  useEffect(()=>{
    if(!running) return;
    let disposed=false, accepted=false, reader:Html5Qrcode|undefined, last='';
    const stop=async()=>{
      if(reader?.isScanning) await reader.stop().catch(()=>{});
      try {reader?.clear();} catch {}
    };
    const start=(async()=>{
      try{
        await previous.current;
        if(disposed) return;
        const {Html5Qrcode,Html5QrcodeSupportedFormats}=await import('html5-qrcode');
        if(disposed) return;
        reader=new Html5Qrcode(readerId,{formatsToSupport:[Html5QrcodeSupportedFormats.QR_CODE],verbose:false});
        await reader.start({facingMode:'environment'},{fps:8,qrbox:(w,h)=>{
          const edge=Math.round(Math.min(w,h)*0.7); return {width:edge,height:edge};
        }},value=>{
          if(disposed||accepted||last===value) return;
          last=value;
          const number=catalogQrNumber(value,location.origin);
          if(number===null){setError('Bu QR kodu Silahlık listesine ait değil.');return;}
          if(!onResult.current(number)){setError('Bu kodla eşleşen kayıt bulunamadı.');return;}
          accepted=true;
        },()=>{});
        if(!disposed) setReady(true);
      }catch{
        if(!disposed){setRunning(false);setError('Kamera açılamadı. Safari kamera iznini kontrol edip tekrar deneyin.');}
      }
    })();
    const pause=()=>{if(document.hidden){setRunning(false);setReady(false);}};
    document.addEventListener('visibilitychange',pause);
    return ()=>{disposed=true; document.removeEventListener('visibilitychange',pause); previous.current=start.then(stop);};
  },[running,readerId]);

  return <section aria-labelledby={readerId+'-title'} className="overflow-hidden rounded-2xl border bg-card shadow-sm">
    <div className="flex items-center justify-between gap-3 border-b p-4 sm:px-5">
      <div><h2 id={readerId+'-title'} className="font-semibold">QR ile kayıt aç</h2><p className="text-xs text-muted-foreground">Kodu kamera çerçevesine hizala.</p></div>
      <Button variant="outline" size="sm" onClick={onClose}>Kapat</Button>
    </div>
    <div className="mx-auto max-w-md space-y-3 p-4">
      <div className={'relative overflow-hidden rounded-xl border '+(ready?'bg-black':'bg-primary/5 text-muted-foreground')}>
        <div id={readerId} className={running?'min-h-28':'hidden'}/>
        {!ready&&<div className="grid min-h-28 place-items-center content-center gap-2 p-4 text-sm"><ScanLine aria-hidden className="size-9 text-primary"/>{running?'Kamera başlatılıyor…':'Kamera kapalı'}</div>}
      </div>
      {error&&<p role="alert" className="text-sm text-destructive">{error}</p>}
      {!running ? <Button className="w-full" onClick={()=>{
        if(!window.isSecureContext||!navigator.mediaDevices?.getUserMedia){setError('Kamera için HTTPS veya aynı cihazdaki localhost gerekir.');return;}
        setError('');setReady(false);setRunning(true);
      }}><Camera className="mr-2 size-4"/>Kamerayı aç</Button> : <Button className="w-full" variant="outline" onClick={()=>{setRunning(false);setReady(false);}}>Kamerayı durdur</Button>}
    </div>
  </section>;
}
