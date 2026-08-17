"use client";

import * as React from 'react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { collection, limit, onSnapshot, query, where } from 'firebase/firestore';
import { ArrowLeft, CheckCircle2, Clock3, Loader2, QrCode, ShieldAlert, XCircle } from 'lucide-react';

import { db } from '@/lib/firebase/config';
import { type CupShipment, useStore } from '@/lib/store';
import { cn } from '@/lib/utils';
import { useToast } from '@/hooks/use-toast';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';

type ReviewDecision = 'Onaylandı' | 'Reddet' | 'Beklemede';

const statusClassName = (status: CupShipment['status']) => cn(
  'text-white',
  status === 'Onaylandı' && 'bg-emerald-600 hover:bg-emerald-600',
  status === 'Reddedildi' && 'bg-red-600 hover:bg-red-600',
  status === 'Beklemede' && 'bg-amber-500 hover:bg-amber-500',
  status.includes('Şartlı Kabul') && 'bg-blue-600 hover:bg-blue-600',
  (status === 'Onay Bekliyor' || status === 'Kapsül Fabrikası Onayı Bekliyor') && 'bg-orange-500 hover:bg-orange-500',
);

export default function CupShipmentQrApprovalPage() {
  const params = useParams<{ token: string }>();
  const token = Array.isArray(params.token) ? params.token[0] : params.token;
  const { hasPermission, reviewCupShipment } = useStore();
  const { toast } = useToast();
  const [shipment, setShipment] = React.useState<CupShipment | null>(null);
  const [isLoading, setIsLoading] = React.useState(true);
  const [loadError, setLoadError] = React.useState<string | null>(null);
  const [decision, setDecision] = React.useState<ReviewDecision | null>(null);
  const [notes, setNotes] = React.useState('');
  const [isReviewOpen, setIsReviewOpen] = React.useState(false);
  const [isSubmitting, setIsSubmitting] = React.useState(false);

  React.useEffect(() => {
    if (!token) return;
    const shipmentQuery = query(collection(db, 'cupShipments'), where('qrToken', '==', token), limit(1));
    const unsubscribe = onSnapshot(shipmentQuery, snapshot => {
      if (snapshot.empty) {
        setShipment(null);
        setLoadError('Bu QR koduna bağlı bir sevkiyat kaydı bulunamadı.');
      } else {
        const shipmentDoc = snapshot.docs[0];
        setShipment({ id: shipmentDoc.id, ...shipmentDoc.data() } as CupShipment);
        setLoadError(null);
      }
      setIsLoading(false);
    }, error => {
      console.error('QR sevkiyat kaydı okunamadı:', error);
      setLoadError('Sevkiyat bilgileri yüklenemedi. Lütfen tekrar deneyin.');
      setIsLoading(false);
    });
    return unsubscribe;
  }, [token]);

  const canReviewQc = hasPermission('review_cup_shipment_qc');
  const canReviewKf = hasPermission('review_cup_shipment_kf');
  const canReviewConditional = hasPermission('review_cup_shipment_conditional');

  const currentStage = React.useMemo(() => {
    if (!shipment) return null;
    if (shipment.status === 'Onay Bekliyor' || shipment.status === 'Beklemede') {
      return { name: 'Kalite Kontrol', allowed: canReviewQc, conditional: false, canHold: true };
    }
    if (shipment.status === 'Şartlı Kabul Bekliyor (KK)') {
      return { name: 'KK Şartlı Kabul', allowed: canReviewConditional, conditional: true, canHold: false };
    }
    if (shipment.status === 'Kapsül Fabrikası Onayı Bekliyor') {
      return { name: 'Kapsül Fabrikası', allowed: canReviewKf, conditional: false, canHold: false };
    }
    if (shipment.status === 'Şartlı Kabul Bekliyor (KF)') {
      return { name: 'KF Şartlı Kabul', allowed: canReviewConditional, conditional: true, canHold: false };
    }
    return { name: 'Tamamlandı', allowed: false, conditional: false, canHold: false };
  }, [shipment, canReviewQc, canReviewKf, canReviewConditional]);

  const openReview = (nextDecision: ReviewDecision) => {
    setDecision(nextDecision);
    setNotes('');
    setIsReviewOpen(true);
  };

  const submitReview = async () => {
    if (!shipment || !decision) return;
    if (decision === 'Reddet' && !notes.trim()) {
      toast({ title: 'Reddetme nedeni gerekli', description: 'Lütfen reddetme nedenini yazın.', variant: 'destructive' });
      return;
    }
    setIsSubmitting(true);
    try {
      await reviewCupShipment(shipment.id, decision, notes, 'qr', shipment.status);
      setIsReviewOpen(false);
      toast({ title: 'İşlem kaydedildi', description: 'Sevkiyat durumu güncellendi.' });
    } catch (error) {
      toast({
        title: 'İşlem yapılamadı',
        description: error instanceof Error ? error.message : 'Beklenmeyen bir hata oluştu.',
        variant: 'destructive',
      });
    } finally {
      setIsSubmitting(false);
    }
  };

  if (isLoading) {
    return <div className="flex min-h-[55vh] items-center justify-center"><Loader2 className="h-9 w-9 animate-spin text-primary" /></div>;
  }

  if (loadError || !shipment) {
    return (
      <div className="mx-auto max-w-xl py-10">
        <Card className="border-red-200">
          <CardHeader className="text-center">
            <ShieldAlert className="mx-auto h-12 w-12 text-red-600" />
            <CardTitle>QR kod doğrulanamadı</CardTitle>
            <CardDescription>{loadError}</CardDescription>
          </CardHeader>
          <CardContent className="flex justify-center">
            <Button asChild variant="outline"><Link href="/cup-ors-sevkiyat"><ArrowLeft className="mr-2 h-4 w-4" />Sevkiyatlara dön</Link></Button>
          </CardContent>
        </Card>
      </div>
    );
  }

  const stages = [
    { title: 'K.K. Onayı', name: shipment.qcTechnicianName, date: shipment.qcTimestamp, result: shipment.isQcApproved },
    { title: 'KK Şartlı Onay', name: shipment.kkConditionalApproverName, date: shipment.kkConditionalApprovalTimestamp, result: shipment.isKkConditionalApproved },
    { title: 'Kapsül Fab. Onayı', name: shipment.capsuleFactoryApproverName, date: shipment.capsuleFactoryApprovalTimestamp, result: shipment.isKfApproved },
    { title: 'KF Şartlı Onay', name: shipment.kfConditionalApproverName, date: shipment.kfConditionalApprovalTimestamp, result: shipment.isKfConditionalApproved },
  ];

  const shipmentNotes = [
    { title: 'Operatör notu', value: shipment.operatorNotes },
    { title: 'Kalite kontrol notu', value: shipment.qcNotes },
    { title: 'KK şartlı kabul notu', value: shipment.kkConditionalApprovalNotes },
    { title: 'Kapsül fabrikası notu', value: shipment.kfNotes },
    { title: 'KF şartlı kabul notu', value: shipment.kfConditionalApprovalNotes },
  ].filter((item): item is { title: string; value: string } => Boolean(item.value?.trim()));

  return (
    <div className="mx-auto max-w-5xl space-y-6 pb-12">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="mb-2 flex items-center gap-2 text-sm font-semibold text-primary"><QrCode className="h-4 w-4" />QR Sevkiyat Onayı</div>
          <h1 className="text-3xl font-bold">{shipment.productName}</h1>
          <p className="text-muted-foreground">Lot {shipment.lotNumber}</p>
        </div>
        <Button asChild variant="outline"><Link href="/cup-ors-sevkiyat"><ArrowLeft className="mr-2 h-4 w-4" />Listeye dön</Link></Button>
      </div>

      <Card className="overflow-hidden border-primary/30 shadow-sm">
        <div className="h-1.5 bg-primary" />
        <CardHeader>
          <CardTitle>{currentStage?.name}</CardTitle>
          <CardDescription>
            {currentStage?.allowed ? 'Yetkinize uygun işlemi seçin. Kayıt öncesinde son durum tekrar kontrol edilir.' : shipment.status === 'Onaylandı' || shipment.status === 'Reddedildi' ? 'Bu sevkiyatın onay süreci tamamlandı.' : 'Bu aşama için işlem yetkiniz bulunmuyor.'}
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-5">
          {currentStage?.allowed && (
            <div className="flex flex-wrap gap-3">
              <Button onClick={() => openReview('Onaylandı')} className="bg-emerald-600 hover:bg-emerald-700"><CheckCircle2 className="mr-2 h-4 w-4" />{currentStage.conditional ? 'Şartlı Kabul Et' : 'Kabul Et'}</Button>
              <Button onClick={() => openReview('Reddet')} variant="destructive"><XCircle className="mr-2 h-4 w-4" />{currentStage.conditional ? 'Kesin Reddet' : 'Reddet'}</Button>
              {currentStage.canHold && shipment.status !== 'Beklemede' && <Button onClick={() => openReview('Beklemede')} variant="outline"><Clock3 className="mr-2 h-4 w-4" />Beklemeye Al</Button>}
            </div>
          )}

          <div className="border-t pt-4">
            <p className="mb-3 text-sm font-semibold">Açıklama / Notlar</p>
            {shipmentNotes.length ? (
              <div className="space-y-3">
                {shipmentNotes.map(item => (
                  <div key={item.title} className="rounded-lg bg-muted/60 px-4 py-3">
                    <p className="text-xs font-semibold uppercase text-muted-foreground">{item.title}</p>
                    <p className="mt-1 whitespace-pre-wrap text-sm">{item.value}</p>
                  </div>
                ))}
              </div>
            ) : (
              <p className="text-sm text-muted-foreground">Bu sevkiyat için henüz açıklama veya not girilmemiş.</p>
            )}
          </div>
        </CardContent>
      </Card>

      <Card className="overflow-hidden">
        <div className="h-1.5 bg-primary" />
        <CardHeader>
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div>
              <CardTitle>Sevkiyat bilgileri</CardTitle>
              <CardDescription>Kayıt: {shipment.id}</CardDescription>
            </div>
            <Badge className={statusClassName(shipment.status)}>{shipment.status}</Badge>
          </div>
        </CardHeader>
        <CardContent className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <div className="rounded-xl bg-muted/60 p-4"><p className="text-xs font-semibold uppercase text-muted-foreground">Miktar</p><p className="mt-1 text-xl font-bold">{shipment.quantity.toLocaleString('tr-TR')} kg</p></div>
          <div className="rounded-xl bg-muted/60 p-4"><p className="text-xs font-semibold uppercase text-muted-foreground">Şerit Lot</p><p className="mt-1 font-bold">{shipment.stripLotNumber || '—'}</p></div>
          <div className="rounded-xl bg-muted/60 p-4"><p className="text-xs font-semibold uppercase text-muted-foreground">Operatör</p><p className="mt-1 font-bold">{shipment.operatorName}</p></div>
          <div className="rounded-xl bg-muted/60 p-4"><p className="text-xs font-semibold uppercase text-muted-foreground">Kayıt Tarihi</p><p className="mt-1 font-bold">{new Date(shipment.submissionTimestamp).toLocaleString('tr-TR')}</p></div>
        </CardContent>
      </Card>

      <div className="grid gap-3 md:grid-cols-2 lg:grid-cols-4">
        {stages.map(stage => (
          <Card key={stage.title} className={cn(stage.result === true && 'border-emerald-300', stage.result === false && 'border-red-300')}>
            <CardContent className="flex min-h-32 items-start gap-3 p-4">
              {stage.result === true ? <CheckCircle2 className="h-5 w-5 shrink-0 text-emerald-600" /> : stage.result === false ? <XCircle className="h-5 w-5 shrink-0 text-red-600" /> : <Clock3 className="h-5 w-5 shrink-0 text-muted-foreground" />}
              <div><p className="font-semibold">{stage.title}</p><p className="mt-2 text-sm">{stage.name || 'İşlem bekliyor'}</p>{stage.date && <p className="mt-1 text-xs text-muted-foreground">{new Date(stage.date).toLocaleString('tr-TR')}</p>}</div>
            </CardContent>
          </Card>
        ))}
      </div>

      {!!shipment.approvalHistory?.length && (
        <Card>
          <CardHeader><CardTitle>İşlem geçmişi</CardTitle></CardHeader>
          <CardContent className="space-y-3">
            {[...shipment.approvalHistory].sort((a, b) => b.timestamp.localeCompare(a.timestamp)).map(item => (
              <div key={item.id} className="flex flex-col gap-1 rounded-xl border p-4 sm:flex-row sm:items-center sm:justify-between">
                <div><p className="font-semibold">{item.userName} · {item.action}</p><p className="text-sm text-muted-foreground">{item.fromStatus} → {item.toStatus}{item.notes ? ` · ${item.notes}` : ''}</p></div>
                <div className="text-xs text-muted-foreground sm:text-right"><p>{new Date(item.timestamp).toLocaleString('tr-TR')}</p><p>{item.source === 'qr' ? 'QR üzerinden' : 'Liste üzerinden'}</p></div>
              </div>
            ))}
          </CardContent>
        </Card>
      )}

      <Dialog open={isReviewOpen} onOpenChange={open => !isSubmitting && setIsReviewOpen(open)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{decision === 'Reddet' ? 'Reddetme işlemini onaylayın' : decision === 'Beklemede' ? 'Sevkiyatı beklemeye alın' : currentStage?.conditional ? 'Şartlı kabulü onaylayın' : 'Onay işlemini tamamlayın'}</DialogTitle>
            <DialogDescription>{shipment.productName} · Lot {shipment.lotNumber}</DialogDescription>
          </DialogHeader>
          <div className="space-y-2 py-2">
            <Label htmlFor="qr-review-notes">Açıklama {decision === 'Reddet' && <span className="text-red-600">*</span>}</Label>
            <Textarea id="qr-review-notes" value={notes} onChange={event => setNotes(event.target.value)} placeholder={decision === 'Reddet' ? 'Reddetme nedenini yazın...' : 'İsteğe bağlı açıklama...'} rows={4} disabled={isSubmitting} />
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setIsReviewOpen(false)} disabled={isSubmitting}>İptal</Button>
            <Button onClick={submitReview} disabled={isSubmitting} variant={decision === 'Reddet' ? 'destructive' : 'default'}>{isSubmitting && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}İşlemi Kaydet</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
