
"use client";

import type {Metadata} from 'next';
import { Inter } from 'next/font/google';
import './globals.css';
import { Toaster } from "@/components/ui/toaster"
import { StoreProvider } from '@/lib/store';
import { useTheme } from "@/hooks/use-theme";

const inter = Inter({ subsets: ['latin'] });

// Since we're using a hook, we can't export metadata from here directly.
// This should be fine as we can handle the title in the head tag if needed.

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  // Initialize theme
  useTheme();

  return (
    <html lang="tr" suppressHydrationWarning>
       <head>
        <title>MEDEF DEFENCE ERP</title>
        <meta name="description" content="Üretim Takip - Üretim adetleri girebileceğimiz bir ERP sistemi" />
        <link rel="icon" href="https://i.hizliresim.com/14wt7gf.png" />
      </head>
      <body className={`${inter.className} antialiased`}>
          <StoreProvider>
            {children}
            <Toaster />
          </StoreProvider>
      </body>
    </html>
  );
}
