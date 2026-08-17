"use client";

import * as React from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { ArrowLeft, Camera, CameraOff, ImageUp, Loader2, ScanLine } from 'lucide-react';

import { useToast } from '@/hooks/use-toast';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';

export default function CupShipmentQrScannerPage() {
  const router = useRouter();
  const { toast } = useToast();
  const scannerRef = React.useRef<import('html5-qrcode').Html5Qrcode | null>(null);
  const fileInputRef = React.useRef<HTMLInputElement | null>(null);
  const handledResultRef = React.useRef(false);
  const [isReady, setIsReady] = React.useState(false);
  const [isCameraActive, setIsCameraActive] = React.useState(false);
  const [isWorking, setIsWorking] = React.useState(false);

  const openDecodedShipment = React.useCallback(async (decodedText: string) => {
    if (handledResultRef.current) return;
    let targetPath: string | null = null;

    const compactPrefix = 'MEDEF:CUPORS:';
    if (decodedText.startsWith(compactPrefix)) {
      const token = decodedText.slice(compactPrefix.length).trim();
      if (/^[a-zA-Z0-9-]{16,64}$/.test(token)) {
        targetPath = `/cup-ors-sevkiyat/qr/${encodeURIComponent(token)}`;
      }
    } else {
      try {
        const decodedUrl = new URL(decodedText, window.location.origin);
        if (decodedUrl.origin === window.location.origin) {
          const shortUrlMatch = decodedUrl.pathname.match(/^\/q\/([^/]+)\/?$/);
          if (shortUrlMatch) {
            targetPath = `/cup-ors-sevkiyat/qr/${encodeURIComponent(decodeURIComponent(shortUrlMatch[1]))}`;
          } else if (/^\/cup-ors-sevkiyat\/qr\/[^/]+\/?$/.test(decodedUrl.pathname)) {
            targetPath = decodedUrl.pathname;
          }
        }
      } catch {
        targetPath = null;
      }
    }

    if (!targetPath) {
      toast({ title: 'Geçersiz QR kodu', description: 'Bu kod Cup-Örs sevkiyat sistemine ait değil.', variant: 'destructive' });
      return;
    }

    handledResultRef.current = true;
    try {
      if (scannerRef.current?.isScanning) await scannerRef.current.stop();
    } catch {
      // Kamera zaten durmuş olsa da sevkiyat ekranı açılabilir.
    }
    router.push(targetPath);
  }, [router, toast]);

  React.useEffect(() => {
    let disposed = false;
    void import('html5-qrcode').then(({ Html5Qrcode }) => {
      if (disposed) return;
      scannerRef.current = new Html5Qrcode('cup-shipment-qr-reader');
      setIsReady(true);
    }).catch(error => {
      console.error('QR okuyucu hazırlanamadı:', error);
      toast({ title: 'QR okuyucu açılamadı', description: 'Sayfayı yenileyip tekrar deneyin.', variant: 'destructive' });
    });

    return () => {
      disposed = true;
      const scanner = scannerRef.current;
      scannerRef.current = null;
      if (!scanner) return;
      void (scanner.isScanning ? scanner.stop() : Promise.resolve())
        .then(() => scanner.clear())
        .catch(() => undefined);
    };
  }, [toast]);

  const startCamera = async () => {
    if (!scannerRef.current || scannerRef.current.isScanning) return;
    setIsWorking(true);
    handledResultRef.current = false;
    try {
      await scannerRef.current.start(
        { facingMode: 'environment' },
        { fps: 10, qrbox: { width: 260, height: 260 }, aspectRatio: 1 },
        decodedText => void openDecodedShipment(decodedText),
        () => undefined,
      );
      setIsCameraActive(true);
    } catch (error) {
      console.error('Kamera başlatılamadı:', error);
      toast({ title: 'Kamera başlatılamadı', description: 'Kamera iznini ve cihaz ayarlarını kontrol edin.', variant: 'destructive' });
    } finally {
      setIsWorking(false);
    }
  };

  const stopCamera = async () => {
    if (!scannerRef.current?.isScanning) return;
    setIsWorking(true);
    try {
      await scannerRef.current.stop();
      setIsCameraActive(false);
    } finally {
      setIsWorking(false);
    }
  };

  const scanImage = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file || !scannerRef.current) return;
    setIsWorking(true);
    handledResultRef.current = false;
    try {
      if (scannerRef.current.isScanning) {
        await scannerRef.current.stop();
        setIsCameraActive(false);
      }
      const decodedText = await scannerRef.current.scanFile(file, true);
      await openDecodedShipment(decodedText);
    } catch (error) {
      console.error('QR görseli okunamadı:', error);
      toast({ title: 'QR kodu bulunamadı', description: 'Daha net ve yalnızca QR kodunu gösteren bir fotoğraf seçin.', variant: 'destructive' });
    } finally {
      setIsWorking(false);
    }
  };

  return (
    <div className="mx-auto max-w-3xl space-y-6 pb-12">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div><p className="mb-2 flex items-center gap-2 text-sm font-semibold text-primary"><ScanLine className="h-4 w-4" />Cup-Örs Sevkiyat</p><h1 className="text-3xl font-bold">QR Kodunu Tara</h1></div>
        <Button asChild variant="outline"><Link href="/cup-ors-sevkiyat"><ArrowLeft className="mr-2 h-4 w-4" />Listeye dön</Link></Button>
      </div>
      <Card>
        <CardHeader>
          <CardTitle>Sevkiyat onay ekranını açın</CardTitle>
          <CardDescription>Kamerayı etiketteki QR koduna yöneltin veya QR kodunun fotoğrafını seçin.</CardDescription>
        </CardHeader>
        <CardContent>
          <div id="cup-shipment-qr-reader" className="min-h-72 overflow-hidden rounded-xl border bg-slate-950" />
          <div className="mt-4 flex flex-wrap justify-center gap-3">
            {!isCameraActive ? (
              <Button onClick={startCamera} disabled={!isReady || isWorking}>
                {isWorking ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Camera className="mr-2 h-4 w-4" />}Kamerayı Başlat
              </Button>
            ) : (
              <Button onClick={stopCamera} disabled={isWorking} variant="outline">
                <CameraOff className="mr-2 h-4 w-4" />Kamerayı Durdur
              </Button>
            )}
            <input ref={fileInputRef} type="file" accept="image/*" className="sr-only" onChange={scanImage} />
            <Button variant="outline" disabled={!isReady || isWorking} onClick={() => fileInputRef.current?.click()}>
              <ImageUp className="mr-2 h-4 w-4" />QR Görseli Seç
            </Button>
          </div>
          <div className="mt-5 grid gap-3 sm:grid-cols-2">
            <div className="flex gap-3 rounded-xl bg-muted/60 p-4"><Camera className="h-5 w-5 shrink-0 text-primary" /><div><p className="font-semibold">Kamerayla tara</p><p className="text-sm text-muted-foreground">Kamera açıldığında kod otomatik okunur.</p></div></div>
            <div className="flex gap-3 rounded-xl bg-muted/60 p-4"><ImageUp className="h-5 w-5 shrink-0 text-primary" /><div><p className="font-semibold">Görselden tara</p><p className="text-sm text-muted-foreground">Cihazdaki QR fotoğrafını seçebilirsiniz.</p></div></div>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
