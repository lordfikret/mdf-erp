"use client"

export default function KalipZimbaLayout({
  children,
}: {
  children: React.ReactNode
}) {
  return (
    <div className="flex flex-col gap-8">
        <div>
            <h1 className="text-3xl font-bold">Kalıp / Zımba Takip</h1>
            <p className="text-muted-foreground">
                Üretim hatlarına göre kalıp ve zımbaların ömür döngüsünü takip edin ve raporlayın.
            </p>
        </div>
        <div className="mt-4">{children}</div>
    </div>
  )
}
