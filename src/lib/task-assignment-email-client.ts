import { auth } from '@/lib/firebase/config';
import { toast } from '@/hooks/use-toast';
import type { User } from './data';
import { taskEmailWarning, type TaskEmailIssue } from './task-assignment-email';
import type { TaskMailScope, TaskMailPermit } from './task-delivery-permit';

export async function authorizeTaskDelivery(owner: Pick<User,'email'>, scope: Omit<TaskMailScope,'actorId'>): Promise<TaskMailPermit> {
  const user=auth.currentUser;
  if(!user||!hasTaskEmailSession(owner)) throw new Error('Mevcut e-posta oturumu doğrulanamadı.');
  const token=await user.getIdToken();if(auth.currentUser!==user||!hasTaskEmailSession(owner))throw new Error('Hesap değişti; görev henüz kaydedilmedi.');
  const response=await fetch('/api/tasks/delivery-permit',{method:'POST',cache:'no-store',headers:{'Content-Type':'application/json',Authorization:`Bearer ${token}`},body:JSON.stringify(scope),signal:AbortSignal.timeout(15000)});
  if(!(response.headers.get('content-type')||'').includes('application/json')) throw new Error('Görev henüz kaydedilmedi: gönderim servisine ulaşılamadı.');
  const value=await response.json();if(!response.ok)throw new Error(value.error||'Görev gönderim onayı alınamadı.');
  if(auth.currentUser!==user||!hasTaskEmailSession(owner))throw new Error('Hesap değişti; görev henüz kaydedilmedi.');
  if(!Number.isFinite(value.issuedAt)||!['development','production'].includes(value.environment)||!/^[a-f0-9]{64}$/.test(value.signature)||!Array.isArray(value.recipients)||value.recipients.some((person:any)=>!person||typeof person.id!=='string'||typeof person.email!=='string')||JSON.stringify(value.recipients.map((person:any)=>person.id).sort())!==JSON.stringify([...scope.recipientIds].sort()))throw new Error('Sunucu gönderim onayı geçersiz; görev henüz kaydedilmedi.');
  return value as TaskMailPermit;
}

export function hasTaskEmailSession(owner: Pick<User, 'email'>) {
  const email = auth.currentUser?.email;
  return !!email && email.toLowerCase() === owner.email?.toLowerCase();
}

export async function sendTaskAssignmentEmail(owner: Pick<User, 'email'>, taskId: string, assignmentId: string) {
  const user = auth.currentUser;
  if (!user || !hasTaskEmailSession(owner)) return;
  try {
    const token = await user.getIdToken();
    const response = await fetch('/api/tasks/assignment-email', {
      method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      body: JSON.stringify({ taskId, assignmentId }), keepalive: true, signal: AbortSignal.timeout(20000),
    });
    const result = await response.json();
    if (!response.ok) throw new Error(result.error || 'E-posta gönderilemedi.');
    // Opt-outs, duplicate addresses and local test restrictions are not errors.
    if (Array.isArray(result.issues) && result.issues.length) toast({ title: 'Görev kaydedildi · E-posta bilgisi', description: taskEmailWarning(result.issues as TaskEmailIssue[]) });
    else if (result.uncertain) toast({ title: 'Görev kaydedildi', description: 'Bazı gönderimlerin sonucu doğrulanamadı. Çift mesajı önlemek için otomatik tekrar gönderilmeyecek; gönderim kontrolü gerekli.' });
  } catch (error) {
    toast({ title: 'Görev kaydedildi · Gönderim durumu doğrulanamadı', description: 'Yeni gönderimler sunucu kuyruğunda izlenir. Görevi tekrar oluşturmayın. ' + (error instanceof Error ? error.message : '') });
  }
}
