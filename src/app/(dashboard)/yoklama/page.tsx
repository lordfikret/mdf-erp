"use client";

import * as React from 'react';
import { RefreshCw, Search, Check, Loader2, Users, Trash2, UserRoundPlus } from 'lucide-react';
import { useStore } from '@/lib/store';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { listOvertimePersonnel } from '@/lib/overtime-repository';
import { overtimeToday } from '@/lib/overtime';
import { compareOvertimePersonnel, overtimeNameKey, selectableOvertimePersonnel } from '@/lib/overtime-personnel';
import { attendanceStatuses, type AttendanceRecord, type AttendanceStatus } from '@/lib/attendance';
import { listAttendance, saveAttendance } from '@/lib/attendance-repository';
import { loadAttendanceRoster, saveAttendanceRoster, purgeAttendancePerson } from '@/lib/attendance-roster-repository';
import type { AttendancePerson, AttendanceRoster } from '@/lib/attendance-roster';

const colors: Record<AttendanceStatus | '', string> = {
  '': 'bg-background border-border', present: 'bg-emerald-50 border-emerald-200 dark:bg-emerald-950/30',
  leave: 'bg-blue-50 border-blue-200 dark:bg-blue-950/30', sick: 'bg-rose-50 border-rose-200 dark:bg-rose-950/30',
  late: 'bg-amber-50 border-amber-200 dark:bg-amber-950/30',
};
type Person = AttendancePerson;

