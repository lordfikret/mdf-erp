"use client"

import * as React from "react"
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card"
import { FileSpreadsheet } from "lucide-react"

export default function DetailedReportsPage() {

  return (
    <div className="flex flex-col gap-8">
      <div>
        <h1 className="text-3xl font-bold">Detaylı Raporlar</h1>
        <p className="text-muted-foreground">
          Üretim verilerini interaktif bir tablo üzerinde analiz edin, filtreleyin ve gruplayın.
        </p>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Üretim Analiz Tablosu</CardTitle>
          <CardDescription>
            Aşağıdaki tablo, tüm üretim verilerini birleştirerek detaylı analiz imkanı sunar. Sütun başlıklarına tıklayarak sıralama yapabilirsiniz.
          </CardDescription>
        </CardHeader>
        <CardContent>
           <div className="flex flex-col items-center justify-center rounded-lg border border-dashed p-12 text-center h-[400px]">
                <FileSpreadsheet className="h-12 w-12 text-muted-foreground" />
                <h3 className="mt-4 text-lg font-semibold">Geliştirme Aşamasında</h3>
                <p className="mt-2 text-sm text-muted-foreground">
                    Bu interaktif rapor tablosu yakında burada olacak.
                </p>
            </div>
        </CardContent>
      </Card>
    </div>
  )
}
