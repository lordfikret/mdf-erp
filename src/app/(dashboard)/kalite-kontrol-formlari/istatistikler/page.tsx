"use client";

import * as React from 'react';
import { collection, doc, getDoc, getDocs, limit, orderBy, query, where } from 'firebase/firestore';
import { BarChart3, ClipboardCheck, ImageIcon, Loader2, RefreshCw, TriangleAlert } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { db } from '@/lib/firebase/config';
import { formatQCDate, localDateValue, normalizeQCRecord, normalizeTemplate, type QCRecord, type QCTemplate } from '@/lib/quality-control';
import { QC_STATS_CACHE_MS, QC_STATS_RECORD_LIMIT, qcStatistics, validateQCStatisticsDates, type QCStatistics } from '@/lib/quality-control-statistics';
import { useStore } from '@/lib/store';

const number = (value: number) => value.toLocaleString('tr-TR');
const percentage = (issues: number, checks: number) => checks ? `${(issues / checks * 100).toLocaleString('tr-TR', { maximumFractionDigits: 2 })}%` : '—';
const initialStart = () => { const date = new Date(); date.setDate(date.getDate() - 6); return localDateValue(date); };
type Report = { start: string; end: string; stats: QCStatistics; loadedAt: number; readCount: number };

export default function QualityControlStatistics() {
  const { hasPermission, fetchUsers, dataLoaded, currentUser } = useStore();
  const [start, setStart] = React.useState(initialStart);
  const [end, setEnd] = React.useState(localDateValue);
  const [report, setReport] = React.useState<Report | null>(null);
  const [loading, setLoading] = React.useState(false);
  const [error, setError] = React.useState('');
  const [cached, setCached] = React.useState(false);
  const lock = React.useRef(false);
  const cache = React.useRef<{ key: string; report: Report } | null>(null);
  const canView = dataLoaded.users && hasPermission('view_qc_statistics');
  React.useEffect(() => { void fetchUsers(); }, [fetchUsers]);
  React.useEffect(() => { cache.current = null; setReport(null); setError(''); }, [currentUser?.id, canView]);

  const load = async (refresh = false) => {
    if (!canView || lock.current) return;
    lock.current = true; setLoading(true); setError('');
    try {
      validateQCStatisticsDates(start, end);
      const key = `${currentUser?.id}:${start}:${end}`;
      if (!refresh && cache.current?.key === key && Date.now() - cache.current.report.loadedAt < QC_STATS_CACHE_MS) {
        setReport(cache.current.report); setCached(true); return;
      }
      const snapshot = await getDocs(query(collection(db, 'qualityControlRecords'), where('date', '>=', start), where('date', '<=', end), orderBy('date', 'desc'), limit(QC_STATS_RECORD_LIMIT + 1)));
      if (snapshot.size > QC_STATS_RECORD_LIMIT) throw new Error('Bu aralıkta 500’den fazla form var. Eksik istatistik göstermemek için tarih aralığını daraltın.');
      const records = snapshot.docs.map(item => normalizeQCRecord({ ...item.data(), id: item.id } as QCRecord));
      // Use the form's saved template; only legacy forms need an extra template read.
      const missing = [...new Set(records.filter(item => !item.templateSnapshot).map(item => item.templateId).filter(Boolean))];
      const templates: QCTemplate[] = [];
      // Small batches avoid a burst of hundreds of concurrent requests on mobile.
      for (let offset = 0; offset < missing.length; offset += 10) {
        const batch = await Promise.all(missing.slice(offset, offset + 10).map(id => getDoc(doc(db, 'qualityControlTemplates', id))));
        batch.forEach(item => { if (item.exists()) templates.push(normalizeTemplate({ ...item.data(), id: item.id } as QCTemplate)); });
      }
      const result = { start, end, stats: qcStatistics(records, templates), loadedAt: Date.now(), readCount: snapshot.size + missing.length };
      cache.current = { key, report: result }; setReport(result); setCached(false);
    } catch (failure) { setError(failure instanceof Error ? failure.message : 'İstatistikler yüklenemedi.'); }
    finally { lock.current = false; setLoading(false); }
  };

  if (!dataLoaded.users) return <div className="flex items-center gap-2 p-6"><Loader2 className="h-5 w-5 animate-spin" />Yetkiler yükleniyor…</div>;
  if (!canView) return <Card><CardContent className="p-6">Kalite kontrol istatistiklerini görüntüleme yetkiniz bulunmuyor.</CardContent></Card>;
  const stats = report?.stats;
  const rankedMachines = stats?.machines.filter(item => item.issues > 0).slice(0, 10) || [];
  const maximum = Math.max(1, ...rankedMachines.map(item => item.issues));
  return <div className="min-w-0 space-y-4 pb-6">
    <div className="flex items-center gap-2"><BarChart3 className="h-6 w-6 text-primary" /><h1 className="text-xl font-bold">Kalite Kontrol İstatistikleri</h1></div>
    <Card><CardContent className="flex flex-wrap items-end gap-3 p-4">
      <div className="space-y-2"><Label htmlFor="qc-stats-start">Başlangıç</Label><Input id="qc-stats-start" type="date" value={start} disabled={loading} onChange={event => setStart(event.target.value)} /></div>
      <div className="space-y-2"><Label htmlFor="qc-stats-end">Bitiş</Label><Input id="qc-stats-end" type="date" value={end} disabled={loading} onChange={event => setEnd(event.target.value)} /></div>
      <Button disabled={loading} onClick={() => void load()} className="min-h-11">{loading && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}İstatistikleri Göster</Button>
      {report && <Button variant="outline" disabled={loading} onClick={() => void load(true)} className="min-h-11"><RefreshCw className="mr-2 h-4 w-4" />Yenile</Button>}
      <div className="text-xs text-muted-foreground">En fazla 31 gün · 500 form</div>
    </CardContent></Card>
    {error && <div role="alert" className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-800">{error}</div>}
    {!report && !loading && <Card><CardContent className="p-8 text-center text-muted-foreground">Tarih aralığını seçerek istatistikleri yükleyin.</CardContent></Card>}
    {report && stats && <>
      <div className="flex flex-wrap items-center justify-between gap-2 text-sm"><span className="font-medium">{formatQCDate(report.start)} – {formatQCDate(report.end)}</span><span className="text-xs text-muted-foreground">{cached ? 'Önbellekten gösteriliyor' : `${number(report.readCount)} belge yüklendi`} · {new Date(report.loadedAt).toLocaleTimeString('tr-TR', { hour: '2-digit', minute: '2-digit' })}</span></div>
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Metric label="Kontrol Formu" value={stats.forms} icon={<ClipboardCheck className="h-5 w-5" />} />
        <Metric label="Değerlendirilen Kontrol" value={stats.checks} icon={<BarChart3 className="h-5 w-5" />} />
        <Metric label="Uygunsuz Kontrol" value={stats.issues} icon={<TriangleAlert className="h-5 w-5" />} danger />
        <Metric label="Kontrol Görseli" value={stats.photos} icon={<ImageIcon className="h-5 w-5" />} />
      </div>
      <div className="grid gap-4 lg:grid-cols-[minmax(0,2fr)_minmax(240px,1fr)]">
        <Card className="min-w-0"><CardHeader><CardTitle className="text-base">Personel İstatistikleri</CardTitle></CardHeader><CardContent className="overflow-x-auto">
          <table className="w-full min-w-[540px] text-sm"><thead className="bg-muted text-left"><tr><th className="rounded-l-lg p-3">Personel</th><th className="p-3 text-right">Kontrol</th><th className="p-3 text-right">Uygunsuzluk</th><th className="p-3 text-right">Oran</th><th className="rounded-r-lg p-3 text-right">Görsel</th></tr></thead><tbody>{stats.people.map(item => <tr key={item.name} className="border-b last:border-0 hover:bg-muted/40"><td className="p-3 font-medium">{item.name}</td><td className="p-3 text-right tabular-nums">{number(item.checks)}</td><td className="p-3 text-right font-semibold tabular-nums text-red-700">{number(item.issues)}</td><td className="p-3 text-right tabular-nums">{percentage(item.issues, item.checks)}</td><td className="p-3 text-right tabular-nums">{number(item.photos)}</td></tr>)}{!stats.people.length && <tr><td colSpan={5} className="p-6 text-center text-muted-foreground">Bu aralıkta kontrol veya görsel bulunamadı.</td></tr>}</tbody></table>
        </CardContent></Card>
        <Card><CardHeader><CardTitle className="text-base">Kontrol Dağılımı</CardTitle></CardHeader><CardContent className="space-y-4">
          <div role="img" aria-label={`${stats.issues} uygunsuz, ${stats.checks - stats.issues} uygun kontrol`} className="mx-auto flex h-40 w-40 items-center justify-center rounded-full" style={{ background: stats.checks ? `conic-gradient(#ef4444 ${stats.issues / stats.checks * 100}%, #10b981 0)` : '#e2e8f0' }}><div className="flex h-28 w-28 flex-col items-center justify-center rounded-full bg-background"><strong className="text-xl">{percentage(stats.issues, stats.checks)}</strong><span className="text-xs text-muted-foreground">Uygunsuzluk</span></div></div>
          <div className="flex justify-between text-sm"><span className="text-emerald-700">Uygun</span><strong>{number(stats.checks - stats.issues)}</strong></div><div className="flex justify-between text-sm"><span className="text-red-700">Uygunsuz</span><strong>{number(stats.issues)}</strong></div>
        </CardContent></Card>
      </div>
      <Card><CardHeader><CardTitle className="text-base">En Çok Uygunsuzluk Görülen Makineler</CardTitle></CardHeader><CardContent className="grid gap-4 sm:grid-cols-2">{rankedMachines.map((item, index) => <div key={item.name} className="space-y-2 rounded-lg border p-3"><div className="flex items-start justify-between gap-3 text-sm"><span className="font-medium">{index + 1}. {item.name}</span><strong className="shrink-0 text-red-700">{number(item.issues)}</strong></div><div className="h-2 overflow-hidden rounded-full bg-muted"><div className="h-full rounded-full bg-red-500" style={{ width: `${item.issues / maximum * 100}%` }} /></div><div className="text-xs text-muted-foreground">{number(item.checks)} kontrol · {percentage(item.issues, item.checks)} uygunsuzluk</div></div>)}{!rankedMachines.length && <div className="text-sm text-muted-foreground">Bu aralıkta kayıtlı uygunsuzluk bulunamadı.</div>}</CardContent></Card>
      <div className="space-y-1 text-xs text-muted-foreground"><p>Bir kontrol noktası / saat, Min ve Maks birlikte uygunsuz olsa da bir kez sayılır. Bunlar kusurlu ürün adetleri değildir. Görseller, uygunsuzluklardan ayrı sayılır.</p>{stats.legacyChecks > 0 && <p>{number(stats.legacyChecks)} eski kontrolde personel bilgisi saat kaydından alınmıştır.</p>}{stats.unresolved > 0 && <p className="text-amber-700">{number(stats.unresolved)} kontrolün şablonu veya sayısal toleransı bulunamadı; uygunluk hesabına dahil edilmedi.</p>}<p>Aynı rapor 5 dakika önbellekten açılır. Güncel kayıtlar için Yenile’ye basın. Görsel dosyaları indirilmez.</p></div>
    </>}
  </div>;
}

function Metric({ label, value, icon, danger }: { label: string; value: number; icon: React.ReactNode; danger?: boolean }) {
  return <Card><CardContent className="flex items-center justify-between gap-2 p-4"><div><div className="text-xs text-muted-foreground">{label}</div><div className={`mt-2 text-2xl font-bold tabular-nums ${danger ? 'text-red-700' : ''}`}>{number(value)}</div></div><div className={danger ? 'text-red-600' : 'text-primary'}>{icon}</div></CardContent></Card>;
}
