"use client";

import * as React from 'react';
import { collection, getDocs, limit, query, where } from 'firebase/firestore';
import { BarChart3, Loader2, Printer, RefreshCw } from 'lucide-react';
import { Bar, BarChart, CartesianGrid, Cell, Legend, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { db } from '@/lib/firebase/config';
import { useStore } from '@/lib/store';
import { type FillingLineConfiguration, type FillingLineRecord, type PackagingReportDetail } from '@/lib/filling-line';
import type { ProductionEntry } from '@/lib/data';
import { packagingQueryBounds, packagingReportSources, preparePackagingReport } from '@/lib/packaging-report-sources';
import { buildQualityWeeklyReport, currentWeeklyRange, shiftWeeklyDate, validateWeeklyDates, WEEKLY_REPORT_CACHE_MS, WEEKLY_REPORT_LIMIT, type QualityWeeklyReport } from '@/lib/quality-weekly-report';

const colors = ['#2563eb', '#8b5cf6', '#f59e0b', '#ef4444', '#14b8a6', '#ec4899', '#64748b', '#84cc16', '#06b6d4', '#a855f7'];
const number = (value: number) => value.toLocaleString('tr-TR');
const percent = (value: number) => `${value.toLocaleString('tr-TR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}%`;
const dateLabel = (date: string) => new Intl.DateTimeFormat('tr-TR', { day: '2-digit', month: '2-digit', year: 'numeric', timeZone: 'UTC' }).format(new Date(`${date}T12:00:00Z`));
const shortDate = (date: string) => dateLabel(date).slice(0, 5);
type LoadedReport = QualityWeeklyReport & { sourceId: string; sourceLabel: string; missingMirrors: number; quantityMismatches: number };

function Distribution({ title, rows, total }: { title: string; rows: PackagingReportDetail[]; total: number }) {
  const chartRows = rows.filter(row => row.quantity > 0);
  const sum = rows.reduce((sum, row) => sum + row.quantity, 0);
  return <Card className="weekly-block min-w-0 overflow-hidden">
    <CardHeader className="border-b py-3"><CardTitle className="text-base">{title}</CardTitle></CardHeader>
    <CardContent className="p-0">
      {chartRows.length ? <div className="h-64 p-3"><ResponsiveContainer width="100%" height="100%"><PieChart><Pie data={chartRows} dataKey="quantity" nameKey="label" innerRadius={48} outerRadius={86} paddingAngle={2} isAnimationActive={false}>{chartRows.map((row, index) => <Cell key={row.key} fill={colors[index % colors.length]} />)}</Pie><Tooltip formatter={(value: number, name: string) => [number(value), name]} /></PieChart></ResponsiveContainer></div> : <div className="flex h-36 items-center justify-center text-sm text-muted-foreground">Bu aralıkta kayıtlı adet yok.</div>}
      <div className="overflow-x-auto"><table className="weekly-table w-full text-sm"><thead><tr><th>Kategori</th><th>Adet</th><th>Oran</th></tr></thead><tbody>{rows.map((row, index) => <tr key={row.key}><td><span className="mr-2 inline-block h-2 w-2 rounded-full" style={{ backgroundColor: chartRows.some(item => item.key === row.key) ? colors[chartRows.findIndex(item => item.key === row.key) % colors.length] : '#cbd5e1' }} />{row.label}</td><td>{number(row.quantity)}</td><td>{percent(row.rate)}</td></tr>)}</tbody><tfoot><tr><td>Toplam</td><td>{number(sum)}</td><td>{percent(total ? sum / total * 100 : 0)}</td></tr></tfoot></table></div>
    </CardContent>
  </Card>;
}

export default function QualityWeeklyReportPage() {
  const { currentUser, hasPermission, machines, departments, fetchMachines, fetchDepartments, dataLoaded } = useStore();
  const initial = React.useMemo(() => currentWeeklyRange(), []);
  const [start, setStart] = React.useState(initial.start);
  const [end, setEnd] = React.useState(initial.end);
  const [report, setReport] = React.useState<LoadedReport | null>(null);
  const [sourceId, setSourceId] = React.useState('packaging');
  const [configurations, setConfigurations] = React.useState<FillingLineConfiguration[]>([]);
  const [catalogLoading, setCatalogLoading] = React.useState(true);
  const [catalogError, setCatalogError] = React.useState('');
  const sources = React.useMemo(() => packagingReportSources(configurations, machines, departments), [configurations, machines, departments]);
  const selectedSource = sources.find(source => source.id === sourceId);
  const [loading, setLoading] = React.useState(false);
  const [error, setError] = React.useState('');
  const lock = React.useRef(false);
  const generation = React.useRef(0);
  const cache = React.useRef<{ key: string; time: number; report: LoadedReport } | null>(null);
  const canView = !!currentUser && hasPermission('view_quality_weekly_report');
  React.useEffect(() => { generation.current++; cache.current = null; setReport(null); setError(''); }, [currentUser?.id, canView]);
  React.useEffect(() => {
    if (!canView) return;
    let active = true;
    setCatalogLoading(true); setCatalogError('');
    Promise.all([fetchMachines(), fetchDepartments(), getDocs(collection(db, 'fillingLineConfigurations'))]).then(([, , snapshot]) => {
      if (active) setConfigurations(snapshot.docs.map(item => ({ ...item.data(), processType: item.id } as FillingLineConfiguration)));
    }).catch(failure => { if (active) setCatalogError(failure instanceof Error ? failure.message : 'Paketleme tanımları yüklenemedi.'); }).finally(() => { if (active) setCatalogLoading(false); });
    return () => { active = false; };
  }, [canView, fetchMachines, fetchDepartments]);
  React.useEffect(() => { generation.current++; setReport(null); setError(''); }, [sourceId]);
  const catalogReady = !catalogLoading && !catalogError && dataLoaded.machines && dataLoaded.departments;
  const load = async (refresh = false) => {
    if (!canView || !catalogReady || lock.current) return;
    lock.current = true; setLoading(true); setError('');
    const request = generation.current;
    try {
      validateWeeklyDates(start, end);
      if (!selectedSource) throw new Error('Geçerli bir paketleme bölümü seçin.');
      const key = `${currentUser?.id}:${sourceId}:${start}:${end}`;
      if (!refresh && cache.current?.key === key && Date.now() - cache.current.time < WEEKLY_REPORT_CACHE_MS) { setReport(cache.current.report); return; }
      // Single indexed date range avoids requiring a new composite index or reading all history.
      const bounds = packagingQueryBounds(start, end);
      const [snapshot, productionSnapshot] = await Promise.all([
        getDocs(query(collection(db, 'fillingLineRecords'), where('date', '>=', start), where('date', '<=', end), limit(WEEKLY_REPORT_LIMIT + 1))),
        getDocs(query(collection(db, 'productionEntries'), where('queryTimestamp', '>=', bounds.from), where('queryTimestamp', '<', bounds.to), limit(WEEKLY_REPORT_LIMIT + 1))),
      ]);
      if (snapshot.size > WEEKLY_REPORT_LIMIT || productionSnapshot.size > WEEKLY_REPORT_LIMIT) throw new Error('Bu tarih aralığında çok fazla üretim kaydı var. Eksik rapor göstermemek için tarih aralığını daraltın.');
      const records = snapshot.docs.map(item => ({ ...item.data(), id: item.id } as FillingLineRecord));
      const entries = productionSnapshot.docs.map(item => ({ ...item.data(), id: item.id } as ProductionEntry));
      const prepared = preparePackagingReport(selectedSource, records, entries, machines);
      const result: LoadedReport = { ...buildQualityWeeklyReport(prepared.rows, prepared.fields, start, end, { processType: sourceId, useDefaultFields: false }), sourceId, sourceLabel: selectedSource.label, missingMirrors: prepared.missingMirrors.length, quantityMismatches: prepared.quantityMismatches.length };
      if (request !== generation.current) return;
      cache.current = { key, time: Date.now(), report: result }; setReport(result);
    } catch (failure) { if (request === generation.current) { setReport(null); setError(failure instanceof Error ? failure.message : 'Rapor yüklenemedi.'); } }
    finally { lock.current = false; setLoading(false); }
  };
  const selectWeek = (offset: number) => { const range = currentWeeklyRange(); setStart(shiftWeeklyDate(range.start, offset)); setEnd(shiftWeeklyDate(range.end, offset)); };
  if (!canView) return <div className="p-6">Bu raporu görüntüleme yetkiniz bulunmuyor.</div>;
  const summary = report?.summary;
  const quality = summary ? [
    { name: 'A Kalite', value: summary.aQuality, rate: summary.aQualityRate, color: '#059669' },
    { name: 'B Kalite', value: summary.secondQuality, rate: summary.secondQualityRate, color: '#f59e0b' },
    { name: 'Hurda', value: summary.scrap, rate: summary.scrapRate, color: '#ef4444' },
    { name: 'Şahit Numune', value: summary.witnessSample, rate: summary.witnessSampleRate, color: '#6366f1' },
  ] : [];
  return <div className="quality-weekly-report min-w-0 space-y-4 pb-6">
    <style>{`
      .weekly-table th{background:#f1f5f9;color:#334155;text-align:center;font-size:12px;font-weight:600;padding:10px 12px;white-space:nowrap}
      .weekly-table td{border-bottom:1px solid #e2e8f0;padding:8px 12px;text-align:right;font-variant-numeric:tabular-nums;white-space:nowrap}
      .weekly-table td:first-child{text-align:left;white-space:normal;min-width:170px}
      .weekly-table tbody tr:hover{background:#f8fafc}.weekly-table tfoot{background:#eef2ff;font-weight:700}
      @media print{body *{visibility:hidden} .quality-weekly-report,.quality-weekly-report *{visibility:visible}.quality-weekly-report{position:absolute;left:0;top:0;width:100%;color:#111;background:white}.weekly-controls{display:none!important}.weekly-block{break-inside:avoid;box-shadow:none}.weekly-table th,.weekly-table td{padding:5px 7px;font-size:10px}.quality-weekly-report *{-webkit-print-color-adjust:exact;print-color-adjust:exact}}
      @page{size:A4 landscape;margin:10mm}
    `}</style>
    <div className="flex flex-wrap items-start justify-between gap-3"><div><h1 className="flex items-center gap-2 text-xl font-bold"><BarChart3 className="h-5 w-5 text-primary" />Kalite Haftalık Rapor</h1><div className="mt-1 text-sm text-muted-foreground">{report?.sourceLabel || selectedSource?.label || 'Paketleme'}{report && ` · ${dateLabel(report.start)} – ${dateLabel(report.end)} · ${number(report.recordCount)} kayıt`}</div></div><Button className="weekly-controls" variant="outline" disabled={!report || loading} onClick={() => window.print()}><Printer className="mr-2 h-4 w-4" />Yazdır / PDF</Button></div>
    <Card className="weekly-controls"><CardContent className="flex flex-wrap items-end gap-3 p-4"><div className="w-full space-y-1.5"><Label htmlFor="weekly-source">Paketleme</Label><Select value={sourceId} onValueChange={setSourceId} disabled={loading || !catalogReady}><SelectTrigger id="weekly-source" className="min-h-11 w-full sm:max-w-md"><SelectValue placeholder="Paketleme seçin" /></SelectTrigger><SelectContent>{sources.map(source => <SelectItem key={source.id} value={source.id}>{source.label}</SelectItem>)}</SelectContent></Select></div><div className="space-y-1.5"><Label htmlFor="weekly-from">Başlangıç</Label><Input id="weekly-from" type="date" value={start} onChange={event => setStart(event.target.value)} disabled={loading} /></div><div className="space-y-1.5"><Label htmlFor="weekly-to">Bitiş</Label><Input id="weekly-to" type="date" value={end} onChange={event => setEnd(event.target.value)} disabled={loading} /></div><Button disabled={loading || !catalogReady} onClick={() => void load()}>{loading && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}Rapor Oluştur</Button><Button variant="outline" disabled={loading || !report || !catalogReady} onClick={() => void load(true)}><RefreshCw className="mr-2 h-4 w-4" />Yenile</Button><div className="flex gap-2"><Button size="sm" variant="ghost" disabled={loading} onClick={() => selectWeek(-7)}>Geçen Hafta</Button><Button size="sm" variant="ghost" disabled={loading} onClick={() => selectWeek(0)}>Bu Hafta</Button></div></CardContent></Card>
    {(error || catalogError) && <div role="alert" className="rounded-lg border border-red-200 bg-red-50 p-4 text-sm text-red-800">{error || catalogError}</div>}
    {!catalogReady && !catalogError && <div role="status" className="flex items-center gap-2 text-sm text-muted-foreground"><Loader2 className="h-4 w-4 animate-spin" />Paketleme tanımları yükleniyor…</div>}
    {!report && !loading && !error && <div className="rounded-xl border border-dashed p-10 text-center text-sm text-muted-foreground">Tarih aralığını seçip raporu oluşturun.</div>}
    {report && summary && <>
      {(report.syncIssues > 0 || report.unmappedFields.length > 0 || report.missingMirrors > 0 || report.quantityMismatches > 0) && <div role="alert" className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900">{report.quantityMismatches > 0 && `${report.quantityMismatches} dolum satırı ile bağlı üretim kaydının adetleri uyuşmuyor. Bu satırlarda dolum verileri kullanıldı. `}{report.missingMirrors > 0 && `${report.missingMirrors} üretim kaydının bağlı dolum satırı bu tarih aralığında bulunamadı; üretim kaydı tek kez kullanıldı. `}{report.syncIssues > 0 && `${report.syncIssues} paketleme kaydının Üretim Girişi bağlantısı hatalı. Rapor, paketleme satırlarındaki adetleri kullanır. `}{report.unmappedFields.length > 0 && `Silinmiş veya tanımsız ${report.unmappedFields.length} sayısal alan var; grubu bulunmadığı için toplamlara katılmadı: ${report.unmappedFields.join(', ')}.`}</div>}
      {!report.recordCount ? <div className="rounded-lg border p-6 text-center text-sm">Bu tarih aralığında seçili paketlemeye ait kayıt bulunamadı.</div> : <>
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-5">{[...quality, { name: 'Toplam Üretim', value: summary.totalProduction, rate: 100, color: '#0f172a' }].map(item => <Card key={item.name} className="weekly-block"><CardContent className="p-4"><div className="text-xs font-semibold text-muted-foreground">{item.name}</div><div className="mt-1 text-xl font-bold tabular-nums" style={{ color: item.color }}>{number(item.value)}</div><div className="mt-1 text-xs tabular-nums text-muted-foreground">{percent(item.rate)}</div></CardContent></Card>)}</div>
        <div className="grid gap-4 xl:grid-cols-[1.6fr_1fr]">
          <Card className="weekly-block min-w-0"><CardHeader className="py-3"><CardTitle className="text-base">Günlük Paketleme Adetleri</CardTitle></CardHeader><CardContent><div className="h-72"><ResponsiveContainer width="100%" height="100%"><BarChart data={report.daily} margin={{ left: 0, right: 8, top: 10, bottom: 4 }}><CartesianGrid strokeDasharray="3 3" vertical={false} /><XAxis dataKey="date" tickFormatter={shortDate} tick={{ fontSize: 11 }} minTickGap={20} /><YAxis tick={{ fontSize: 11 }} width={60} tickFormatter={value => Intl.NumberFormat('tr-TR', { notation: 'compact' }).format(value)} /><Tooltip labelFormatter={value => dateLabel(String(value))} formatter={(value: number, name: string) => [number(value), name]} /><Legend wrapperStyle={{ fontSize: 12 }} /><Bar name="A Kalite" dataKey="aQuality" fill="#059669" radius={[3, 3, 0, 0]} isAnimationActive={false} /><Bar name="B Kalite" dataKey="bQuality" fill="#f59e0b" isAnimationActive={false} /><Bar name="Hurda" dataKey="scrap" fill="#ef4444" isAnimationActive={false} /></BarChart></ResponsiveContainer></div></CardContent></Card>
          <Card className="weekly-block"><CardHeader className="py-3"><CardTitle className="text-base">Kalite Dağılımı</CardTitle></CardHeader><CardContent><div className="h-48"><ResponsiveContainer width="100%" height="100%"><PieChart><Pie data={quality.filter(item => item.value > 0)} dataKey="value" nameKey="name" innerRadius={45} outerRadius={76} isAnimationActive={false}>{quality.filter(item => item.value > 0).map(item => <Cell key={item.name} fill={item.color} />)}</Pie><Tooltip formatter={(value: number, name: string) => [number(value), name]} /></PieChart></ResponsiveContainer></div><div className="grid grid-cols-2 gap-2 text-xs">{quality.map(item => <div key={item.name} className="flex justify-between gap-2"><span>{item.name}</span><strong>{percent(item.rate)}</strong></div>)}</div></CardContent></Card>
        </div>
        <Card className="weekly-block overflow-hidden"><CardHeader className="border-b py-3"><CardTitle className="text-base">Günlük Sonuçlar</CardTitle></CardHeader><CardContent className="overflow-x-auto p-0"><table className="weekly-table w-full text-sm"><thead><tr>{['Tarih', 'Kayıt', 'A Kalite / Paketlenen', 'B Kalite', 'Hurda', 'Şahit Numune', 'Toplam'].map(header => <th key={header}>{header}</th>)}</tr></thead><tbody>{report.daily.map(day => <tr key={day.date}><td>{dateLabel(day.date)}</td><td>{number(day.count)}</td><td>{number(day.aQuality)}</td><td>{number(day.bQuality)}</td><td>{number(day.scrap)}</td><td>{number(day.witnessSample)}</td><td className="font-semibold">{number(day.total)}</td></tr>)}</tbody><tfoot><tr><td>Toplam</td><td>{number(report.recordCount)}</td><td>{number(summary.aQuality)}</td><td>{number(summary.secondQuality)}</td><td>{number(summary.scrap)}</td><td>{number(summary.witnessSample)}</td><td>{number(summary.totalProduction)}</td></tr></tfoot></table></CardContent></Card>
        <div className="grid items-start gap-4 lg:grid-cols-2"><Distribution title="Hurda Dağılımı" rows={summary.scrapDetails} total={summary.totalProduction} /><Distribution title="B Kalite Dağılımı" rows={summary.secondQualityDetails} total={summary.totalProduction} /></div>
        <Card className="weekly-block overflow-hidden"><CardHeader className="border-b py-3"><CardTitle className="text-base">Vardiya Sonuçları</CardTitle></CardHeader><CardContent className="overflow-x-auto p-0"><table className="weekly-table w-full text-sm"><thead><tr>{['Vardiya', 'Kayıt', 'A Kalite', 'B Kalite', 'Hurda', 'Şahit Numune', 'Toplam'].map(header => <th key={header}>{header}</th>)}</tr></thead><tbody>{report.shifts.map(shift => <tr key={shift.shift}><td>{shift.shift}</td><td>{number(shift.count)}</td><td>{number(shift.aQuality)}</td><td>{number(shift.secondQuality)}</td><td>{number(shift.scrap)}</td><td>{number(shift.witnessSample)}</td><td>{number(shift.totalProduction)}</td></tr>)}</tbody></table></CardContent></Card>
        <div className="text-xs text-muted-foreground">Oranlar toplam üretim üzerinden hesaplanır: A Kalite + B Kalite + Hurda + Şahit Numune.</div>
      </>}
    </>}
  </div>;
}