function AttendanceRow({ person, initial, date, actorId, editable, onSaved, onDirty, onSaving, onToggle, onPurge }: {
  person: Person; initial?: AttendanceRecord; date: string; actorId: string; editable: boolean;
  onSaved: (record: AttendanceRecord) => void; onDirty: (id: string, dirty: boolean) => void;
  onSaving: (id: string, saving: boolean) => void;
  onToggle?: () => void;
  onPurge?: () => void;
}) {
  const [status, setStatus] = React.useState<AttendanceStatus | ''>(initial?.status || '');
  const [note, setNote] = React.useState(initial?.note || '');
  const [saved, setSaved] = React.useState(initial);
  const [saving, setSaving] = React.useState(false), [error, setError] = React.useState('');
  const lock = React.useRef(false), mounted = React.useRef(true);
  const dirty = status !== (saved?.status || '') || note.trim() !== (saved?.note || '');
  React.useEffect(() => { mounted.current = true; return () => { mounted.current = false; }; }, []);
  React.useEffect(() => { onDirty(person.id, dirty); }, [dirty, onDirty, person.id]);
  React.useEffect(() => () => onDirty(person.id, false), [person.id, onDirty]);
  const persist = React.useCallback(async () => {
    if (!dirty || lock.current || !editable) return;
    lock.current = true; setSaving(true); onSaving(person.id, true);
    try {
      const result = await saveAttendance(actorId, { date, personId: person.id, status, note, revision: saved?.revision || 0 });
      if (mounted.current) { setSaved(result); onSaved(result); setError(''); }
    } catch (cause) { if (mounted.current) setError(cause instanceof Error ? cause.message : 'Kaydedilemedi.'); }
    finally { lock.current = false; onSaving(person.id, false); if (mounted.current) setSaving(false); }
  }, [dirty, editable, actorId, date, person.id, status, note, saved?.revision, onSaved, onSaving]);
  React.useEffect(() => {
    if (!dirty || error || saving) return;
    const timer = setTimeout(() => void persist(), status !== (saved?.status || '') ? 0 : 650);
    return () => clearTimeout(timer);
  }, [dirty, error, saving, persist, status, saved?.status]);
  return <div className={`rounded-lg border px-3 py-2 transition-colors ${colors[status]}`}>
    <div className="grid gap-2 lg:grid-cols-[minmax(160px,1fr)_minmax(110px,.7fr)_minmax(340px,1.5fr)_minmax(160px,1fr)] lg:items-center">
      <div className="flex min-w-0 items-start justify-between gap-2">
        <div className="min-w-0"><p className="font-medium text-sm">{person.name}</p><p className="text-xs text-muted-foreground lg:hidden">{person.department || 'Birim belirtilmemiş'}</p></div>
        <div className="flex shrink-0 gap-1">{onToggle && <Button type="button" variant="outline" size="icon" disabled={saving || dirty} onClick={onToggle}
          aria-label={`${person.name}: ${person.active ? 'yalnızca yoklama listesinden çıkar' : 'yoklama listesine geri ekle'}`}
          title={`${person.name} · ${person.active ? 'Yalnız yoklama listesinden çıkar; mesai listesi ve ERP hesabı korunur' : 'Yoklama listesine geri ekle'}`}
          className={`h-7 w-7 shrink-0 ${person.active ? 'border-red-300 bg-red-50 text-red-700 hover:border-red-400 hover:bg-red-100 hover:text-red-800 dark:border-red-800 dark:bg-red-950/40 dark:text-red-300' : 'border-emerald-300 bg-emerald-50 text-emerald-700 hover:bg-emerald-100 dark:border-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-300'}`}>
          {person.active ? <Trash2 className="h-3.5 w-3.5" /> : <UserRoundPlus className="h-3.5 w-3.5" />}
        </Button>}
        {onPurge && <Button type="button" variant="outline" size="icon" disabled={saving || dirty} onClick={onPurge} aria-label={`${person.name}: kalıcı sil`} title={`${person.name} · Kalıcı sil (yalnız geçmiş yoklama kaydı yoksa)`} className="h-7 w-7 border-red-300 bg-red-50 text-red-700 hover:bg-red-100 dark:border-red-800 dark:bg-red-950/40 dark:text-red-300"><Trash2 className="h-3.5 w-3.5" /></Button>}</div>
      </div>
      <p className="hidden text-sm text-muted-foreground lg:block">{person.department || '—'}</p>
      <div className="grid grid-cols-4 gap-1" role="group" aria-label={`${person.name} yoklama durumu`}>
        {Object.entries(attendanceStatuses).map(([key, label]) => <button key={key} type="button" disabled={!editable || saving} aria-pressed={status === key}
          className={`min-h-10 rounded-md border px-1 text-xs font-medium disabled:opacity-60 ${status === key ? 'border-slate-700 bg-slate-800 text-white' : 'border-black/10 bg-white/70 text-slate-700'}`}
          onClick={() => { setError(''); setStatus(key as AttendanceStatus); }}>{label}</button>)}
      </div>
      <Input aria-label={`${person.name} açıklama`} placeholder="Açıklama" maxLength={1000} value={note} disabled={!editable || saving} onBlur={() => { if (!error) void persist(); }} onChange={e => { setError(''); setNote(e.target.value); }} className="h-9 bg-background/70 text-sm" />
    </div>
    <div className="mt-1 flex min-h-4 items-center gap-2 text-[11px] text-muted-foreground" aria-live="polite">
      {saving ? <><Loader2 className="h-3 w-3 animate-spin" />Kaydediliyor</> : error ? <span className="text-destructive">{error}</span> : dirty ? 'Kaydedilmeyi bekliyor' : saved ? <><Check className="h-3 w-3" />Kaydedildi · {saved.updatedByName}</> : 'İşaretlenmedi'}
      {error && <button type="button" disabled={saving} onClick={() => void persist()} className="font-medium underline">Tekrar Dene</button>}
      {editable && status && !saving && <button type="button" title={`${person.name} için yalnızca Geldi / İzinli / Raporlu / Geç Geldi seçimini temizler`} onClick={() => { setError(''); setStatus(''); }} className="ml-auto underline">Yoklama işaretini temizle</button>}
    </div>
  </div>;
}

