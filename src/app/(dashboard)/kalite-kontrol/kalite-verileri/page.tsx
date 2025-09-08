"use client"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";

export default function KaliteVerileriPage() {
  const iframeSrc = "https://docs.google.com/spreadsheets/d/e/2PACX-1vRoICjVSp3tJceSKY3EBWhuAJNeOAw-4pfVAcs-NMToswOr0hJ-pINRB0HVY-0yACSXs3knNpb6w-2P/pubhtml?gid=542573811&single=true&widget=true&headers=false";

  return (
    <div className="flex flex-col gap-8">
        <div>
            <h1 className="text-3xl font-bold">Kalite Verileri</h1>
            <p className="text-muted-foreground">
                Google E-Tablolar üzerinden paylaşılan kalite kontrol verileri.
            </p>
        </div>
        <Card>
            <CardHeader>
                <CardTitle>Gömülü Kalite Veri Tablosu</CardTitle>
                <CardDescription>
                    Bu sayfada canlı kalite verileri görüntülenmektedir.
                </CardDescription>
            </CardHeader>
            <CardContent>
                <iframe
                    src={iframeSrc}
                    className="w-full h-[calc(100vh-350px)] border rounded-md overflow-hidden"
                    title="Kalite Verileri Google Sheet"
                ></iframe>
            </CardContent>
        </Card>
    </div>
  );
}
