"use client"

export default function KapsulFabrikasiLayout({
  children,
}: {
  children: React.ReactNode
}) {
  return (
    <div className="flex flex-col gap-8">
        <div>
            <h1 className="text-3xl font-bold">Kapsül Fabrikası</h1>
            <p className="text-muted-foreground">
                kapsül fabrikası yönetimi ve üretim verileri takibi.
            </p>
        </div>
        <div className="mt-4">{children}</div>
    </div>
  )
}
