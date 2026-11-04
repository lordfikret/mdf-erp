import { auth } from '@/lib/firebase/config';
import { toast } from '@/hooks/use-toast';
import type { User } from './data';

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
    if (result.skipped) toast({ title: 'Görev kaydedildi', description: 'Bazı alıcıların geçerli e-posta adresi veya görev görüntüleme yetkisi yok.' });
  } catch (error) {
    toast({ title: 'Görev kaydedildi, e-posta doğrulanamadı', description: error instanceof Error ? error.message : 'Görevi tekrar oluşturmanız gerekmez.' });
  }
}
