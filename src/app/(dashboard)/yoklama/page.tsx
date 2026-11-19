"use client";

import * as React from 'react';
import { RefreshCw, Search, Check, Loader2, Users, Trash2, UserRoundPlus, ClipboardCheck, X, AlertCircle, Download } from 'lucide-react';
import { useStore } from '@/lib/store';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { listOvertimePersonnel } from '@/lib/overtime-repository';
import { overtimeToday } from '@/lib/overtime';
import { overtimeNameKey, selectableOvertimePersonnel } from '@/lib/overtime-personnel';
import { attendanceStatuses, attendanceShiftLabels, attendanceWasLate, attendanceWasPresent, compareAttendanceNames, readAttendanceShifts, summarizeAttendance, type AttendanceRecord, type AttendanceShift, type AttendanceStatus } from '@/lib/attendance';
import { listAttendance, saveAttendance } from '@/lib/attendance-repository';
import { loadAttendanceRoster, saveAttendanceRoster, purgeAttendancePerson } from '@/lib/attendance-roster-repository';
import type { AttendancePerson, AttendanceRoster } from '@/lib/attendance-roster';

const colors: Record<AttendanceStatus | '', string> = {
  '': 'bg-card', present: 'bg-emerald-50 dark:bg-emerald-950',
  leave: 'bg-blue-50 dark:bg-blue-950', sick: 'bg-rose-50 dark:bg-rose-950',
  late: 'bg-amber-50 dark:bg-amber-950',
};
const shiftsInOrder = Object.keys(attendanceShiftLabels) as AttendanceShift[];
const statusButtons = ['leave', 'sick'] as const;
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
  const [shifts, setShifts] = React.useState(() => readAttendanceShifts(initial?.shifts));
  const [late, setLate] = React.useState(() => attendanceWasLate(initial));
  const [saved, setSaved] = React.useState(initial);
  const [saving, setSaving] = React.useState(false), [error, setError] = React.useState('');
  const lock = React.useRef(false), mounted = React.useRef(true);
  const previousShifts = readAttendanceShifts(saved?.shifts);
  const shiftChanged = shifts.morning !== previousShifts.morning || shifts.evening !== previousShifts.evening;
  const marksChanged = shiftChanged || late !== attendanceWasLate(saved);
  const dirty = status !== (saved?.status || '') || note.trim() !== (saved?.note || '') || marksChanged;
  React.useEffect(() => { mounted.current = true; return () => { mounted.current = false; }; }, []);
  React.useEffect(() => { onDirty(person.id, dirty); }, [dirty, onDirty, person.id]);
  React.useEffect(() => () => onDirty(person.id, false), [person.id, onDirty]);
  const persist = React.useCallback(async () => {
    if (!dirty || lock.current || !editable) return;
    lock.current = true; setSaving(true); onSaving(person.id, true);
    try {
      const result = await saveAttendance(actorId, { date, personId: person.id, status, note, shifts, late, revision: saved?.revision || 0 });
      if (mounted.current) { setSaved(result); onSaved(result); setError(''); }
    } catch (cause) { if (mounted.current) setError(cause instanceof Error ? cause.message : 'Kaydedilemedi.'); }
    finally { lock.current = false; onSaving(person.id, false); if (mounted.current) setSaving(false); }
  }, [dirty, editable, actorId, date, person.id, status, note, shifts, late, saved?.revision, onSaved, onSaving]);
  React.useEffect(() => {
    if (!dirty || error || saving) return;
    const timer = setTimeout(() => void persist(), status !== (saved?.status || '') || marksChanged ? 0 : 650);
    return () => clearTimeout(timer);
  }, [dirty, error, saving, persist, status, saved?.status, marksChanged]);
  const arrived = attendanceWasPresent({ status, shifts, late });
  const tone = colors[status === 'sick' || status === 'leave' ? status : arrived ? 'present' : late ? 'late' : ''];
  const feedback = saving ? 'Kaydediliyor' : error || (dirty ? 'Kaydedilmeyi bekliyor' : saved ? `Kaydedildi · ${saved.updatedByName}` : 'İşaretlenmedi');
  return <tr className={`h-11 border-b last:border-b-0 transition-colors ${tone}`}>
    <th scope="row" className={`sticky left-0 z-10 border-r px-2 py-1 text-left ${tone}`}>
      <div className="flex min-w-0 items-center justify-between gap-1.5">
        <span className="truncate text-sm font-semibold" title={person.name}>{person.name}</span>
        <div className="flex shrink-0 gap-1">{onToggle && <Button type="button" variant="outline" size="icon" disabled={saving || dirty} onClick={onToggle}
          aria-label={`${person.name}: ${person.active ? 'yalnızca yoklama listesinden çıkar' : 'yoklama listesine geri ekle'}`}
          title={`${person.name} · ${person.active ? 'Yalnız yoklama listesinden çıkar; mesai listesi ve ERP hesabı korunur' : 'Yoklama listesine geri ekle'}`}
          className={`h-7 w-7 shrink-0 ${person.active ? 'border-red-300 bg-red-50 text-red-700 hover:border-red-400 hover:bg-red-100 hover:text-red-800 dark:border-red-800 dark:bg-red-950/40 dark:text-red-300' : 'border-emerald-300 bg-emerald-50 text-emerald-700 hover:bg-emerald-100 dark:border-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-300'}`}>
          {person.active ? <Trash2 className="h-3.5 w-3.5" /> : <UserRoundPlus className="h-3.5 w-3.5" />}
        </Button>}
        {onPurge && <Button type="button" variant="outline" size="icon" disabled={saving || dirty} onClick={onPurge} aria-label={`${person.name}: kalıcı sil`} title={`${person.name} · Kalıcı sil (yalnız geçmiş yoklama kaydı yoksa)`} className="h-7 w-7 border-red-300 bg-red-50 text-red-700 hover:bg-red-100 dark:border-red-800 dark:bg-red-950/40 dark:text-red-300"><Trash2 className="h-3.5 w-3.5" /></Button>}</div>
      </div>
    </th>
    <td className="truncate px-2 text-xs text-muted-foreground" title={person.department}>{person.department || '—'}</td>
    {shiftsInOrder.map(shift => <td key={shift} className="border-l px-1 text-center">
      <label className="relative mx-auto flex size-9 cursor-pointer items-center justify-center rounded-md hover:bg-muted/70 has-[:disabled]:cursor-default">
        <input type="checkbox" checked={shifts[shift]} disabled={!editable || saving} aria-label={`${person.name} · ${attendanceShiftLabels[shift]}`} className="peer sr-only"
          onChange={event => {
            const checked = event.currentTarget.checked;
            setError(''); setShifts(previous => ({ ...previous, [shift]: checked }));
            // After explicit shift selection, arrival follows the shift marks instead of a legacy status.
            if (status === 'present' || status === 'late') setStatus('');
          }} />
        <span className="flex size-5 items-center justify-center rounded border border-input bg-background text-transparent peer-checked:border-emerald-700 peer-checked:bg-emerald-700 peer-checked:text-white peer-focus-visible:ring-2 peer-focus-visible:ring-ring peer-focus-visible:ring-offset-2" aria-hidden="true"><Check className="size-3.5" /></span>
      </label>
    </td>)}
    <td className="border-l px-1 text-center">
      <label className="relative mx-auto flex size-9 cursor-pointer items-center justify-center rounded-md hover:bg-muted/70 has-[:disabled]:cursor-default">
        <input type="checkbox" checked={late} disabled={!editable || saving} aria-label={`${person.name} · Geç geldi`} className="peer sr-only"
          onChange={event => { setError(''); setLate(event.currentTarget.checked); }} />
        <span className="flex size-5 items-center justify-center rounded border border-input bg-background text-transparent peer-checked:border-amber-600 peer-checked:bg-amber-600 peer-checked:text-white peer-focus-visible:ring-2 peer-focus-visible:ring-ring peer-focus-visible:ring-offset-2" aria-hidden="true"><Check className="size-3.5" /></span>
      </label>
    </td>
    <td className="border-l px-2">
      <div className="flex items-center gap-1 whitespace-nowrap" role="group" aria-label={`${person.name} yoklama durumu`}>
        {statusButtons.map(key => <button key={key} type="button" disabled={!editable || saving} aria-pressed={status === key}
          className={`h-8 flex-1 rounded-md border px-1.5 text-xs font-medium focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-60 ${status === key ? 'border-primary bg-primary text-primary-foreground' : 'bg-background text-foreground hover:bg-muted'}`}
          onClick={() => { setError(''); setStatus(key); }}>{attendanceStatuses[key]}</button>)}
        <Button type="button" size="icon" variant="ghost" className="size-8 shrink-0" disabled={!editable || !status || saving} aria-label={`${person.name}: Yoklama işaretini temizle`} title="Yalnızca durum seçimini temizle; vardiya kutularına dokunma" onClick={() => { setError(''); setStatus(''); }}><X className="size-4" /></Button>
      </div>
    </td>
    <td className="px-2">
      <Input aria-label={`${person.name} açıklama`} placeholder="Not ekle" maxLength={1000} value={note} disabled={!editable || saving} onChange={e => { setError(''); setNote(e.target.value); }} className="h-8 bg-background text-xs" />
    </td>
    <td className="px-2">
      <div className="flex items-center gap-1 whitespace-nowrap text-xs text-muted-foreground" aria-live="polite" title={feedback}>
        <span className="sr-only">{feedback}</span>
        {saving ? <Loader2 className="size-4 animate-spin" aria-hidden="true" /> : error ? <AlertCircle className="size-4 shrink-0 text-destructive" aria-hidden="true" /> : dirty ? <span aria-hidden="true">Bekliyor</span> : saved ? <Check className="size-4 text-emerald-700 dark:text-emerald-300" aria-hidden="true" /> : <span aria-hidden="true">—</span>}
        {error && <button type="button" disabled={saving} onClick={() => void persist()} className="font-medium text-destructive underline">Tekrar Dene</button>}
      </div>
    </td>
  </tr>;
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
  const [reportBusy, setReportBusy] = React.useState(false), [reportError, setReportError] = React.useState('');
  const reportLock = React.useRef(false);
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
  const all = [...roster.values()].sort(compareAttendanceNames);
  const listed = all.filter(person => showRemoved ? !person.active : person.active);
  const departments = [...new Set(listed.map(person => person.department).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'tr'));
  const visible = listed.filter(person => (!department || person.department === department) && overtimeNameKey(`${person.name} ${person.department}`).includes(overtimeNameKey(search)));
  const counts = summarizeAttendance(visible.map(person => recordMap.get(person.id)));
  const safeChange = (change: () => void) => {
    if (dirtyRows.current.size) { alert('Kaydedilmemiş satırlar var. Önce kaydı tamamlayın; hata varsa Tekrar Dene veya Yenile ile kontrol edin.'); return; }
    change();
  };
  const loaded = ready && peopleReady;
  const downloadReport = async () => {
    if (!loaded || !visible.length || reportLock.current) return;
    if (dirtyRows.current.size || savingRows.current.size) {
      setReportError('PDF için önce devam eden yoklama kayıtlarının tamamlanmasını bekleyin.');
      return;
    }
    reportLock.current = true; setReportBusy(true); setReportError('');
    try {
      const { downloadAttendancePdf } = await import('@/lib/attendance-pdf');
      if (!mounted.current) return;
      await downloadAttendancePdf({ date, department, search, showRemoved, rows: visible.map(person => ({ ...person, record: recordMap.get(person.id) })) }, () => mounted.current);
    } catch (cause) {
      if (mounted.current) setReportError(cause instanceof Error ? cause.message : 'PDF hazırlanamadı.');
    } finally { reportLock.current = false; if (mounted.current) setReportBusy(false); }
  };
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
  return <div className="min-w-0 space-y-3 p-0">
    <header className="flex flex-wrap items-center justify-between gap-2 border-b bg-card px-3 py-3 sm:px-4"><h1 className="flex items-center gap-2 text-xl font-semibold tracking-tight"><ClipboardCheck className="size-5 text-primary" aria-hidden="true" />Yoklama</h1><div className="flex flex-wrap gap-2"><Button size="sm" disabled={!loaded || !visible.length || reportBusy} onClick={() => void downloadReport()}><Download className="mr-1.5 size-4" />{reportBusy ? 'Hazırlanıyor…' : 'PDF İndir'}</Button>{canManagePeople && <Button variant="outline" size="sm" aria-expanded={managePeople} onClick={() => setManagePeople(value => !value)}><Users className="mr-1.5 h-4 w-4" />Personel Yönetimi</Button>}<Button variant="outline" size="sm" disabled={rosterBusy} onClick={() => {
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
    <div className="grid grid-cols-2 items-end gap-2 px-3 sm:px-4 lg:grid-cols-[150px_190px_minmax(140px,1fr)_auto]">
      <label className="min-w-0 text-xs font-medium">Tarih<Input type="date" value={date} onChange={e => { if (e.target.value) safeChange(() => setDate(e.target.value)); }} className="mt-1 h-9 min-w-0 text-sm" /></label>
      <label className="min-w-0 text-xs font-medium">Birim<select className="mt-1 h-9 w-full rounded-md border bg-background px-2 text-sm" value={department} onChange={e => safeChange(() => setDepartment(e.target.value))}><option value="">Tüm birimler</option>{departments.map(value => <option key={value}>{value}</option>)}</select></label>
      <label className="min-w-0 text-xs font-medium">Personel ara<div className="relative mt-1"><Search className="pointer-events-none absolute left-2.5 top-2.5 size-4 text-muted-foreground" /><Input className="h-9 pl-8 text-sm" placeholder="Ad soyad" value={search} onChange={e => safeChange(() => setSearch(e.target.value))} /></div></label>
      <label className="flex min-h-9 items-center gap-1.5 text-xs font-medium"><input type="checkbox" className="size-4 shrink-0 accent-primary" checked={showRemoved} onChange={event => safeChange(() => { setShowRemoved(event.target.checked); setDepartment(''); })} />Çıkarılanları göster</label>
    </div>
    {error && <p role="alert" className="rounded-lg border border-destructive/30 bg-destructive/5 p-3 text-sm text-destructive">{error}</p>}
    {reportError && <p role="alert" className="mx-3 rounded-lg border border-destructive/30 bg-destructive/5 p-2 text-sm text-destructive">{reportError}</p>}
    {peopleReady && !rosterState && <p className="rounded-lg border p-3 text-sm">{canManagePeople ? 'Bağımsız listeyi başlatmak için Personel Yönetimi bölümünden mesai listesini bir kez kopyalayabilir veya personel ekleyebilirsiniz.' : 'Yoklama personel listesi henüz oluşturulmadı. Personel yönetimi yetkilisine başvurun.'}</p>}
    {loaded ? <>
      <div className="flex flex-wrap gap-1.5 px-3 sm:px-4" aria-label="Yoklama özeti">
        <span className="rounded-md border bg-card px-2 py-1 text-xs">Personel <b className="ml-1 tabular-nums">{visible.length}</b></span>
        {shiftsInOrder.map(shift => <span key={shift} className="rounded-md border bg-primary/5 px-2 py-1 text-xs">{attendanceShiftLabels[shift]} <b className="ml-1 tabular-nums">{counts[shift]}</b></span>)}
        <span className="rounded-md border bg-card px-2 py-1 text-xs">İşaretlenmedi <b className="ml-1 tabular-nums">{counts.unmarked}</b></span>
        {(Object.keys(attendanceStatuses) as AttendanceStatus[]).map(key => <span key={key} className={`rounded-md border px-2 py-1 text-xs ${colors[key]}`}>{attendanceStatuses[key]} <b className="ml-1 tabular-nums">{counts[key]}</b></span>)}
      </div>
      <p className="px-3 text-xs text-muted-foreground lg:hidden">Diğer sütunlar için tabloyu yana kaydırın.</p>
      <div className="min-w-0 max-w-full overflow-x-auto border-y focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring" tabIndex={0} role="region" aria-label="Personel yoklama tablosu">
        <table className="w-full min-w-[1050px] table-fixed border-separate border-spacing-0">
          <colgroup><col className="w-[124px] sm:w-[200px]" /><col className="w-[84px] sm:w-28" /><col className="w-[84px] sm:w-24" /><col className="w-[84px] sm:w-24" /><col className="w-[78px]" /><col className="w-[216px]" /><col /><col className="w-[104px]" /></colgroup>
          <thead className="bg-muted/65 text-xs text-muted-foreground"><tr className="h-10 whitespace-nowrap text-left [&>th]:border-b [&>th]:font-semibold">
            <th scope="col" className="sticky left-0 z-20 border-r bg-muted px-2">Ad Soyad</th><th scope="col" className="px-2">Birim</th>
            {shiftsInOrder.map(shift => <th key={shift} scope="col" className="border-l px-1 text-center tabular-nums">{attendanceShiftLabels[shift]}</th>)}
            <th scope="col" className="border-l px-1 text-center">Geç geldi</th>
            <th scope="col" className="border-l px-2">Durum</th><th scope="col" className="px-2">Açıklama</th><th scope="col" className="px-2">Kayıt</th>
          </tr></thead>
          <tbody key={`${date}-${reload}`} className="[&>tr:not(:last-child)>*]:border-b">{visible.map(person => <AttendanceRow key={person.id} person={person} initial={recordMap.get(person.id)} date={date} actorId={actorId} editable={editable && person.active && !rosterBusy} onSaved={onSaved} onDirty={onDirty} onSaving={onSaving} onToggle={canManagePeople && !rosterBusy ? () => {
        if (!confirm(`${person.name} ${person.active ? 'yalnızca yoklama listesinden çıkarılsın' : 'yoklama listesine geri eklensin'} mı? Geçmiş kayıtları korunur.`)) return;
        void updatePeople(() => [...people.filter(item => item.id !== person.id), { ...person, active: !person.active }]);
      } : undefined} onPurge={canManagePeople && canPurge && !person.active && !rosterBusy && people.some(item => item.id === person.id) ? () => {
        if (!confirm(`${person.name} yoklama personel listesinden KALICI olarak silinsin mi? Bu işlem geri alınamaz. Geçmiş yoklama kaydı varsa silinmez. Mesai listesi ve ERP hesabı etkilenmez.`)) return;
        void updatePeople(() => people, person.id);
      } : undefined} />)}</tbody>
        </table>
      </div>
      {!visible.length && <p className="p-4 text-center text-sm text-muted-foreground">Personel bulunamadı.</p>}
    </> : !error && <p className="py-8 text-center text-sm text-muted-foreground">Yoklama yükleniyor…</p>}
  </div>;
}