export default function AttendancePage() {
  const { currentUser, hasPermission } = useStore();
  const canView = hasPermission('view_attendance');
  if (!currentUser || !canView) return <p className="p-6">Yoklamayı görüntüleme yetkiniz bulunmuyor.</p>;
  return <AttendanceWorkspace key={currentUser.id} actorId={currentUser.id} editable={hasPermission('manage_attendance')} canManagePeople={hasPermission('manage_attendance_personnel')} canPurge={hasPermission('purge_attendance_personnel')} />;
}

function AttendanceWorkspace({ actorId, editable, canManagePeople, canPurge }: { actorId: string; editable: boolean; canManagePeople: boolean; canPurge: boolean }) {
  const [date, setDate] = React.useState(overtimeToday), [search, setSearch] = React.useState(''), [department, setDepartment] = React.useState('');
  const [people, setPeople] = React.useState<Person[]>([]), [records, setRecords] = React.useState<AttendanceRecord[]>([]);
  const [peopleReady, setPeopleReady] = React.useState(false), [ready, setReady] = React.useState(false), [error, setError] = React.useState('');
  const [reload, setReload] = React.useState(0);
  const [rosterState, setRosterState] = React.useState<AttendanceRoster | null>(null), [managePeople, setManagePeople] = React.useState(false), [showRemoved, setShowRemoved] = React.useState(false);
  const [personName, setPersonName] = React.useState(''), [personDepartment, setPersonDepartment] = React.useState(''), [rosterBusy, setRosterBusy] = React.useState(false);
  const mounted = React.useRef(true);
  React.useEffect(() => { mounted.current = true; return () => { mounted.current = false; }; }, []);
  const dirtyRows = React.useRef(new Set<string>());
  const savingRows = React.useRef(new Set<string>());
  const onSaving = React.useCallback((id: string, saving: boolean) => { if (saving) savingRows.current.add(id); else savingRows.current.delete(id); }, []);
  const onDirty = React.useCallback((id: string, dirty: boolean) => { if (dirty) dirtyRows.current.add(id); else dirtyRows.current.delete(id); }, []);
  React.useEffect(() => {
    const handler = (e: BeforeUnloadEvent) => { if (dirtyRows.current.size) { e.preventDefault(); e.returnValue = ''; } };
    window.addEventListener('beforeunload', handler); return () => window.removeEventListener('beforeunload', handler);
  }, []);
  React.useEffect(() => {
    let active = true;
    setPeopleReady(false);
    loadAttendanceRoster().then(result => {
      if (!active) return;
      setRosterState(result); setPeople(result?.people || []); setPeopleReady(true);
    }).catch(cause => { if (active) setError(cause.message || 'Personeller yüklenemedi.'); });
    return () => { active = false; };
  }, [actorId, reload]);
  React.useEffect(() => {
    let active = true;
    setReady(false); setRecords([]); setError('');
    listAttendance(date).then(rows => { if (active) { setRecords(rows); setReady(true); } }).catch(cause => { if (active) setError(cause.message || 'Yoklama yüklenemedi.'); });
    return () => { active = false; };
  }, [date, reload]);
  const onSaved = React.useCallback((record: AttendanceRecord) => setRecords(old => [...old.filter(row => row.personId !== record.personId), record]), []);
  const recordMap = new Map(records.map(row => [row.personId, row]));
  const roster = new Map(people.map(person => [person.id, person]));
  for (const record of records) if (!roster.has(record.personId)) roster.set(record.personId, { id: record.personId, name: record.name, department: record.department, active: false });
  const all = [...roster.values()].sort(compareOvertimePersonnel);
  const listed = all.filter(person => showRemoved ? !person.active : person.active);
  const departments = [...new Set(listed.map(person => person.department).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'tr'));
  const visible = listed.filter(person => (!department || person.department === department) && overtimeNameKey(`${person.name} ${person.department}`).includes(overtimeNameKey(search)));
  const counts = visible.reduce((result, person) => { const status = recordMap.get(person.id)?.status || ''; result[status] = (result[status] || 0) + 1; return result; }, {} as Record<string, number>);
  const safeChange = (change: () => void) => {
    if (dirtyRows.current.size) { alert('Kaydedilmemiş satırlar var. Önce kaydı tamamlayın; hata varsa Tekrar Dene veya Yenile ile kontrol edin.'); return; }
    change();
  };
  const loaded = ready && peopleReady;
  const updatePeople = async (job: () => Promise<AttendancePerson[]> | AttendancePerson[], purgeId?: string) => {
    if (rosterBusy || !canManagePeople || !peopleReady) return;
    if (dirtyRows.current.size || savingRows.current.size) { alert('Önce yoklama kayıtlarının tamamlanmasını bekleyin.'); return; }
    setRosterBusy(true); setError('');
    try {
      const result = purgeId ? await purgeAttendancePerson(actorId, { people, revision: rosterState?.revision || 0 }, purgeId) : await saveAttendanceRoster(actorId, await job(), rosterState?.revision || 0);
      if (mounted.current) { setRosterState(result); setPeople(result.people); setPersonName(''); setPersonDepartment(''); }
    } catch (cause) { if (mounted.current) setError(cause instanceof Error ? cause.message : 'Personel listesi kaydedilemedi.'); }
    finally { if (mounted.current) setRosterBusy(false); }
  };
  return <div className="space-y-3 p-0">
    <header className="flex flex-wrap items-center justify-between gap-3"><h1 className="text-2xl font-semibold">Yoklama</h1><div className="flex flex-wrap gap-2">{canManagePeople && <Button variant="outline" size="sm" onClick={() => setManagePeople(value => !value)}><Users className="mr-2 h-4 w-4" />Personel Yönetimi</Button>}<Button variant="outline" size="sm" disabled={rosterBusy} onClick={() => {
      if (savingRows.current.size) { alert('Devam eden kayıt işleminin bitmesini bekleyin.'); return; }
      if (dirtyRows.current.size && !confirm('Kaydedilmemiş satırlar var. Yenileme bu değişiklikleri kaldırır. Devam edilsin mi?')) return;
      dirtyRows.current.clear(); setReload(value => value + 1);
    }}><RefreshCw className="mr-2 h-4 w-4" />Yenile</Button></div></header>
    {canManagePeople && managePeople && <section className="space-y-2 rounded-lg border p-3">
      <form className="flex flex-wrap items-end gap-2" onSubmit={event => { event.preventDefault(); void updatePeople(() => [...people, { id: `att-${crypto.randomUUID()}`, name: personName, department: personDepartment, active: true }]); }}>
        <label className="text-xs">Ad Soyad<Input required maxLength={150} value={personName} onChange={event => setPersonName(event.target.value)} disabled={rosterBusy} /></label>
        <label className="text-xs">Birim<Input maxLength={120} value={personDepartment} onChange={event => setPersonDepartment(event.target.value)} disabled={rosterBusy} /></label>
        <Button size="sm" disabled={rosterBusy || !peopleReady}>Personel Ekle</Button>
      </form>
      {!rosterState && <Button variant="outline" size="sm" disabled={rosterBusy || !peopleReady} onClick={() => {
        if (!confirm('Mesai personelleri bir kez yoklamaya kopyalansın mı? Sonraki ekleme ve çıkarmalar mesai listesini etkilemez.')) return;
        void updatePeople(async () => { const result = await listOvertimePersonnel(); if (result.capped) throw new Error('Personel listesi eksik; kopyalama yapılmadı.'); return selectableOvertimePersonnel(result.rows).map(person => ({ id: person.id, name: person.name, department: person.department || '', active: true })); });
      }}>Mesai Listesini Bir Kez Kopyala</Button>}
      <p className="text-xs text-muted-foreground">Bu listedeki değişiklikler mesai listesini ve ERP hesaplarını etkilemez.</p>
    </section>}
    <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={showRemoved} onChange={event => safeChange(() => { setShowRemoved(event.target.checked); setDepartment(''); })} />Çıkarılanları göster</label>
    <div className="grid gap-2 sm:grid-cols-[170px_220px_1fr]">
      <label className="text-xs font-medium">Tarih<Input type="date" value={date} onChange={e => { if (e.target.value) safeChange(() => setDate(e.target.value)); }} className="mt-1" /></label>
      <label className="text-xs font-medium">Birim<select className="mt-1 h-10 w-full rounded-md border bg-background px-3 text-sm" value={department} onChange={e => safeChange(() => setDepartment(e.target.value))}><option value="">Tüm birimler</option>{departments.map(value => <option key={value}>{value}</option>)}</select></label>
      <label className="text-xs font-medium">Personel ara<div className="relative mt-1"><Search className="absolute left-3 top-3 h-4 w-4 text-muted-foreground" /><Input className="pl-9" placeholder="Ad soyad" value={search} onChange={e => safeChange(() => setSearch(e.target.value))} /></div></label>
    </div>
    {error && <p role="alert" className="rounded-lg border border-destructive/30 bg-destructive/5 p-3 text-sm text-destructive">{error}</p>}
    {peopleReady && !rosterState && <p className="rounded-lg border p-3 text-sm">{canManagePeople ? 'Bağımsız listeyi başlatmak için Personel Yönetimi bölümünden mesai listesini bir kez kopyalayabilir veya personel ekleyebilirsiniz.' : 'Yoklama personel listesi henüz oluşturulmadı. Personel yönetimi yetkilisine başvurun.'}</p>}
    {loaded ? <>
      <div className="flex flex-wrap gap-2">{[['', 'İşaretlenmedi'], ...Object.entries(attendanceStatuses)].map(([key, label]) => <div key={key} className={`rounded-lg border px-3 py-2 text-sm ${colors[key as AttendanceStatus | '']}`}>{label} <b className="ml-2">{counts[key] || 0}</b></div>)}</div>
      <div className="hidden grid-cols-[minmax(160px,1fr)_minmax(110px,.7fr)_minmax(340px,1.5fr)_minmax(160px,1fr)] gap-2 px-3 text-xs font-semibold text-muted-foreground lg:grid"><span>Ad Soyad</span><span>Birim</span><span>Durum</span><span>Açıklama</span></div>
      <div key={`${date}-${reload}`} className="space-y-2">{visible.map(person => <AttendanceRow key={person.id} person={person} initial={recordMap.get(person.id)} date={date} actorId={actorId} editable={editable && person.active && !rosterBusy} onSaved={onSaved} onDirty={onDirty} onSaving={onSaving} onToggle={canManagePeople && !rosterBusy ? () => {
        if (!confirm(`${person.name} ${person.active ? 'yalnızca yoklama listesinden çıkarılsın' : 'yoklama listesine geri eklensin'} mı? Geçmiş kayıtları korunur.`)) return;
        void updatePeople(() => [...people.filter(item => item.id !== person.id), { ...person, active: !person.active }]);
      } : undefined} onPurge={canManagePeople && canPurge && !person.active && !rosterBusy && people.some(item => item.id === person.id) ? () => {
        if (!confirm(`${person.name} yoklama personel listesinden KALICI olarak silinsin mi? Bu işlem geri alınamaz. Geçmiş yoklama kaydı varsa silinmez. Mesai listesi ve ERP hesabı etkilenmez.`)) return;
        void updatePeople(() => people, person.id);
      } : undefined} />)}</div>
      {!visible.length && <p className="p-6 text-center text-sm text-muted-foreground">Personel bulunamadı.</p>}
      <footer className="text-sm text-muted-foreground">{visible.length} personel</footer>
    </> : !error && <p className="py-8 text-center text-sm text-muted-foreground">Yoklama yükleniyor…</p>}
  </div>;
}
