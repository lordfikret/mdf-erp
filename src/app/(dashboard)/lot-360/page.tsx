"use client";

import * as React from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import {
  collection,
  doc,
  getDoc,
  getDocs,
  limit,
  orderBy,
  query,
  where,
} from 'firebase/firestore';
import { format } from 'date-fns';
import { tr } from 'date-fns/locale';
import {
  Award,
  Box,
  CheckCircle2,
  ClipboardCheck,
  Factory,
  FileSearch,
  Loader2,
  Package,
  Printer,
  QrCode,
  Search,
  ShieldAlert,
  ShieldX,
  TestTube,
  Clock,
  ArrowRight,
} from 'lucide-react';

import { db } from '@/lib/firebase/config';
import { useStore } from '@/lib/store';
import type { GkkItem, ProductionEntry, QuarantineItem, Shipment } from '@/lib/data';
import type {
  WitnessCirculationLog,
  WitnessPalletStorageState,
  WitnessSlotItem,
} from '@/lib/witness-pallet-storage';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { useToast } from '@/hooks/use-toast';

type TimelineEvent = {
  id: string;
  date: string;
  stage: 'production' | 'gkk' | 'qc' | 'quarantine' | 'shipment' | 'certificate' | 'witness';
  title: string;
  subtitle: string;
  badge?: string;
};

type ShipmentLotMatch = {
  shipment: Shipment;
  palletCode: string;
  palletName: string;
  boxCount: number;
  quantity: number;
  marking?: string;
  witnessSampleCount?: number;
  hasCertificate: boolean;
  certificateNo?: string;
};

type WitnessLocationMatch = {
  palletCode: string;
  palletName: string;
  slotCode: string;
  item: WitnessSlotItem;
};

type Lot360Result = {
  query: string;
  production: ProductionEntry[];
  generatedLots: Array<{ id: string; lotNumber: string; productName?: string; createdAt?: string; createdBy?: string }>;
  gkk: GkkItem[];
  qcRecords: Array<{ id: string; templateName?: string; date?: string; shift?: string; operatorName?: string; lotNumber?: string }>;
  quarantine: QuarantineItem[];
  shipments: ShipmentLotMatch[];
  witnessLocations: WitnessLocationMatch[];
  witnessLogs: WitnessCirculationLog[];
  timeline: TimelineEvent[];
};

const norm = (v: unknown) => String(v ?? '').trim().toLocaleLowerCase('tr');

function formatDateSafe(value?: string | null) {
  if (!value) return '—';
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return value;
  return format(d, 'dd.MM.yyyy HH:mm', { locale: tr });
}

