import 'server-only';
import { ai } from '@/ai/genkit';
type State={blocked:Map<string,{until:number;daily:boolean}>;active:Map<string,number>};
const shared=globalThis as typeof globalThis&{__medefAiBudget?:State};
const state=shared.__medefAiBudget||={blocked:new Map(),active:new Map()};
export class AiQuotaError extends Error {}
export function quotaDetails(error:unknown){
  const e=error as any;let text='';
  try{text=[e?.message,JSON.stringify(e?.errorDetails||[]),JSON.stringify(e?.details||[]),e?.cause?.message].filter(Boolean).join(' ');}catch{}
  const payment=e?.status===402||e?.code===402||/\b402\b|prepay(?:ment)? credits.*depleted|insufficient.*(?:credit|balance)|payment required/i.test(text);
  const quota=!payment&&(e?.status===429||e?.code===429||/\b429\b|RESOURCE_EXHAUSTED|quota/i.test(text));
  const daily=/PerDay|per.day|requests_per_day/i.test(text);
  const retry=/(?:retryDelay["\s:]+|retry in\s+)(\d+(?:\.\d+)?)s/i.exec(text);
  return {payment,quota,daily,retrySeconds:retry?Math.min(86400,Math.max(1,Number(retry[1]))):daily?3600:60};
}
export async function budgetedAi<T>(model:string,work:()=>Promise<T>):Promise<T>{
  const blocked=state.blocked.get(model),now=Date.now();
  if(blocked&&blocked.until>now)throw new AiQuotaError(`${model.includes('lite')?'Flash-Lite':'Yapay zekâ'} ${blocked.daily?'günlük kotası dolmuş':'istek sınırında'}. Gereksiz tekrar çağrısı durduruldu. Ücretli kullanım yeni açıldıysa etkinleşmesi sonrası yaklaşık bir dakika içinde yeniden deneyebilirsiniz.`);
  if((state.active.get(model)||0)>=2)throw new AiQuotaError('Yapay zekâ servisi iki isteği işliyor. Biraz sonra tekrar gönderin.');
  state.active.set(model,(state.active.get(model)||0)+1);
  try{return await work();}catch(error){const q=quotaDetails(error);if(q.payment){state.blocked.delete(model);throw new AiQuotaError('Google AI hesabında kullanılabilir ön ödemeli bakiye bulunmuyor. Yönetici AI Studio faturalandırma ekranından bakiye eklemeli; otomatik tekrar yapılmadı.');}if(q.quota){state.blocked.set(model,{until:Date.now()+Math.min(60,q.retrySeconds)*1000,daily:q.daily});throw new AiQuotaError(q.daily?'Yapay zekânın günlük kotası dolmuş. Ücretli kullanımın etkinleşmesi veya kotanın yenilenmesi gerekiyor; otomatik tekrar yapılmadı.':'Yapay zekâ istek sınırına ulaştı. Otomatik tekrar yapılmadı; biraz sonra yeniden deneyin.');}throw error;}
  finally{state.active.set(model,Math.max(0,(state.active.get(model)||1)-1));}
}
export const quotaAi=new Proxy(ai,{get(target,key){if(key==='generate')return(options:any)=>budgetedAi(String(options?.model||'default'),()=>target.generate(options));const value=Reflect.get(target,key,target);return typeof value==='function'?value.bind(target):value;}});
