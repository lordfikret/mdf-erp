"use client"
import { usePathname } from 'next/navigation';
import { useStore } from '@/lib/store';
import { incomingQualityRoutes } from '@/lib/incoming-quality-permissions';

export default function KaliteKontrolLayout({
  children,
}: {
  children: React.ReactNode
}) {
  const pathname = usePathname();
  const { currentUser, hasPermission } = useStore();
  const permission = incomingQualityRoutes[pathname];
  if (!currentUser) return <div role="status">Yükleniyor…</div>;
  if (!permission || !hasPermission(permission)) return <div className="p-8 text-center">Bu sayfayı görüntülemek için yetkiniz bulunmuyor.</div>;
  if (pathname === '/kalite-kontrol/haftalik-rapor') return <div className="min-w-0">{children}</div>;
  return (
    <div className="flex flex-col gap-8">
        <div>
            <h1 className="text-3xl font-bold">Kalite Kontrol</h1>
            <p className="text-muted-foreground">
                Kalite kontrol süreçleri, testler ve analizler.
            </p>
        </div>
        <div className="mt-4">{children}</div>
    </div>
  )
}
