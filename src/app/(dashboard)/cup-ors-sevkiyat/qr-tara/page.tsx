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
  const autoStartAttemptedRef = React.useRef(false);
  const [isReady, setIsReady] = React.useState(false);
  const [isCameraActive, setIsCameraActive] = React.useState(false);
  const [isWorking, setIsWorking] = React.useState(false);
  const [shouldAutoStart, setShouldAutoStart] = React.useState(false);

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

  const startCamera = React.useCallback(async () => {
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
      if (new URLSearchParams(window.location.search).get('auto') === '1') {
        window.history.replaceState(window.history.state, '', window.location.pathname);
      }
    } catch (error) {
      console.error('Kamera başlatılamadı:', error);
      toast({ title: 'Kamera başlatılamadı', description: 'Kamera iznini ve cihaz ayarlarını kontrol edin.', variant: 'destructive' });
    } finally {
      setIsWorking(false);
    }
  }, [openDecodedShipment, toast]);

  React.useEffect(() => {
    setShouldAutoStart(new URLSearchParams(window.location.search).get('auto') === '1');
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

  React.useEffect(() => {
    if (!isReady || !shouldAutoStart || autoStartAttemptedRef.current) return;
    autoStartAttemptedRef.current = true;
    void startCamera();
  }, [isReady, shouldAutoStart, startCamera]);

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
    <div className="mx-auto w-full max-w-3xl space-y-3 px-2 pb-6 sm:space-y-5 sm:px-0 sm:pb-10">
      <div className="flex items-center justify-between gap-2">
        <div className="min-w-0"><p className="mb-1 flex items-center gap-1.5 text-xs font-semibold text-primary sm:text-sm"><ScanLine className="h-4 w-4" />Cup-Örs Sevkiyat</p><h1 className="truncate text-xl font-bold sm:text-3xl">QR Kodunu Tara</h1></div>
        <Button asChild variant="outline" size="sm" className="shrink-0"><Link href="/cup-ors-sevkiyat"><ArrowLeft className="mr-1.5 h-4 w-4" />Geri Çık</Link></Button>
      </div>
      <Card>
        <CardHeader className="p-3 pb-2 sm:p-6 sm:pb-4">
          <CardTitle className="text-base sm:text-xl">Sevkiyat onay ekranını açın</CardTitle>
          <CardDescription className="text-xs sm:text-sm">Kamerayı QR koduna yöneltin veya kodun fotoğrafını seçin.</CardDescription>
        </CardHeader>
        <CardContent className="p-3 pt-0 sm:p-6 sm:pt-0">
          <div id="cup-shipment-qr-reader" className="min-h-[260px] overflow-hidden rounded-lg border bg-slate-950 sm:min-h-72 sm:rounded-xl" />
          <div className="mt-3 grid grid-cols-2 gap-2 sm:mt-4 sm:flex sm:flex-wrap sm:justify-center sm:gap-3">
            {!isCameraActive ? (
              <Button onClick={() => void startCamera()} disabled={!isReady || isWorking} className="min-w-0 px-2 text-xs sm:px-4 sm:text-sm">
                {isWorking ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Camera className="mr-2 h-4 w-4" />}Kamerayı Başlat
              </Button>
            ) : (
              <Button onClick={stopCamera} disabled={isWorking} variant="outline" className="min-w-0 px-2 text-xs sm:px-4 sm:text-sm">
                <CameraOff className="mr-2 h-4 w-4" />Kamerayı Durdur
              </Button>
            )}
            <input ref={fileInputRef} type="file" accept="image/*" className="sr-only" onChange={scanImage} />
            <Button variant="outline" disabled={!isReady || isWorking} onClick={() => fileInputRef.current?.click()} className="min-w-0 px-2 text-xs sm:px-4 sm:text-sm">
              <ImageUp className="mr-2 h-4 w-4" />QR Görseli Seç
            </Button>
          </div>
          <p className="mt-3 text-center text-[11px] text-muted-foreground sm:text-xs">Kod okunduğunda onay ekranı otomatik açılır.</p>
        </CardContent>
      </Card>
    </div>
  );
}
