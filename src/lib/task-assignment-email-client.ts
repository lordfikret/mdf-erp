import { auth } from '@/lib/firebase/config';
import { toast } from '@/hooks/use-toast';
import type { User } from './data';
import { taskEmailWarning, type TaskEmailIssue } from './task-assignment-email';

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
