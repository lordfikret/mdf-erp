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
        </div>
        <div className="mt-4">{children}</div>
    </div>
  )
}