function Lot360Content() {
  const { currentUser, hasPermission, productionEntries: storeProductionEntries } = useStore();
  const { toast } = useToast();
  const searchParams = useSearchParams();

  const canView =
    currentUser?.role === 'Admin' ||
    hasPermission('view_lot_traceability') ||
    hasPermission('view_detailed_reports');

  const [lotInput, setLotInput] = React.useState(searchParams.get('lot') || '');
  const [searching, setSearching] = React.useState(false);
  const [result, setResult] = React.useState<Lot360Result | null>(null);

  const runSearch = React.useCallback(async (rawQuery: string) => {
    const trimmed = rawQuery.trim();
    if (trimmed.length < 2) {
      toast({
        title: 'Lot numarası girin',
        description: 'Arama yapmak için en az 2 karakter yazın.',
        variant: 'destructive',
      });
      return;
    }

    setSearching(true);
    const qLower = norm(trimmed);

    try {
      const [
        exactProdSnap,
        genLotsSnap,
        gkkSnap,
        qcSnap,
        quarantineSnap,
        shipmentsSnap,
        witnessDocSnap,
      ] = await Promise.all([
        getDocs(query(collection(db, 'productionEntries'), where('lotNumber', '==', trimmed), limit(100))).catch(() => null),
        getDocs(query(collection(db, 'generatedLots'), limit(500))).catch(() => null),
        getDocs(query(collection(db, 'gkkItems'), limit(500))).catch(() => null),
        getDocs(query(collection(db, 'qualityControlRecords'), orderBy('date', 'desc'), limit(400))).catch(() => null),
        getDocs(query(collection(db, 'quarantineItems'), limit(400))).catch(() => null),
        getDocs(collection(db, 'shipments')).catch(() => null),
        getDoc(doc(db, 'systemSettings', 'witnessPalletStorage')).catch(() => null),
      ]);

      // 1. Üretim Kayıtları (exact Firestore + store cache kısmi arama birleşimi)
      const prodMap = new Map<string, ProductionEntry>();
      if (exactProdSnap) {
        exactProdSnap.docs.forEach(d => prodMap.set(d.id, { id: d.id, ...(d.data() as Omit<ProductionEntry, 'id'>) }));
      }
      storeProductionEntries.forEach(p => {
        const metricsText = Object.values(p.metrics || {}).join(' ');
        if (norm(metricsText).includes(qLower) || norm(p.workOrderId).includes(qLower)) {
          prodMap.set(p.id, p);
        }
      });
      const production = Array.from(prodMap.values()).sort((a, b) =>
        String(b.queryTimestamp || b.timestamp || '').localeCompare(String(a.queryTimestamp || a.timestamp || ''))
      );

      // 1b. Generated Lots (Kapsül / Lot Generator)
      const generatedLots = (genLotsSnap?.docs || [])
        .map(d => ({ id: d.id, ...(d.data() as any) }))
        .filter(item => norm(item.lotNumber || item.code).includes(qLower));

      // 2. GKK Takip
      const gkk = (gkkSnap?.docs || [])
        .map(d => ({ id: d.id, ...(d.data() as Omit<GkkItem, 'id'>) }))
        .filter(item => norm(item.rawMaterialLot).includes(qLower) || norm(item.invoiceNumber).includes(qLower));

      // 3. Kalite Kontrol Formları
      const qcRecords = (qcSnap?.docs || [])
        .map(d => ({ id: d.id, ...(d.data() as any) }))
        .filter(rec => {
          if (norm(rec.lotNumber).includes(qLower)) return true;
          if (norm(rec.notes).includes(qLower)) return true;
          try {
            return JSON.stringify(rec.headerValues || rec.values || '').toLocaleLowerCase('tr').includes(qLower);
          } catch {
            return false;
          }
        });

      // 4. Karantina
      const quarantine = (quarantineSnap?.docs || [])
        .map(d => ({ id: d.id, ...(d.data() as Omit<QuarantineItem, 'id'>) }))
        .filter(item => norm(item.lotNumber).includes(qLower));

      // 5. Sevkiyatlar & Palet/Koli & Kalite Sertifikası
      const shipments: ShipmentLotMatch[] = [];
      (shipmentsSnap?.docs || []).forEach(d => {
        const s = { id: d.id, ...(d.data() as Omit<Shipment, 'id'>) };
        const certs = ((s as any).qualityCertificates || []) as Array<any>;
        const pallets = s.pallets || [];
        let matchedInPallet = false;

        for (const p of pallets) {
          for (const alloc of p.allocations || []) {
            if (norm(alloc.lotNumber).includes(qLower)) {
              matchedInPallet = true;
              const cert = certs.find(c => norm(c.lotNumber) === norm(alloc.lotNumber));
              shipments.push({
                shipment: s,
                palletCode: p.code || p.name,
                palletName: p.name,
                boxCount: Number(alloc.boxCount || 0),
                quantity: Number(alloc.totalQuantity || 0),
                marking: alloc.marking,
                witnessSampleCount: Number((p as any).witnessSampleCount || 0),
                hasCertificate: Boolean(cert),
                certificateNo: cert?.certificateNo || cert?.documentNo,
              });
            }
          }
        }

        if (!matchedInPallet && norm(s.workOrderNumber).includes(qLower)) {
          const cert = certs.find(c => norm(c.lotNumber).includes(qLower));
          shipments.push({
            shipment: s,
            palletCode: 'Genel',
            palletName: 'Sevkiyat Geneli',
            boxCount: Number((s as any).boxCount || 0),
            quantity: Number(s.plannedQuantity || 0),
            hasCertificate: Boolean(cert),
            certificateNo: cert?.certificateNo || cert?.documentNo,
          });
        }
      });

      // 6. Şahit Numune Deposu (Aktif konumlar + Sirkülasyon logları)
      const witnessLocations: WitnessLocationMatch[] = [];
      let witnessLogs: WitnessCirculationLog[] = [];
      if (witnessDocSnap?.exists()) {
        const ws = witnessDocSnap.data() as WitnessPalletStorageState;
        for (const pallet of ws.pallets || []) {
          for (const [slotCode, items] of Object.entries(pallet.slots || {})) {
            for (const item of items || []) {
              if (norm(item.lotNumber).includes(qLower)) {
                witnessLocations.push({
                  palletCode: pallet.code,
                  palletName: pallet.name,
                  slotCode,
                  item,
                });
              }
            }
          }
        }
        witnessLogs = (ws.logs || []).filter(l => norm(l.lotNumber).includes(qLower));
      }

      // Birleşik Kronolojik Zaman Çizelgesi
      const timeline: TimelineEvent[] = [];

      production.forEach(p => {
        const qty = p.fillingLineTotals?.production ?? Number(p.metrics?.['Üretim Adedi'] || p.metrics?.['Üretim'] || 0);
        timeline.push({
          id: `prod-${p.id}`,
          date: p.queryTimestamp || p.timestamp || '',
          stage: 'production',
          title: `Üretim Girişi · ${p.machine || 'Makine'}`,
          subtitle: `${p.department || ''}${p.hat ? ` / ${p.hat}` : ''}${qty ? ` · ${qty.toLocaleString('tr-TR')} adet` : ''} · Operatör: ${p.operator || '—'}`,
          badge: p.workOrderId || undefined,
        });
      });

      generatedLots.forEach(g => {
        timeline.push({
          id: `gen-${g.id}`,
          date: g.createdAt || '',
          stage: 'production',
          title: `Lot Oluşturuldu · ${g.lotNumber}`,
          subtitle: `${g.productName || 'Lot Generator'} · ${g.createdBy || '—'}`,
        });
      });

      gkk.forEach(item => {
        const qtyText = item.quantityUnits
          ? `${item.quantityUnits.toLocaleString('tr-TR')} adet`
          : item.quantityKg
            ? `${item.quantityKg} kg`
            : '—';
        timeline.push({
          id: `gkk-${item.id}`,
          date: item.createdAt || '',
          stage: 'gkk',
          title: `GKK Kaydı · ${item.product}`,
          subtitle: `Tedarikçi: ${item.supplier || '—'} · Miktar: ${qtyText}${item.witnessSampleQuantity ? ` · Şahit: ${item.witnessSampleQuantity} ad` : ''}`,
          badge: item.status || undefined,
        });
      });

      qcRecords.forEach(rec => {
        timeline.push({
          id: `qc-${rec.id}`,
          date: rec.date || '',
          stage: 'qc',
          title: `Kalite Kontrol Formu · ${rec.templateName || 'Form'}`,
          subtitle: `Vardiya: ${rec.shift || '—'} · Operatör: ${rec.operatorName || '—'}`,
        });
      });

      quarantine.forEach(q => {
        timeline.push({
          id: `quar-${q.id}`,
          date: q.entryDate || '',
          stage: 'quarantine',
          title: `Karantina · ${q.caliber || ''} ${q.productType || ''}`.trim(),
          subtitle: `Sebep: ${q.reason || '—'} · Adet: ${Number(q.approxQuantity || 0).toLocaleString('tr-TR')}`,
          badge: q.status === 'released' ? 'Serbest Bırakıldı' : 'Aktif Karantina',
        });
      });

      shipments.forEach((m, idx) => {
        const shipDate = m.shipment.submissionTimestamp || (m.shipment as any).createdAt || '';
        timeline.push({
          id: `ship-${m.shipment.id}-${idx}`,
          date: shipDate,
          stage: 'shipment',
          title: `Sevkiyat · ${m.shipment.shipmentName || m.shipment.productName} (${m.palletCode})`,
          subtitle: `Müşteri: ${m.shipment.customerName || '—'} · ${m.boxCount} koli (${m.quantity.toLocaleString('tr-TR')} ad)${m.marking ? ` · Markalama: ${m.marking}` : ''}`,
          badge: m.shipment.status,
        });
        if (m.hasCertificate) {
          timeline.push({
            id: `cert-${m.shipment.id}-${idx}`,
            date: shipDate,
            stage: 'certificate',
            title: `Kalite Sertifikası Hazır`,
            subtitle: `${m.shipment.shipmentName || m.shipment.productName}${m.certificateNo ? ` · No: ${m.certificateNo}` : ''}`,
            badge: 'Sertifikalı',
          });
        }
      });

      witnessLocations.forEach(w => {
        timeline.push({
          id: `wit-${w.palletCode}-${w.slotCode}-${w.item.id}`,
          date: w.item.placedAt || '',
          stage: 'witness',
          title: `Şahit Numune Deposu · ${w.palletCode} / ${w.slotCode}`,
          subtitle: `${w.item.productName} · ${w.item.quantity.toLocaleString('tr-TR')} adet · Yerleştiren: ${w.item.placedBy}`,
          badge: `${w.palletCode} · ${w.slotCode}`,
        });
      });

      timeline.sort((a, b) => String(a.date || '').localeCompare(String(b.date || '')));

      setResult({
        query: trimmed,
        production,
        generatedLots,
        gkk,
        qcRecords,
        quarantine,
        shipments,
        witnessLocations,
        witnessLogs,
        timeline,
      });
    } catch (err) {
      console.error('Lot 360 araması başarısız:', err);
      toast({
        title: 'Arama hatası',
        description: 'Lot izlenebilirlik verileri çekilirken bir hata oluştu.',
        variant: 'destructive',
      });
    } finally {
      setSearching(false);
    }
  }, [storeProductionEntries, toast]);

  React.useEffect(() => {
    const initialLot = searchParams.get('lot');
    if (initialLot && canView) {
      setLotInput(initialLot);
      void runSearch(initialLot);
    }
  }, [searchParams, canView, runSearch]);

  if (!canView) {
    return (
      <div className="mx-auto my-12 max-w-md rounded-xl border bg-card p-8 text-center space-y-3">
        <ShieldAlert className="mx-auto h-10 w-10 text-rose-500" />
        <h1 className="text-lg font-semibold">Yetkisiz Erişim</h1>
        <p className="text-sm text-muted-foreground">
          Lot 360° İzlenebilirlik ekranını görüntülemek için yetkiniz bulunmuyor.
        </p>
      </div>
    );
  }

  const stageColor: Record<TimelineEvent['stage'], string> = {
    production: 'bg-blue-500',
    gkk: 'bg-teal-500',
    qc: 'bg-emerald-500',
    quarantine: 'bg-rose-500',
    shipment: 'bg-indigo-500',
    certificate: 'bg-amber-500',
    witness: 'bg-purple-600',
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3 print:hidden">
        <div>
          <h1 className="text-2xl font-bold tracking-tight flex items-center gap-2">
            <FileSearch className="h-6 w-6 text-primary" />
            Lot 360° İzlenebilirlik
          </h1>
          <p className="text-sm text-muted-foreground">
            Tek bir lot numarası ile üretimden GKK, kalite formları, karantina, sertifika, sevkiyat ve şahit numune konumuna kadar tüm yaşam döngüsünü görün.
          </p>
        </div>
        {result && (
          <Button variant="outline" size="sm" onClick={() => window.print()}>
            <Printer className="h-4 w-4 mr-1.5" />
            Raporu Yazdır
          </Button>
        )}
      </div>

      <Card className="print:hidden">
        <CardContent className="pt-6">
          <form
            onSubmit={e => {
              e.preventDefault();
              void runSearch(lotInput);
            }}
            className="flex flex-col sm:flex-row gap-3"
          >
            <div className="relative flex-1">
              <Search className="absolute left-3 top-3 h-4 w-4 text-muted-foreground" />
              <Input
                value={lotInput}
                onChange={e => setLotInput(e.target.value)}
                placeholder="Lot numarası girin (örn. 1x161201, 260501...)"
                className="pl-9 h-10 text-base font-mono"
                autoFocus
              />
            </div>
            <Button type="submit" disabled={searching} className="h-10 px-6">
              {searching ? <Loader2 className="h-4 w-4 mr-2 animate-spin" /> : <Search className="h-4 w-4 mr-2" />}
              Lotu Tara
            </Button>
          </form>
        </CardContent>
      </Card>

      {result && (
        <div className="space-y-6">
          {/* 6 Aşamalı Özet Akış Çubuğu */}
          <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-3">
            {[
              {
                label: 'Üretim',
                count: result.production.length + result.generatedLots.length,
                icon: Factory,
                activeClass: 'border-blue-300 bg-blue-50/70 dark:bg-blue-950/30',
              },
              {
                label: 'GKK Takip',
                count: result.gkk.length,
                icon: ClipboardCheck,
                activeClass: 'border-teal-300 bg-teal-50/70 dark:bg-teal-950/30',
              },
              {
                label: 'Kalite Formları',
                count: result.qcRecords.length,
                icon: CheckCircle2,
                activeClass: 'border-emerald-300 bg-emerald-50/70 dark:bg-emerald-950/30',
              },
              {
                label: 'Karantina',
                count: result.quarantine.length,
                icon: ShieldX,
                activeClass: 'border-rose-300 bg-rose-50/70 dark:bg-rose-950/30',
              },
              {
                label: 'Sevkiyat & Sertifika',
                count: result.shipments.length,
                icon: Package,
                activeClass: 'border-indigo-300 bg-indigo-50/70 dark:bg-indigo-950/30',
              },
              {
                label: 'Şahit Numune',
                count: result.witnessLocations.length,
                icon: TestTube,
                activeClass: 'border-purple-300 bg-purple-50/70 dark:bg-purple-950/30',
              },
            ].map(stage => {
              const Icon = stage.icon;
              const active = stage.count > 0;
              return (
                <Card key={stage.label} className={active ? stage.activeClass : 'opacity-65'}>
                  <CardContent className="p-4 flex items-center justify-between">
                    <div>
                      <p className="text-xs font-medium text-muted-foreground">{stage.label}</p>
                      <p className="text-2xl font-bold mt-0.5">{stage.count}</p>
                    </div>
                    <Icon className={`h-6 w-6 ${active ? 'text-primary' : 'text-muted-foreground/50'}`} />
                  </CardContent>
                </Card>
              );
            })}
          </div>

          {/* Aktif Şahit Numune Konumu Vurgusu */}
          {result.witnessLocations.length > 0 && (
            <Card className="border-purple-300 bg-purple-50/40 dark:bg-purple-950/20">
              <CardHeader className="pb-2">
                <CardTitle className="text-base flex items-center gap-2 text-purple-800 dark:text-purple-300">
                  <TestTube className="h-4 w-4" />
                  Aktif Şahit Numune Depo Konumu
                </CardTitle>
              </CardHeader>
              <CardContent className="flex flex-wrap gap-3">
                {result.witnessLocations.map((loc, idx) => (
                  <div
                    key={idx}
                    className="flex items-center gap-3 rounded-lg border bg-background px-4 py-2.5 shadow-sm"
                  >
                    <Badge className="bg-purple-600 hover:bg-purple-600 text-white font-mono text-sm px-2.5 py-1">
                      {loc.palletCode} / {loc.slotCode}
                    </Badge>
                    <div className="text-xs">
                      <div className="font-semibold">{loc.item.productName}</div>
                      <div className="text-muted-foreground">
                        {loc.item.quantity.toLocaleString('tr-TR')} adet · Giriş: {formatDateSafe(loc.item.placedAt)}
                        {loc.item.expiresAt ? ` · SKT: ${loc.item.expiresAt.slice(0, 10)}` : ''}
                      </div>
                    </div>
                    <Button asChild size="sm" variant="outline" className="ml-2 print:hidden">
                      <Link href={`/shipments/sahit-numune/tara?qr=${encodeURIComponent(`${loc.palletCode}|${loc.slotCode}`)}`}>
                        <QrCode className="h-3.5 w-3.5 mr-1" />
                        Koliye Git
                      </Link>
                    </Button>
                  </div>
                ))}
              </CardContent>
            </Card>
          )}

          {/* Kronolojik Zaman Çizelgesi */}
          <Card>
            <CardHeader>
              <CardTitle className="text-base flex items-center gap-2">
                <Clock className="h-4 w-4 text-primary" />
                Kronolojik Yaşam Döngüsü — <span className="font-mono">{result.query}</span>
              </CardTitle>
              <CardDescription>
                Toplam {result.timeline.length} olay bulundu.
              </CardDescription>
            </CardHeader>
            <CardContent>
              {result.timeline.length === 0 ? (
                <div className="py-10 text-center text-sm text-muted-foreground">
                  <span className="font-mono font-semibold">{result.query}</span> için herhangi bir modülde eşleşen kayıt bulunamadı.
                </div>
              ) : (
                <ol className="relative border-l border-muted-foreground/25 ml-3 space-y-5">
                  {result.timeline.map(ev => (
                    <li key={ev.id} className="ml-6">
                      <span
                        className={`absolute -left-2 flex h-4 w-4 items-center justify-center rounded-full ring-4 ring-background ${stageColor[ev.stage]}`}
                      />
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <h3 className="text-sm font-semibold">{ev.title}</h3>
                          {ev.badge && (
                            <Badge variant="secondary" className="text-[11px]">
                              {ev.badge}
                            </Badge>
                          )}
                        </div>
                        <time className="text-xs font-mono text-muted-foreground">
                          {formatDateSafe(ev.date)}
                        </time>
                      </div>
                      <p className="text-xs text-muted-foreground mt-1">{ev.subtitle}</p>
                    </li>
                  ))}
                </ol>
              )}
            </CardContent>
          </Card>

          {/* Modül Bazlı Detay Kartları */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            {/* Sevkiyat & Kalite Sertifikası Detayı */}
            <Card>
              <CardHeader className="pb-2">
                <CardTitle className="text-base flex items-center gap-2">
                  <Package className="h-4 w-4 text-indigo-600" />
                  Sevkiyat, Palet/Koli & Kalite Sertifikası ({result.shipments.length})
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-2.5 text-sm">
                {result.shipments.length === 0 ? (
                  <p className="text-xs text-muted-foreground">Bu lot için sevkiyat kaydı yok.</p>
                ) : (
                  result.shipments.map((m, i) => (
                    <div key={i} className="rounded-lg border p-3 space-y-1">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-semibold">
                          {m.shipment.shipmentName || m.shipment.productName}
                        </span>
                        <Badge variant="outline">{m.shipment.status}</Badge>
                      </div>
                      <div className="text-xs text-muted-foreground">
                        Müşteri: <strong>{m.shipment.customerName || '—'}</strong> · Palet:{' '}
                        <span className="font-mono">{m.palletCode}</span> · {m.boxCount} koli (
                        {m.quantity.toLocaleString('tr-TR')} adet)
                      </div>
                      <div className="flex flex-wrap items-center gap-2 pt-1">
                        {m.marking && (
                          <Badge variant="secondary" className="text-[11px]">
                            Markalama: {m.marking}
                          </Badge>
                        )}
                        {!!m.witnessSampleCount && m.witnessSampleCount > 0 && (
                          <Badge variant="secondary" className="text-[11px]">
                            Şahit: {m.witnessSampleCount} ad
                          </Badge>
                        )}
                        {m.hasCertificate ? (
                          <Badge className="bg-amber-500/15 text-amber-800 border-amber-300 dark:text-amber-300 text-[11px]">
                            <Award className="h-3 w-3 mr-1" />
                            Sertifika Var{m.certificateNo ? ` (${m.certificateNo})` : ''}
                          </Badge>
                        ) : (
                          <Badge variant="outline" className="text-[11px] text-muted-foreground">
                            Sertifika Kaydı Yok
                          </Badge>
                        )}
                      </div>
                    </div>
                  ))
                )}
              </CardContent>
            </Card>

            {/* Şahit Numune Sirkülasyon Geçmişi */}
            <Card>
              <CardHeader className="pb-2">
                <CardTitle className="text-base flex items-center gap-2">
                  <Box className="h-4 w-4 text-purple-600" />
                  Şahit Numune Hareket Geçmişi ({result.witnessLogs.length})
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-2 text-sm">
                {result.witnessLogs.length === 0 ? (
                  <p className="text-xs text-muted-foreground">Bu lot için şahit numune hareketi yok.</p>
                ) : (
                  result.witnessLogs.map(l => (
                    <div key={l.id} className="rounded-lg border p-2.5 flex items-center justify-between gap-2 text-xs">
                      <div>
                        <span className="font-semibold">
                          {l.type === 'in' ? 'Giriş' : l.type === 'out' ? 'Çıkış' : 'Taşıma'}
                        </span>{' '}
                        · <span className="font-mono">{l.palletName} / {l.slotCode}</span>
                        {l.toPalletName && l.toSlotCode ? (
                          <span className="font-mono"> → {l.toPalletName} / {l.toSlotCode}</span>
                        ) : null}{' '}
                        · {l.quantity.toLocaleString('tr-TR')} adet
                        {l.reason && <div className="text-muted-foreground mt-0.5">Sebep: {l.reason}</div>}
                      </div>
                      <div className="text-right text-muted-foreground whitespace-nowrap">
                        <div>{l.userName}</div>
                        <div className="font-mono text-[11px]">{formatDateSafe(l.timestamp)}</div>
                      </div>
                    </div>
                  ))
                )}
                <div className="pt-2 print:hidden">
                  <Button asChild variant="link" size="sm" className="px-0 h-auto">
                    <Link href="/shipments/sahit-numune">
                      Şahit Numune Deposuna Git <ArrowRight className="h-3.5 w-3.5 ml-1" />
                    </Link>
                  </Button>
                </div>
              </CardContent>
            </Card>
          </div>
        </div>
      )}
    </div>
  );
}

export default function Lot360Page() {
  return (
    <React.Suspense
      fallback={
        <div className="flex items-center justify-center py-20 text-muted-foreground gap-2">
          <Loader2 className="h-5 w-5 animate-spin" />
          Lot 360° hazırlanıyor...
        </div>
      }
    >
      <Lot360Content />
    </React.Suspense>
  );
}
