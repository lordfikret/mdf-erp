"use client";
import * as React from 'react';
import { collection, doc } from 'firebase/firestore';
import { Mail, Plus, Trash2 } from 'lucide-react';
import { db } from '@/lib/firebase/config';
import { useStore } from '@/lib/store';
import { loadOvertimeMailSettings, saveOvertimeMailSettings, sendOvertimeMail } from '@/lib/overtime-mail-client';
import { emptyOvertimeMail, overtimeMailAddresses, type OvertimeMailSettings } from '@/lib/overtime-mail';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Switch } from '@/components/ui/switch';
import { useToast } from '@/hooks/use-toast';
type MailPanelProps = { mode: 'settings' } | { mode: 'send'; month: string; personId: string; search: string; department: string; ready: boolean };
export function OvertimeMailPanel(props: MailPanelProps) {
  const { currentUser, hasPermission } = useStore(), { toast } = useToast();
  const manage = props.mode === 'settings' && hasPermission('view_overtime') && hasPermission('manage_overtime_email');
  const send = props.mode === 'send' && hasPermission('view_overtime') && hasPermission('send_overtime_email');
  const [settings, setSettings] = React.useState<OvertimeMailSettings>(emptyOvertimeMail), [dirty, setDirty] = React.useState(false), [busy, setBusy] = React.useState(false), [loaded, setLoaded] = React.useState(false), [error, setError] = React.useState('');
  const [address, setAddress] = React.useState(''), [channel, setChannel] = React.useState<'to' | 'cc'>('to');
  const lock = React.useRef(false), operation = React.useRef({ scope: '', id: '' });
  React.useEffect(() => {
    let active = true; setLoaded(false); setDirty(false);
    if (!manage && !send) return;
    loadOvertimeMailSettings().then(value => { if (active) { setSettings(value); setLoaded(true); setError(''); } }).catch(() => { if (active) setError('E-posta ayarları alınamadı.'); });
    return () => { active = false; };
  }, [currentUser?.id, manage, send]);
  if (!manage && !send) return null;
  const perform = async (action: 'save' | 'send') => {
    if (!currentUser || lock.current) return;
    if ((action === 'save' && !manage) || (action === 'send' && (props.mode !== 'send' || !send || !props.ready))) return;
    if (action === 'send' && props.mode === 'send' && !window.confirm(`${props.month} onaylı mesai raporu kayıtlı Alıcı ve CC adreslerine gönderilsin mi?`)) return;
    lock.current = true; setBusy(true);
    try {
      if (action === 'save') { await saveOvertimeMailSettings(currentUser.id, settings); setSettings(await loadOvertimeMailSettings()); setDirty(false); toast({ title: 'Mesai e-posta ayarları kaydedildi' }); }
      else if (props.mode === 'send') {
        const { month, personId, search, department } = props;
        const scope = JSON.stringify([month, personId, search, department, settings.revision]);
        if (operation.current.scope !== scope || !operation.current.id) operation.current = { scope, id: doc(collection(db, 'overtimeMailDeliveries')).id };
        const result = await sendOvertimeMail({ operationId: operation.current.id, month, settingsRevision: settings.revision, personId: personId || undefined, search: search || undefined, department: department || undefined });
        if (result.state === 'unconfirmed' || result.state === 'sending') throw new Error('Gönderim sonucu kesinleşmedi. Çift e-posta olmaması için otomatik tekrarlanmadı; posta kutusunu kontrol edin.');
        if (result.state === 'busy') throw new Error('Aynı rapor hazırlanıyor. Biraz sonra tekrar kontrol edin.');
        toast({ title: result.state === 'no_recipients' ? 'Alıcı tanımlı değil; e-posta gönderilmedi' : result.state === 'skipped_local' ? 'Test alıcısı tanımlı değil; e-posta gönderilmedi' : result.localTest ? 'Test e-postası gönderildi' : 'Mesai raporu e-postayla gönderildi', ...(result.localTest ? { description: 'Yalnız izinli test adresine teslim edilir; CC adresine gönderilmez.' } : {}) });
      }
    } catch (e) { toast({ title: 'E-posta işlemi tamamlanamadı', description: (e as Error).message, variant: 'destructive' }); }
    finally { lock.current = false; setBusy(false); }
  };
  if (props.mode === 'send') return <>
    <Button size="sm" variant="outline" className="h-7 px-2 text-xs" disabled={busy || !loaded || (!settings.to.length && !settings.cc.length) || !props.ready} onClick={() => void perform('send')}><Mail className="mr-1 size-3.5" />E-posta Gönder</Button>
    {error && <p role="alert" className="text-xs text-destructive">{error}</p>}
  </>;
  return <section className="space-y-3 rounded-xl border bg-muted/15 p-3" aria-label="Mesai raporu e-posta ayarları"><h3 className="flex items-center gap-2 text-sm font-semibold"><Mail className="size-4" />Rapor e-postası</h3>{error && <p role="alert" className="text-sm text-destructive">{error}</p>}
    {manage && <label className="flex items-center justify-between gap-3 text-sm"><span>Onay tamamlandığında PDF raporu otomatik gönder<span className="block text-xs text-muted-foreground">Bekleyen satır kalmadığında, yalnızca onaylanan mesailer gönderilir.</span></span><Switch checked={settings.autoSend} disabled={!loaded || busy} onCheckedChange={autoSend => { setSettings(old => ({ ...old, autoSend })); setDirty(true); }} /></label>}
    <div className="grid gap-2 sm:grid-cols-2">{(['to', 'cc'] as const).map(key => <div key={key} className="space-y-1 rounded-lg border bg-background p-2"><h4 className="text-xs font-semibold">{key === 'to' ? 'Alıcı' : 'CC'}</h4>{settings[key].map(value => <div key={value} className="flex items-center gap-1 text-xs"><span className="min-w-0 flex-1 break-all">{value}</span>{manage && <Button type="button" size="icon" variant="ghost" className="size-7" aria-label={`${value} adresini kaldır`} disabled={busy} onClick={() => { setSettings(old => ({ ...old, [key]: old[key].filter(v => v !== value) })); setDirty(true); }}><Trash2 className="size-3" /></Button>}</div>)}{!settings[key].length && <span className="text-xs text-muted-foreground">Adres eklenmemiş</span>}</div>)}</div>
    {manage && <form className="flex flex-wrap gap-2" onSubmit={e => { e.preventDefault(); try { const [value] = overtimeMailAddresses([address.trim()]); if (settings.to.includes(value) || settings.cc.includes(value)) throw new Error('Bu adres zaten ekli.'); if (settings.to.length + settings.cc.length >= 30) throw new Error('En fazla 30 alıcı eklenebilir.'); setSettings(old => ({ ...old, [channel]: [...old[channel], value] })); setAddress(''); setDirty(true); } catch (error) { toast({ title: (error as Error).message, variant: 'destructive' }); } }}><Input className="min-w-36 flex-1" type="email" required placeholder="E-posta adresi" aria-label="E-posta adresi" value={address} disabled={busy || !loaded} onChange={e => setAddress(e.target.value)} /><select aria-label="Alıcı türü" className="rounded-md border bg-background px-2 text-sm" value={channel} onChange={e => setChannel(e.target.value as 'to' | 'cc')}><option value="to">Alıcı</option><option value="cc">CC</option></select><Button type="submit" size="sm" variant="outline" disabled={busy || !loaded}><Plus className="mr-1 size-4" />Adres ekle</Button></form>}
    {!settings.to.length && !settings.cc.length && <p className="text-xs text-muted-foreground">Alıcı ve CC boş bırakılabilir. Adres eklenene kadar rapor e-postası gönderilmez.</p>}
    <div className="flex flex-wrap gap-2"><Button size="sm" disabled={busy || !loaded || !dirty} onClick={() => void perform('save')}>Ayarları Kaydet</Button>{dirty && <span className="self-center text-xs text-amber-700">Kaydedilmemiş ayarlar</span>}</div>
  </section>;
}
