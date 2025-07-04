import type {Metadata} from 'next';
import './globals.css';
import { Toaster } from "@/components/ui/toaster"
import { StoreProvider } from '@/lib/store';

export const metadata: Metadata = {
  title: 'Medef Defence ERP',
  description: 'Üretim adetleri girebileceğimiz bir ERP sistemi',
  icons: {
    icon: 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAABwAAAAcCAYAAAByDd+UAAAA2klEQVR4AWJwL/ChKx61EIxHLfw+URbAWx0TQQwCARTVEBM4wAMa1kE0oAAfawEDuIgG2utzv7jtbpIscFe8Nn/I7sCGiIQdxUAQRoP28YSCho4XzhvyJGiRAEXHOahb0BPNOCaicXRmAWUgLisWJqE+DGbvsgQkZCiac67lasUFBRWHbeIktYiguT/qp99OllHRfxe83kaB4lgadCyOTMTVu/46OedyF4koC+e5X/26inOx9O8Tbp4ZWnz0Emj2Wsy8ifnhTdQRHEHXXRuRIB8R23vDpxE1aiEAdsISmh/U1lgAAAAASUVORK5CYII=',
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
        <link href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700&display=swap" rel="stylesheet"></link>
      </head>
      <body className="font-body antialiased">
        <StoreProvider>
          {children}
        </StoreProvider>
        <Toaster />
      </body>
    </html>
  );
}
