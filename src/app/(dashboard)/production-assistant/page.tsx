'use client';

import * as React from 'react';
import { Bot, Send, Loader2, Plus, Download, BarChart3, RefreshCw } from 'lucide-react';
import { BarChart, Bar, LineChart, Line, PieChart, Pie, Cell, XAxis, YAxis, Tooltip, ResponsiveContainer, CartesianGrid, Legend } from 'recharts';
import { useStore } from '@/lib/store';
import { auth } from '@/lib/firebase/config';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import { assistantRate, type AssistantReport, type AssistantMessage } from '@/lib/production-assistant';
import { askProductionAssistant, fetchAssistant, explainAssistant } from './actions';

type Message = AssistantMessage & { id: string; report?: AssistantReport; question?: string; failed?: boolean };
const number = (value: number) => value.toLocaleString('tr-TR', { maximumFractionDigits: 2 });
const examples = ['Kovan Pres bir aylık üretim adetlerini ver', '9mm paketleme geçen ay B kalite ve hurda oranları nasıl?', 'Optik makinelerinin bu ayki ikincil üretimini karşılaştır'];

function ReportDetails({ report, canExport }: { report: AssistantReport; canExport: boolean }) {
  const [exporting, setExporting] = React.useState(false);
  const [exportError, setExportError] = React.useState('');
  const exportReport = async () => {
    if (!canExport || exporting) return;
    setExporting(true); setExportError('');
    try {
      const XLSX = await import('xlsx');
      const book = XLSX.utils.book_new();
      const rows = (groups: AssistantReport['byMachine']) => groups.map(row => ({ 'Ad': row.name, 'Bölüm': row.department || '', 'Üretim': row.production, 'Sağlam': row.good, 'Hurda': row.scrap, 'Hurda %': Number(assistantRate(row.scrap,row).toFixed(2)), 'B Kalite': row.bQuality, 'B Kalite %': Number(assistantRate(row.bQuality,row).toFixed(2)), 'İkincil Üretim': row.secondary, 'Kayıt': row.records }));
      XLSX.utils.book_append_sheet(book, XLSX.utils.json_to_sheet([{ Başlangıç: report.scope.from, Bitiş: report.scope.to, 'İş Emri': report.scope.workOrder, Makineler: report.machines.join(', '), Uyarılar: report.warnings.join(' ') }]), 'Kapsam');
      for (const [title, groups] of [['Toplam', [{ ...report.totals, name: report.warnings.length ? 'İşlem toplamı' : 'Toplam' }]], ['Makineler', report.byMachine], ['Bölümler', report.byDepartment], ['Günlük', report.daily]] as const) XLSX.utils.book_append_sheet(book, XLSX.utils.json_to_sheet(rows([...groups])), title);
      XLSX.writeFile(book, `Uretim-${report.scope.from}-${report.scope.to}.xlsx`);
    } catch { setExportError('Excel oluşturulamadı. Tekrar deneyin.'); }
    finally { setExporting(false); }
  };
  const quality = [{ name: 'Sağlam', value: report.totals.good, color: '#059669' }, { name: 'B Kalite', value: report.totals.bQuality, color: '#d97706' }, { name: 'Hurda', value: report.totals.scrap, color: '#dc2626' }].filter(item => item.value > 0);
  return <details className="mt-3 min-w-0 border-t pt-3">
    <summary className="cursor-pointer text-xs font-medium text-primary"><BarChart3 className="mr-1 inline h-4 w-4" />Tablo ve grafikler</summary>
    <div className="mt-4 min-w-0 space-y-4">
      {canExport && <Button size="sm" variant="outline" onClick={() => void exportReport()} disabled={exporting}><Download className="mr-2 h-4 w-4" />Excel</Button>}
      {exportError && <p role="alert" className="text-sm text-destructive">{exportError}</p>}
      {!!report.totals.records && <div className="grid min-w-0 gap-4 lg:grid-cols-2">
        <div className="min-w-0"><h3 className="mb-2 text-sm font-medium">Günlük Üretim</h3><div className="h-56"><ResponsiveContainer width="100%" height="100%"><LineChart data={report.daily} margin={{ right: 10 }}><CartesianGrid strokeDasharray="3 3" vertical={false} /><XAxis dataKey="name" tickFormatter={value => value.slice(5)} fontSize={10} /><YAxis width={55} fontSize={10} /><Tooltip formatter={value => number(Number(value))} /><Line dataKey="production" name="Üretim" stroke="#2563eb" dot={false} strokeWidth={2} /></LineChart></ResponsiveContainer></div></div>
        <div className="min-w-0"><h3 className="mb-2 text-sm font-medium">Kalite Dağılımı</h3><div className="h-56"><ResponsiveContainer width="100%" height="100%"><PieChart><Pie data={quality} dataKey="value" nameKey="name" innerRadius={45} outerRadius={70}>{quality.map(item => <Cell key={item.name} fill={item.color} />)}</Pie><Tooltip formatter={value => number(Number(value))} /><Legend /></PieChart></ResponsiveContainer></div></div>
        <div className="min-w-0 lg:col-span-2"><h3 className="mb-2 text-sm font-medium">Makine Karşılaştırması</h3><div className="h-56"><ResponsiveContainer width="100%" height="100%"><BarChart data={report.byMachine.slice(0,15)} margin={{ bottom: 25 }}><CartesianGrid strokeDasharray="3 3" vertical={false} /><XAxis dataKey="name" fontSize={10} angle={-15} textAnchor="end" /><YAxis width={55} fontSize={10} /><Tooltip formatter={value => number(Number(value))} /><Bar dataKey="production" name="Üretim" fill="#2563eb" radius={[4,4,0,0]} /></BarChart></ResponsiveContainer></div>{report.byMachine.length > 15 && <p className="text-xs text-muted-foreground">Grafikte ilk 15 makine; tablo ve Excel tüm makineleri içerir.</p>}</div>
      </div>}
      {[{ title: 'Makineler', rows: report.byMachine }, { title: 'Bölüm Toplamları', rows: report.byDepartment }].map(group => <div key={group.title} className="min-w-0"><h3 className="mb-2 text-sm font-medium">{group.title}</h3><div className="overflow-x-auto rounded-lg border"><table className="w-full text-xs tabular-nums"><thead className="bg-muted/50"><tr>{['Ad','Üretim','Sağlam','Hurda','Hurda %','B Kalite','B Kalite %','İkincil'].map(title => <th key={title} className="whitespace-nowrap px-3 py-2 text-right first:text-left">{title}</th>)}</tr></thead><tbody>{group.rows.map(row => <tr key={row.name} className="border-t"><th className="min-w-32 px-3 py-2 text-left font-medium">{row.name}</th>{[number(row.production), number(row.good), number(row.scrap), `%${assistantRate(row.scrap,row).toFixed(2)}`, number(row.bQuality), `%${assistantRate(row.bQuality,row).toFixed(2)}`, number(row.secondary)].map((value,index) => <td key={index} className="whitespace-nowrap px-3 py-2 text-right">{value}</td>)}</tr>)}</tbody></table></div></div>)}
    </div>
  </details>;
}

