import type {Metadata} from 'next';
import { Inter } from 'next/font/google';
import './globals.css';
import { Toaster } from "@/components/ui/toaster"
import { StoreProvider } from '@/lib/store';
import { ThemeProvider } from '@/components/theme-provider';
import { PushAccountGuard } from '@/components/task-notification-bell';

const inter = Inter({ subsets: ['latin'] });

export const metadata: Metadata = {
  title: "MEDEF DEFENCE ERP",
  description: "Üretim Takip - Üretim adetleri girebileceğimiz bir ERP sistemi",
  manifest: '/manifest.webmanifest',
  appleWebApp: { capable: true, title: 'MEDEF ERP', statusBarStyle: 'default' },
  icons: {
    icon: 'https://i.hizliresim.com/14wt7gf.png',
    apple: '/api/notifications/icon?size=180',
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="tr" suppressHydrationWarning>
      <body className={`${inter.className} antialiased`}>
        <ThemeProvider>
          <StoreProvider>
            <PushAccountGuard />
            {children}
            <Toaster />
          </StoreProvider>
        </ThemeProvider>
      </body>
    </html>
  );
}
