import { collection, doc, getDoc, runTransaction } from 'firebase/firestore';
import { auth, db } from './firebase/config';
import { overtimeMailSettings, type OvertimeMailSettings, type OvertimeAutomaticMailStatus } from './overtime-mail';
export async function automaticOvertimeMailRequest(sourceId: string, send = false): Promise<OvertimeAutomaticMailStatus> {
  const user = auth.currentUser;
  if (!user?.email) throw new Error('E-posta işlemleri için mevcut e-posta hesabınızla oturum açık olmalı.');
  const token = await user.getIdToken();
  if (auth.currentUser !== user) throw new Error('Hesap değişti.');
  const response = await fetch(`/api/overtime/email/automatic${send ? '' : `?sourceId=${encodeURIComponent(sourceId)}`}`, {
    method: send ? 'POST' : 'GET', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
    ...(send ? { body: JSON.stringify({ sourceId }), keepalive: true } : {}), cache: 'no-store', signal: AbortSignal.timeout(60000),
  });
  const result = await response.json().catch(() => null);
  if (!response.ok || !result || typeof result.state !== 'string') throw new Error(result?.error || 'E-posta servisine ulaşılamadı. Mesai onayı korunuyor; gönderim durumunu yenileyin.');
  return result;
}
export async function loadOvertimeMailSettings() {
  return overtimeMailSettings((await getDoc(doc(db, 'settings', 'overtime-email'))).data());
}
export async function saveOvertimeMailSettings(actorId: string, value: OvertimeMailSettings) {
  const clean = overtimeMailSettings(value);
  await runTransaction(db, async tx => {
    const actor = await tx.get(doc(db, 'users', actorId));
    if (!actor.exists()) throw new Error('Kullanıcı bulunamadı.');
    const user = actor.data(), role = user.role === 'Admin' ? null : await tx.get(doc(db, 'roles', user.role));
    const permissions = { ...role?.data()?.permissions, ...user.customPermissions };
    if (user.role !== 'Admin' && (permissions.view_overtime !== true || permissions.manage_overtime_email !== true)) throw new Error('Mesai e-posta ayarlarını yönetme yetkiniz yok.');
    const target = doc(db, 'settings', 'overtime-email'), current = await tx.get(target);
    if ((current.data()?.revision || 0) !== clean.revision) throw new Error('E-posta ayarları değişti. Yenileyip tekrar deneyin.');
    const next = { ...clean, revision: clean.revision + 1, updatedBy: actorId, updatedAt: new Date().toISOString() };
    tx.set(target, next);
    tx.set(doc(collection(db, 'overtimeMailSettingsHistory')), { ...next, previous: current.exists() ? current.data() : null });
  });
}
export async function sendOvertimeMail(input: { operationId: string; month: string; settingsRevision: number; personId?: string; search?: string; department?: string }) {
  const user = auth.currentUser;
  if (!user?.email) throw new Error('Rapor göndermek için mevcut e-posta oturumu gerekli.');
  const response = await fetch('/api/overtime/email', { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${await user.getIdToken()}` }, body: JSON.stringify(input), signal: AbortSignal.timeout(60000) });
  const result = await response.json();
  if (!response.ok) throw new Error(result.error || 'Mesai raporu gönderilemedi.');
  return result as { state: string; localTest?: boolean };
}