export default function ProductionAssistantPage() {
  const { hasPermission, currentUser } = useStore();
  const [question, setQuestion] = React.useState('');
  const [messages, setMessages] = React.useState<Message[]>([]);
  const [busy, setBusy] = React.useState(false);
  const [error, setError] = React.useState('');
  const lock = React.useRef(false);
  const end = React.useRef<HTMLDivElement>(null);
  const canAsk = hasPermission('ask_production_assistant');
  const canExport = hasPermission('export_production_assistant');
  React.useEffect(() => { if (messages.length) end.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' }); }, [messages.length]);
  const token = async () => {
    if (!auth.currentUser?.email || auth.currentUser.email.toLowerCase() !== currentUser?.email?.toLowerCase()) throw new Error('Mevcut e-posta hesabınızla oturum açık olmalı. Giriş yönteminiz değiştirilmez.');
    return auth.currentUser.getIdToken();
  };
  const send = async (text = question) => {
    if (!text.trim() || lock.current || !canAsk) return;
    lock.current = true; setBusy(true); setError('');
    const history: AssistantMessage[] = messages.filter(message => !message.failed).slice(-6).map(message => ({ role: message.role, text: message.text.slice(0,800) }));
    setMessages(current => [...current, { id: crypto.randomUUID(), role: 'user', text: text.trim() }]); setQuestion('');
    try {
      const previousReportId = [...messages].reverse().find(message => message.report)?.report?.id;
      const result = await askProductionAssistant(await token(), text.trim(), history, previousReportId);
      if (result.error || !result.data) throw new Error(result.error || 'Yanıt alınamadı.');
      setMessages(current => [...current, { id: crypto.randomUUID(), role: 'assistant', text: result.data!.reply, report: result.data!.report || undefined, question: text.trim() }]);
    } catch (cause) {
      const message = cause instanceof Error ? cause.message : 'Yanıt hazırlanamadı.';
      setError(message); setQuestion(text);
      setMessages(current => [...current, { id: crypto.randomUUID(), role: 'assistant', text: message, failed: true }]);
    } finally { lock.current = false; setBusy(false); }
  };
  const refresh = async (message: Message) => {
    if (!message.report || lock.current || !canAsk) return;
    lock.current = true; setBusy(true); setError('');
    try {
      const key = await token();
      const result = await fetchAssistant(key, message.report.scope, true);
      if (result.error || !result.data) throw new Error(result.error || 'Rapor yenilenemedi.');
      const fresh = result.data;
      const reply = fresh.totals.records ? await explainAssistant(key, fresh.id, message.question || '') : { data: 'Seçili dönemde eşleşen üretim kaydı bulunamadı.', error: null };
      if (reply.error || !reply.data) throw new Error(reply.error || 'Yanıt yenilenemedi.');
      setMessages(current => current.map(item => item.id === message.id ? { ...item, text: reply.data!, report: fresh } : item));
    } catch (cause) { setError(cause instanceof Error ? cause.message : 'Yenilenemedi.'); }
    finally { lock.current = false; setBusy(false); }
  };
  if (!hasPermission('view_production_assistant')) return <p className="p-6 text-sm text-muted-foreground">Bu sayfayı görüntüleme yetkiniz yok.</p>;

  return <div className="mx-auto flex min-h-[calc(100dvh-160px)] w-full max-w-5xl min-w-0 flex-col gap-5">
    <header className="flex items-center justify-between gap-3"><h1 className="flex items-center gap-2 text-xl font-bold"><Bot className="h-6 w-6 text-primary" />Üretim Asistanı</h1><Button variant="ghost" size="sm" disabled={busy} onClick={() => { setMessages([]); setError(''); setQuestion(''); }}><Plus className="mr-1 h-4 w-4" />Yeni sohbet</Button></header>
    {!messages.length && <div className="flex flex-1 flex-col items-center justify-center gap-5 py-12"><Bot className="h-12 w-12 text-primary/70" /><h2 className="text-lg font-medium">Üretimle ilgili ne öğrenmek istiyorsunuz?</h2><div className="grid w-full max-w-2xl gap-2 sm:grid-cols-3">{examples.map(example => <button key={example} onClick={() => void send(example)} disabled={busy || !canAsk} className="min-h-20 rounded-xl border bg-card p-4 text-left text-sm leading-6 transition-colors hover:bg-muted disabled:opacity-50">{example}</button>)}</div></div>}
    <div className="flex-1 space-y-5" role="log" aria-label="Üretim sohbeti" aria-live="polite">
      {messages.map(message => <article key={message.id} className={message.role === 'user' ? 'ml-auto max-w-[90%] rounded-2xl rounded-tr-sm bg-primary px-4 py-3 text-sm text-primary-foreground sm:max-w-[80%]' : 'min-w-0 rounded-2xl rounded-tl-sm border bg-card px-4 py-4 sm:px-5'}>
        {message.role === 'assistant' && <div className="mb-2 flex items-center gap-1.5 text-xs font-semibold text-muted-foreground"><Bot className="h-4 w-4" />Üretim Asistanı</div>}
        <p className={`whitespace-pre-wrap break-words text-sm leading-7 ${message.failed ? 'text-destructive' : ''}`}>{message.text}</p>
        {message.report && <>
          {message.report.warnings.map(warning => <p key={warning} className="mt-2 text-xs text-amber-700 dark:text-amber-400">{warning}</p>)}
          <div className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-muted-foreground"><span>{message.report.scope.from} — {message.report.scope.to} · {message.report.totals.records} kayıt{message.report.cached ? ' · Önbellekten' : ''}</span><span>{new Date(message.report.generatedAt).toLocaleTimeString('tr-TR', { timeZone: 'Asia/Famagusta', hour: '2-digit', minute: '2-digit' })}</span><button type="button" disabled={busy || !canAsk} onClick={() => void refresh(message)} className="inline-flex min-h-8 items-center gap-1 hover:text-foreground"><RefreshCw className="h-3 w-3" />Yenile</button></div>
          <ReportDetails report={message.report} canExport={canExport} />
        </>}
      </article>)}
      {busy && <div role="status" className="flex items-center gap-2 px-2 text-sm text-muted-foreground"><Loader2 className="h-4 w-4 animate-spin" />Üretim verilerini kontrol ediyorum…</div>}
      <div ref={end} />
    </div>
    <form onSubmit={event => { event.preventDefault(); void send(); }} className="sticky bottom-2 rounded-2xl border bg-background p-3 shadow-sm">
      <label htmlFor="production-chat-question" className="sr-only">Üretim sorunuz</label><div className="flex items-end gap-2"><Textarea id="production-chat-question" rows={2} maxLength={1000} value={question} onChange={event => setQuestion(event.target.value)} disabled={busy || !canAsk} placeholder="Örn. Kovan Pres 1 aylık üretim adetlerini ver" className="max-h-40 min-h-16 resize-none border-0 bg-transparent text-base shadow-none focus-visible:ring-0" onKeyDown={event => { if (event.key === 'Enter' && !event.shiftKey && !event.nativeEvent.isComposing && window.innerWidth >= 640) { event.preventDefault(); void send(); } }} /><Button type="submit" size="icon" disabled={busy || !canAsk || !question.trim()} className="h-11 w-11 shrink-0 rounded-xl" aria-label="Mesajı gönder">{busy ? <Loader2 className="h-5 w-5 animate-spin" /> : <Send className="h-5 w-5" />}</Button></div>
      <div className="flex justify-between px-2 pt-1 text-[10px] text-muted-foreground"><span>{!canAsk ? 'Soru sorma yetkiniz yok.' : 'Sohbet geçmişi kaydedilmez.'}</span><span>{question.length}/1.000</span></div>
    </form>
    {error && <p role="alert" className="text-xs text-destructive">{error}</p>}
  </div>;
}
