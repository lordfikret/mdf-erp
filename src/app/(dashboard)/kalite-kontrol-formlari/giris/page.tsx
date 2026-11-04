"use client";

import * as React from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { arrayRemove, arrayUnion, collection, deleteField, doc, getDocs, query, runTransaction, where } from 'firebase/firestore';
import { getDownloadURL, ref, uploadBytes } from 'firebase/storage';
import { compressQCUploadImage } from '@/lib/quality-control-image-upload';
import { ClipboardCheck, FileText, Loader2, Paperclip } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { QCAttachmentGallery } from '@/components/qc-attachment-gallery';
import { QualityControlGrid } from '@/components/quality-control-grid';
import { QCTemplateTree } from '@/components/qc-template-tree';
import { useToast } from '@/hooks/use-toast';
import { db, storage } from '@/lib/firebase/config';
import { type QCAttachment, type QCMeasurements, type QCRecord, type QCTemplate, QC_SHIFTS, QC_TIME_ZONE, compareQCTemplates, qcProductionContext, normalizeQCRecord, shiftQCDate, mergeMeasurements, normalizeMeasurementValue, normalizeTemplate, qcRecordId, recordStats, shiftHours } from '@/lib/quality-control';
import { autofillQCMeasurements } from '@/lib/quality-control-entry';
import { timedQCMeasurement } from '@/lib/quality-control-measurement-time';
import { expandQCChanges, mergeQCTemplateSnapshot, qcStateAfterChanges, undoQCAutofill } from '@/lib/quality-control-autosave';
import { useStore } from '@/lib/store';

const message = (error: unknown) => error instanceof Error ? error.message : 'Kayıt tamamlanamadı.';

