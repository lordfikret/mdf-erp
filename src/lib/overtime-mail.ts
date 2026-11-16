export type OvertimeMailSettings = { autoSend: boolean; to: string[]; cc: string[]; revision: number; updatedAt?: string; updatedBy?: string };
export const emptyOvertimeMail: OvertimeMailSettings = { autoSend: false, to: [], cc: [], revision: 0 };
export const OVERTIME_MAIL_URL = 'https://medeferp.com/mesailer';
export function overtimeApprovedNames(rows: ReadonlyArray<{ personId: string; name: string; decision: string }>) {
  const names = new Map<string, string>();
  for (const row of rows) {
    if (row.decision !== 'approved') continue;
    const name = row.name.replace(/\s+/g, ' ').trim();
    if (name && !names.has(row.personId)) names.set(row.personId, name);
  }
  return [...names.values()].map(name => `- ${name}`).join('\n');
}
export type OvertimeAutomaticMailStatus = {
  state: string;
  localTest?: boolean;
  updatedAt?: string;
  error?: string;
};
export function overtimeAutomaticMailLabel(state: string) {
  const labels: Record<string, string> = {
    loading: 'E-posta durumu kontrol ediliyor', preparing: 'E-posta hazırlanıyor',
    sending: 'E-posta gönderiliyor', busy: 'E-posta gönderimi devam ediyor',
    sent: 'E-posta gönderildi', failed: 'E-posta gönderilemedi', unknown: 'E-posta durumu doğrulanamadı',
    unconfirmed: 'E-posta gönderimi doğrulanamadı',
    not_started: 'Otomatik e-posta henüz gönderilmedi',
    disabled: 'Otomatik e-posta kapalı', not_final: 'Onay sürecinin tamamlanması bekleniyor',
    no_approved: 'Onaylı kayıt bulunmadığından e-posta gönderilmedi',
    skipped_local: 'Yerel test alıcısı tanımlı değil; e-posta gönderilmedi',
    no_recipients: 'Alıcı ve CC tanımlı değil; e-posta gönderilmedi',
  };
  return labels[state] || 'E-posta durumu doğrulanamadı';
}
export function overtimeMailAddresses(value: unknown): string[] {
  const entries = typeof value === 'string' ? value.split(/[;,\n]/).map(v => v.trim()).filter(Boolean) : value;
  if (!Array.isArray(entries) || entries.length > 30) throw new Error('En fazla 30 e-posta adresi girilebilir.');
  const addresses = entries.map(address => {
    if (typeof address !== 'string' || address.length > 254 || /[\u0000-\u0020<>]/.test(address) || !/^[^@,;]+@[^@,;]+\.[^@,;]+$/.test(address)) throw new Error('Geçerli bir e-posta adresi girin.');
    return address.toLowerCase();
  });
  return [...new Set(addresses)];
}
export function overtimeMailSettings(value: unknown): OvertimeMailSettings {
  const raw = value as Partial<OvertimeMailSettings> | null;
  const to = overtimeMailAddresses(raw?.to || []), cc = overtimeMailAddresses(raw?.cc || []).filter(address => !to.includes(address));
  if (to.length + cc.length > 30) throw new Error('Toplam en fazla 30 e-posta adresi girilebilir.');
  return { autoSend: raw?.autoSend === true, to, cc, revision: Number.isSafeInteger(raw?.revision) && Number(raw?.revision) >= 0 ? Number(raw?.revision) : 0 };
}
