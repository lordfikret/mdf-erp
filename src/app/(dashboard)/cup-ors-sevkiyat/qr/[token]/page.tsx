"use client";

import * as React from 'react';
import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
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
  const router = useRouter();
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
      router.replace('/cup-ors-sevkiyat/qr-tara?auto=1');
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
      <div className="mx-auto w-full max-w-xl px-2 py-6 sm:px-0 sm:py-10">
        <Card className="border-red-200">
          <CardHeader className="p-4 text-center sm:p-6">
            <ShieldAlert className="mx-auto h-12 w-12 text-red-600" />
            <CardTitle>QR kod doğrulanamadı</CardTitle>
            <CardDescription className="text-xs sm:text-sm">{loadError}</CardDescription>
          </CardHeader>
          <CardContent className="flex justify-center p-4 pt-0 sm:p-6 sm:pt-0">
            <Button asChild variant="outline" size="sm"><Link href="/cup-ors-sevkiyat"><ArrowLeft className="mr-2 h-4 w-4" />Sevkiyatlara dön</Link></Button>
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
    <div className="mx-auto w-full max-w-5xl space-y-3 overflow-x-hidden px-2 pb-6 sm:space-y-4 sm:px-0 sm:pb-10">
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <div className="mb-1 flex items-center gap-1.5 text-xs font-semibold text-primary sm:text-sm"><QrCode className="h-3.5 w-3.5 sm:h-4 sm:w-4" />QR Sevkiyat Onayı</div>
          <h1 className="truncate text-xl font-bold sm:text-3xl">{shipment.productName}</h1>
          <p className="truncate text-xs text-muted-foreground sm:text-sm">Lot {shipment.lotNumber}</p>
        </div>
        <Button asChild variant="outline" size="sm" className="h-8 shrink-0 px-2 sm:h-9 sm:px-3">
          <Link href="/cup-ors-sevkiyat" aria-label="Listeye dön"><ArrowLeft className="h-4 w-4 sm:mr-2" /><span className="sr-only sm:not-sr-only">Listeye dön</span></Link>
        </Button>
      </div>

      <Card className="overflow-hidden border-primary/30 shadow-sm">
        <div className="h-1 bg-primary" />
        <CardHeader className="space-y-1 p-3 pb-2 sm:p-5 sm:pb-3">
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0">
              <CardTitle className="text-base sm:text-lg">{currentStage?.name}</CardTitle>
              <CardDescription className="text-xs leading-4 sm:text-sm">
            {currentStage?.allowed ? 'Yetkinize uygun işlemi seçin. Kayıt öncesinde son durum tekrar kontrol edilir.' : shipment.status === 'Onaylandı' || shipment.status === 'Reddedildi' ? 'Bu sevkiyatın onay süreci tamamlandı.' : 'Bu aşama için işlem yetkiniz bulunmuyor.'}
              </CardDescription>
            </div>
            <Badge className={cn('max-w-[46%] shrink-0 whitespace-normal px-2 py-1 text-center text-[10px] leading-3 sm:text-xs', statusClassName(shipment.status))}>{shipment.status}</Badge>
          </div>
        </CardHeader>
        <CardContent className="space-y-3 p-3 pt-0 sm:space-y-5 sm:p-5 sm:pt-0">
          {currentStage?.allowed && (
            <div className="grid grid-cols-3 gap-2">
              <Button onClick={() => openReview('Onaylandı')} className="h-9 min-w-0 px-1.5 text-[11px] sm:h-10 sm:px-3 sm:text-sm"><CheckCircle2 className="mr-1 h-4 w-4 shrink-0 sm:mr-2" /><span className="sm:hidden">{currentStage.conditional ? 'Şartlı' : 'Kabul'}</span><span className="hidden sm:inline">{currentStage.conditional ? 'Şartlı Kabul Et' : 'Kabul Et'}</span></Button>
              <Button onClick={() => openReview('Reddet')} variant="destructive" className="h-9 min-w-0 px-1.5 text-[11px] sm:h-10 sm:px-3 sm:text-sm"><XCircle className="mr-1 h-4 w-4 shrink-0 sm:mr-2" /><span className="sm:hidden">Reddet</span><span className="hidden sm:inline">{currentStage.conditional ? 'Kesin Reddet' : 'Reddet'}</span></Button>
              {currentStage.canHold && shipment.status !== 'Beklemede' && <Button onClick={() => openReview('Beklemede')} variant="outline" className="h-9 min-w-0 px-1.5 text-[11px] sm:h-10 sm:px-3 sm:text-sm"><Clock3 className="mr-1 h-4 w-4 shrink-0 sm:mr-2" /><span className="sm:hidden">Beklet</span><span className="hidden sm:inline">Beklemeye Al</span></Button>}
            </div>
          )}

          <div className="border-t pt-3 sm:pt-4">
            <p className="mb-2 text-xs font-semibold sm:mb-3 sm:text-sm">Açıklama / Notlar</p>
            {shipmentNotes.length ? (
              <div className="grid gap-2 sm:grid-cols-2">
                {shipmentNotes.map(item => (
                  <div key={item.title} className="rounded-lg bg-muted/60 px-3 py-2">
                    <p className="text-[10px] font-semibold uppercase leading-3 text-muted-foreground">{item.title}</p>
                    <p className="mt-1 whitespace-pre-wrap text-xs leading-4 sm:text-sm">{item.value}</p>
                  </div>
                ))}
              </div>
            ) : (
              <p className="text-xs text-muted-foreground sm:text-sm">Bu sevkiyat için henüz açıklama veya not girilmemiş.</p>
            )}
          </div>
        </CardContent>
      </Card>

      <Card className="overflow-hidden">
        <div className="h-1 bg-primary" />
        <CardHeader className="p-3 pb-2 sm:p-5 sm:pb-3">
          <div className="flex items-start justify-between gap-2">
            <div>
              <CardTitle className="text-base sm:text-lg">Sevkiyat bilgileri</CardTitle>
              <CardDescription className="max-w-[68vw] truncate text-[11px] sm:text-sm">Kayıt: {shipment.id}</CardDescription>
            </div>
          </div>
        </CardHeader>
        <CardContent className="grid grid-cols-2 gap-2 p-3 pt-0 sm:grid-cols-2 sm:gap-4 sm:p-5 sm:pt-0 lg:grid-cols-4">
          <div className="rounded-lg bg-muted/60 p-2.5 sm:rounded-xl sm:p-4"><p className="text-[10px] font-semibold uppercase leading-3 text-muted-foreground sm:text-xs">Miktar</p><p className="mt-1 text-base font-bold sm:text-xl">{shipment.quantity.toLocaleString('tr-TR')} kg</p></div>
          <div className="rounded-lg bg-muted/60 p-2.5 sm:rounded-xl sm:p-4"><p className="text-[10px] font-semibold uppercase leading-3 text-muted-foreground sm:text-xs">Şerit Lot</p><p className="mt-1 truncate text-sm font-bold sm:text-base">{shipment.stripLotNumber || '—'}</p></div>
          <div className="rounded-lg bg-muted/60 p-2.5 sm:rounded-xl sm:p-4"><p className="text-[10px] font-semibold uppercase leading-3 text-muted-foreground sm:text-xs">Operatör</p><p className="mt-1 truncate text-sm font-bold sm:text-base">{shipment.operatorName}</p></div>
          <div className="rounded-lg bg-muted/60 p-2.5 sm:rounded-xl sm:p-4"><p className="text-[10px] font-semibold uppercase leading-3 text-muted-foreground sm:text-xs">Kayıt Tarihi</p><p className="mt-1 text-xs font-bold leading-4 sm:text-base">{new Date(shipment.submissionTimestamp).toLocaleString('tr-TR')}</p></div>
        </CardContent>
      </Card>

      <div className="grid grid-cols-2 gap-2 sm:gap-3 md:grid-cols-2 lg:grid-cols-4">
        {stages.map(stage => (
          <Card key={stage.title} className={cn(stage.result === true && 'border-emerald-300', stage.result === false && 'border-red-300')}>
            <CardContent className="flex min-h-0 items-start gap-2 p-2.5 sm:min-h-32 sm:gap-3 sm:p-4">
              {stage.result === true ? <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600 sm:h-5 sm:w-5" /> : stage.result === false ? <XCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-600 sm:h-5 sm:w-5" /> : <Clock3 className="mt-0.5 h-4 w-4 shrink-0 text-muted-foreground sm:h-5 sm:w-5" />}
              <div className="min-w-0"><p className="truncate text-xs font-semibold sm:text-sm">{stage.title}</p><p className="mt-1 truncate text-xs sm:mt-2 sm:text-sm">{stage.name || 'İşlem bekliyor'}</p>{stage.date && <p className="mt-1 text-[10px] leading-3 text-muted-foreground sm:text-xs">{new Date(stage.date).toLocaleString('tr-TR')}</p>}</div>
            </CardContent>
          </Card>
        ))}
      </div>

      {!!shipment.approvalHistory?.length && (
        <Card>
          <CardHeader className="p-3 pb-2 sm:p-5 sm:pb-3"><CardTitle className="text-base sm:text-lg">İşlem geçmişi</CardTitle></CardHeader>
          <CardContent className="space-y-2 p-3 pt-0 sm:space-y-3 sm:p-5 sm:pt-0">
            {[...shipment.approvalHistory].sort((a, b) => b.timestamp.localeCompare(a.timestamp)).map(item => (
              <div key={item.id} className="flex flex-col gap-1 rounded-lg border p-2.5 sm:rounded-xl sm:p-4 sm:flex-row sm:items-center sm:justify-between">
                <div><p className="text-xs font-semibold sm:text-sm">{item.userName} · {item.action}</p><p className="text-[11px] leading-4 text-muted-foreground sm:text-sm">{item.fromStatus} → {item.toStatus}{item.notes ? ` · ${item.notes}` : ''}</p></div>
                <div className="text-[10px] text-muted-foreground sm:text-right sm:text-xs"><p>{new Date(item.timestamp).toLocaleString('tr-TR')}</p><p>{item.source === 'qr' ? 'QR üzerinden' : 'Liste üzerinden'}</p></div>
              </div>
            ))}
          </CardContent>
        </Card>
      )}

      <Dialog open={isReviewOpen} onOpenChange={open => !isSubmitting && setIsReviewOpen(open)}>
        <DialogContent
          className="w-[calc(100%-1rem)] max-w-md rounded-xl p-4 sm:p-6"
          onOpenAutoFocus={event => event.preventDefault()}
        >
          <DialogHeader>
            <DialogTitle>{decision === 'Reddet' ? 'Reddetme işlemini onaylayın' : decision === 'Beklemede' ? 'Sevkiyatı beklemeye alın' : currentStage?.conditional ? 'Şartlı kabulü onaylayın' : 'Onay işlemini tamamlayın'}</DialogTitle>
            <DialogDescription>{shipment.productName} · Lot {shipment.lotNumber}</DialogDescription>
          </DialogHeader>
          <div className="space-y-2 py-1 sm:py-2">
            <Label htmlFor="qr-review-notes">Açıklama {decision === 'Reddet' && <span className="text-red-600">*</span>}</Label>
            <Textarea id="qr-review-notes" value={notes} onChange={event => setNotes(event.target.value)} placeholder={decision === 'Reddet' ? 'Reddetme nedenini yazın...' : 'İsteğe bağlı açıklama...'} rows={3} disabled={isSubmitting} />
          </div>
          <DialogFooter className="grid grid-cols-2 gap-2 sm:flex sm:justify-end">
            <Button variant="outline" className="w-full" onClick={() => setIsReviewOpen(false)} disabled={isSubmitting}>İptal</Button>
            <Button className="w-full" onClick={submitReview} disabled={isSubmitting} variant={decision === 'Reddet' ? 'destructive' : 'default'}>{isSubmitting && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}İşlemi Kaydet</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