export default function QualityControlDataEntry() {
  const { currentUser, hasPermission, dataLoaded, fetchUsers } = useStore();
  const { toast } = useToast();
  const router = useRouter();
  const [templates, setTemplates] = React.useState<QCTemplate[]>([]);
  const [templateId, setTemplateId] = React.useState('');
  const [initialContext] = React.useState(qcProductionContext);
  const [date, setDate] = React.useState(initialContext.date);
  const [shift, setShift] = React.useState(initialContext.shift);
  const [activeHour, setActiveHour] = React.useState('');
  const [measurements, setMeasurements] = React.useState<QCMeasurements>({});
  const [inspectors, setInspectors] = React.useState<Record<string, string>>({});
  const [notes, setNotes] = React.useState<Record<string, string>>({});
  const [attachments, setAttachments] = React.useState<QCAttachment[]>([]);
  const [attachmentNotes, setAttachmentNotes] = React.useState<Record<string, string>>({});
  const [autoFilled, setAutoFilled] = React.useState<NonNullable<QCRecord['autoFilled']>>({});
  const [recordId, setRecordId] = React.useState('');
  const [loading, setLoading] = React.useState(true);
  const [ready, setReady] = React.useState(false);
  const [saving, setSaving] = React.useState(false);
  const [dirty, setDirty] = React.useState(false);
  const [saveError, setSaveError] = React.useState('');
  const [uploading, setUploading] = React.useState(false);
  const [lastSaved, setLastSaved] = React.useState('');
  const pending = React.useRef<Record<string, unknown>>({});
  const timer = React.useRef<ReturnType<typeof setTimeout>>();
  const inFlight = React.useRef<Promise<void> | null>(null);
  const flushRef = React.useRef<() => Promise<void>>(async () => {});
  const active = templates.find(item => item.id === templateId) || null;
  const hours = React.useMemo(() => shiftHours(active, shift), [active, shift]);
  const stats = React.useMemo(() => active ? recordStats(active, hours, measurements) : null, [active, hours, measurements]);
  const canEnter = hasPermission('add_qc_record');
  const canAutofill = canEnter && hasPermission('use_qc_autofill');
  const editable = canEnter && ready && !loading;
  const userName = currentUser?.name || currentUser?.email || '';

  React.useEffect(() => { void fetchUsers(); }, [fetchUsers]);
  React.useEffect(() => { if (dataLoaded.users && !canEnter && !hasPermission('view_qc_records')) router.replace('/dashboard'); }, [dataLoaded.users, canEnter, hasPermission, router]);
  React.useEffect(() => {
    let cancelled = false;
    void getDocs(collection(db, 'qualityControlTemplates')).then(snapshot => {
      if (cancelled) return;
      const list = snapshot.docs.map(item => normalizeTemplate({ id: item.id, ...item.data() } as QCTemplate)).filter(item => item.isActive !== false).sort(compareQCTemplates);
      setTemplates(list);
      const params = new URLSearchParams(window.location.search);
      setTemplateId(list.find(item => item.id === params.get('templateId'))?.id || list[0]?.id || '');
      if (params.get('date')) setDate(params.get('date')!);
      if (QC_SHIFTS.some(item => item.value === params.get('shift'))) setShift(params.get('shift')!);
    }).catch(error => toast({ title: 'Şablonlar yüklenemedi', description: message(error), variant: 'destructive' })).finally(() => { if (!cancelled) setLoading(false); });
    return () => { cancelled = true; };
  }, [toast]);
  React.useEffect(() => {
    if (!active) return;
    let cancelled = false;
    setLoading(true); setReady(false);
    void getDocs(query(collection(db, 'qualityControlRecords'), where('templateId', '==', active.id), where('date', 'in', shift === 'Vardiya 3' ? [date, shiftQCDate(date, 1)] : [date]), where('shift', '==', shift))).then(snapshot => {
      if (cancelled) return;
      const saved = snapshot.docs.map(item => normalizeQCRecord({ ...item.data(), id: item.id } as QCRecord)).filter(item => item.date === date).sort((a, b) => (b.updatedAt || '').localeCompare(a.updatedAt || ''))[0];
      setMeasurements(mergeMeasurements(active, hours, saved?.measurements));
      setInspectors(saved?.inspectors || {}); setNotes(saved?.paramNotes || {}); setAttachments(saved?.attachments || []); setAttachmentNotes(saved?.attachmentNotes || {}); setAutoFilled(saved?.autoFilled || {});
      setRecordId(saved?.id || qcRecordId(active.id, date, shift)); setActiveHour(hours[0] || ''); setLastSaved(saved?.updatedAt || '');
      pending.current = {}; setDirty(false); setSaveError(''); setReady(true);
    }).catch(error => toast({ title: 'Form yüklenemedi', description: message(error), variant: 'destructive' })).finally(() => { if (!cancelled) setLoading(false); });
    return () => { cancelled = true; };
  }, [active, date, shift, hours, toast]);

  const flush = async (): Promise<void> => {
    if (inFlight.current) { await inFlight.current; if (Object.keys(pending.current).length) await flushRef.current(); return; }
    if (!active || !recordId || !Object.keys(pending.current).length) return;
    if (timer.current) clearTimeout(timer.current);
    const changes = pending.current; pending.current = {};
    const target = doc(db, 'qualityControlRecords', recordId);
    const { id: ignored, ...templateSnapshot } = active;
    setSaving(true); setSaveError('');
    const task = (async () => {
      try {
        await runTransaction(db, async transaction => {
          const existing = await transaction.get(target);
          const now = new Date().toISOString();
          const state = qcStateAfterChanges(active, hours, existing.data()?.measurements, changes);
          const metadata = { templateId: active.id, templateName: active.name, sheetName: active.process || active.name, templateSnapshot, date, dateBasis: 'production-day', shift, ...state, createdAt: existing.data()?.createdAt || now, createdBy: existing.data()?.createdBy || currentUser?.email || '', updatedAt: now, updatedBy: currentUser?.email || '', updatedByName: userName };
          // update keeps the queued dotted paths and field transforms intact.
          if (existing.exists()) transaction.update(target, { ...metadata, templateSnapshot: mergeQCTemplateSnapshot(existing.data()?.templateSnapshot, templateSnapshot), ...changes });
          else transaction.set(target, { ...metadata, ...expandQCChanges(changes) }, { merge: true });
        });
        setLastSaved(new Date().toISOString());
      } catch (error) {
        pending.current = { ...changes, ...pending.current };
        setSaveError(message(error));
        throw error;
      } finally {
        inFlight.current = null; setSaving(false); setDirty(!!Object.keys(pending.current).length);
      }
    })();
    inFlight.current = task;
    await task;
    if (Object.keys(pending.current).length) await flushRef.current();
  };
  flushRef.current = flush;
  const queue = (changes: Record<string, unknown>) => {
    pending.current = { ...pending.current, ...changes }; setDirty(true);
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => { void flushRef.current().catch(() => {}); }, 600);
  };
  React.useEffect(() => {
    const warn = (event: BeforeUnloadEvent) => { if (Object.keys(pending.current).length || inFlight.current) { event.preventDefault(); event.returnValue = ''; } };
    window.addEventListener('beforeunload', warn);
    return () => { window.removeEventListener('beforeunload', warn); if (timer.current) clearTimeout(timer.current); void flushRef.current().catch(() => {}); };
  }, []);
  const changeContext = async (change: () => void) => {
    if (loading || uploading) return;
    try { await flush(); setReady(false); change(); } catch { toast({ title: 'Önce kayıt tamamlanmalı', description: 'Değişiklikler kaydedilemedi. Form değiştirilmedi.', variant: 'destructive' }); }
  };
  const ensureInspector = (hour: string, changes: Record<string, unknown>) => {
    if (!inspectors[hour]?.trim()) { changes[`inspectors.${hour}`] = userName; setInspectors(previous => ({ ...previous, [hour]: userName })); }
  };
  const updateMeasurement = (hour: string, id: string, field: 'min' | 'max', value: string) => {
    if (!editable) return;
    const normalized = normalizeMeasurementValue(value);
    const recordedAt = normalized ? new Date().toISOString() : '';
    setMeasurements(previous => ({ ...previous, [hour]: { ...previous[hour], [id]: timedQCMeasurement(previous[hour]?.[id], field, normalized, userName, recordedAt) } }));
    const changes: Record<string, unknown> = { [`measurements.${hour}.${id}.${field}`]: normalized, [`measurements.${hour}.${id}.${field}RecordedAt`]: recordedAt };
    if (normalized) changes[`measurements.${hour}.${id}.inspector`] = userName;
    ensureInspector(hour, changes); queue(changes);
  };
  const masterChange = (hour: string, id: string, value: 'OK' | 'RED' | '') => {
    if (!editable) return;
    const recordedAt = value ? new Date().toISOString() : '';
    setMeasurements(previous => ({ ...previous, [hour]: { ...previous[hour], [id]: timedQCMeasurement(timedQCMeasurement(previous[hour]?.[id], 'min', value, userName, recordedAt), 'max', value, userName, recordedAt) } }));
    const changes: Record<string, unknown> = { [`measurements.${hour}.${id}.min`]: value, [`measurements.${hour}.${id}.max`]: value, [`measurements.${hour}.${id}.minRecordedAt`]: recordedAt, [`measurements.${hour}.${id}.maxRecordedAt`]: recordedAt };
    if (value) changes[`measurements.${hour}.${id}.inspector`] = userName;
    ensureInspector(hour, changes); queue(changes);
  };
  const autofill = (hour: string) => {
    if (!editable || !active || !canAutofill) return;
    const tracked = autoFilled[hour];
    const changes: Record<string, unknown> = {};
    let next = measurements;
    if (tracked) {
      const undone = undoQCAutofill(measurements, hour, tracked);
      next = undone.measurements; Object.assign(changes, undone.changes);
      setAutoFilled(previous => { const result = { ...previous }; delete result[hour]; return result; }); changes[`autoFilled.${hour}`] = deleteField();
    } else {
      next = autofillQCMeasurements(active, measurements, hour, userName).measurements;
      const recordedAt = new Date().toISOString();
      const history: NonNullable<QCRecord['autoFilled']>[string] = {};
      active.parameters.forEach(parameter => {
        const before = measurements[hour]?.[parameter.id] || { min: '', max: '' };
        const after = next[hour]?.[parameter.id];
        if (after && (after.min !== before.min || after.max !== before.max)) {
          for (const field of ['min', 'max'] as const) if (after[field] !== before[field]) {
            after[`${field}RecordedAt`] = after[field] ? recordedAt : '';
            changes[`measurements.${hour}.${parameter.id}.${field}RecordedAt`] = after[`${field}RecordedAt`];
          }
          history[parameter.id] = { previous: before, generated: after }; changes[`measurements.${hour}.${parameter.id}.min`] = after.min; changes[`measurements.${hour}.${parameter.id}.max`] = after.max; changes[`measurements.${hour}.${parameter.id}.inspector`] = after.inspector || userName;
        }
      });
      if (!Object.keys(history).length) return;
      setAutoFilled(previous => ({ ...previous, [hour]: history })); changes[`autoFilled.${hour}`] = history;
    }
    setMeasurements(next); ensureInspector(hour, changes); queue(changes);
  };
  const uploadImages = async (files: File[]) => {
    if (!editable || uploading) return;
    setUploading(true);
    try {
      await flush();
      for (const file of files) {
        if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type) || file.size > 10 * 1024 * 1024) throw new Error('JPG, PNG veya WEBP görsel seçin; dosya başına en fazla 10 MB.');
        const id = crypto.randomUUID();
        const storagePath = `quality-control/${recordId}/${id}`;
        const compressed = await compressQCUploadImage(file);
        await uploadBytes(ref(storage, storagePath), compressed, { contentType: compressed.type });
        const attachment: QCAttachment = { id, name: file.name, storagePath, url: await getDownloadURL(ref(storage, storagePath)), uploadedAt: new Date().toISOString(), uploadedBy: userName };
        queue({ attachments: arrayUnion(attachment) }); await flush();
        setAttachments(previous => [...previous, attachment]);
      }
    } catch (error) { toast({ title: 'Görsel eklenemedi', description: message(error), variant: 'destructive' }); }
    finally { setUploading(false); }
  };
  const removeAttachment = async (attachment: QCAttachment) => {
    if (!editable || uploading) return;
    try { await flush(); queue({ attachments: arrayRemove(attachment), [`attachmentNotes.${attachment.id}`]: deleteField() }); await flush(); setAttachments(previous => previous.filter(item => item.id !== attachment.id)); setAttachmentNotes(previous => { const next = { ...previous }; delete next[attachment.id]; return next; }); }
    catch (error) { toast({ title: 'Ek kaldırılamadı', description: message(error), variant: 'destructive' }); }
  };

  return <div className="min-w-0 space-y-4 pb-6"><div className="flex flex-wrap items-center justify-between gap-3"><h1 className="text-xl font-bold">Kalite Veri Girişi</h1><Button asChild variant="outline"><Link href="/kalite-kontrol-formlari/kayitlar"><FileText className="mr-2 h-4 w-4" />Form Kayıtları</Link></Button></div>{!templates.length ? <Card><CardContent className="p-8 text-center">{loading ? <Loader2 className="mx-auto animate-spin" /> : <><ClipboardCheck className="mx-auto" /><p>Aktif şablon bulunmuyor.</p></>}</CardContent></Card> : <><Card><CardContent className="space-y-4 p-3"><QCTemplateTree buttonMode templates={templates} selectedId={templateId} disabled={loading || saving || uploading} onSelect={template => { if (template.id !== templateId) void changeContext(() => setTemplateId(template.id)); }} /><div className="grid gap-3 sm:grid-cols-[180px_1fr]"><Input type="date" aria-label="Üretim tarihi" value={date} disabled={loading || saving || uploading} onChange={event => { if (event.target.value) void changeContext(() => setDate(event.target.value)); }} /><div className="grid grid-cols-3 gap-2">{QC_SHIFTS.map(item => <Button key={item.value} variant={shift === item.value ? 'default' : 'outline'} disabled={loading || saving || uploading} onClick={() => { if (item.value !== shift) void changeContext(() => setShift(item.value)); }} className="h-auto min-h-11 flex-col px-1"><span>{item.label}</span><span className="text-[10px]">{item.range}</span></Button>)}</div></div></CardContent></Card>{active && <Card className="min-w-0 overflow-hidden"><CardHeader className="p-3"><CardTitle className="text-sm">{active.name}</CardTitle><div role="status" className="text-xs text-muted-foreground">{saving ? 'Kaydediliyor…' : saveError ? 'Kayıt başarısız' : dirty ? 'Kaydediliyor…' : lastSaved ? `Kaydedildi · ${new Date(lastSaved).toLocaleTimeString('tr-TR', { timeZone: QC_TIME_ZONE })}` : 'Yeni form'} · {stats?.filled}/{stats?.expected} ölçüm</div>{saveError && <div className="text-sm text-destructive">{saveError}<Button size="sm" variant="outline" className="ml-2" onClick={() => { void flush().catch(() => {}); }}>Tekrar Dene</Button></div>}{loading && <Loader2 className="h-4 w-4 animate-spin" />}</CardHeader><QualityControlGrid template={active} hours={hours} measurements={measurements} inspectors={inspectors} notes={notes} activeHour={activeHour} disabled={!editable} canEnter={canEnter} canAutofill={canAutofill} autoFilledHours={Object.keys(autoFilled)} currentUserName={userName} onHourChange={setActiveHour} onMeasurementChange={updateMeasurement} onMasterChange={masterChange} onAssignInspector={hour => { if (editable) { const names = (inspectors[hour] || '').split(' / ').filter(Boolean); if (!names.includes(userName)) names.push(userName); const value = names.join(' / '); setInspectors(previous => ({ ...previous, [hour]: value })); queue({ [`inspectors.${hour}`]: value }); } }} onInspectorChange={(hour, value) => { setInspectors(previous => ({ ...previous, [hour]: value })); queue({ [`inspectors.${hour}`]: value }); }} onAutofillMeasurements={autofill} onNoteChange={(id, value) => { if (editable) { setNotes(previous => ({ ...previous, [id]: value })); queue({ [`paramNotes.${id}`]: value }); } }} /><CardContent className="space-y-3 p-3"><div className="flex items-center gap-3"><Paperclip className="h-4 w-4" /><label className="text-sm font-semibold" htmlFor="qc-images">Hata Görselleri</label><Input id="qc-images" type="file" multiple accept="image/jpeg,image/png,image/webp" disabled={!editable || uploading} onChange={event => { void uploadImages(Array.from(event.target.files || [])); event.target.value = ''; }} /></div>{uploading && <p className="text-sm">Görsel yükleniyor…</p>}<QCAttachmentGallery attachments={attachments} notes={attachmentNotes} editable={editable && !uploading} onNoteChange={(id, value) => { if (!editable || uploading) return; setAttachmentNotes(previous => ({ ...previous, [id]: value })); queue({ [`attachmentNotes.${id}`]: value }); }} onRemove={attachment => { void removeAttachment(attachment); }} /></CardContent></Card>}</>}</div>;
}
