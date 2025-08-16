"use client"

export default function KaliteKontrolLayout({
  children,
}: {
  children: React.ReactNode
}) {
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
