"use client"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";

export default function BalistikTestlerPage() {
  const iframeSrc = "https://docs.google.com/spreadsheets/d/e/2PACX-1vQZYeOJmWGTKQkzqesfC-7YZucAS5He33F7G4sUSlEr6XiyIoofHGfdcaFoKKw4Ig/pubhtml?gid=1034504234&single=true";

  return (
    <div className="flex flex-col gap-8">
        <div>
            <h1 className="text-3xl font-bold">Balistik Testler</h1>
            <p className="text-muted-foreground">
                Google E-Tablolar üzerinden paylaşılan balistik test verileri.
            </p>
        </div>
        <Card>
            <CardHeader>
                <CardTitle>Gömülü Balistik Test Veri Tablosu</CardTitle>
                <CardDescription>
                    Bu sayfada canlı balistik test verileri görüntülenmektedir.
                </CardDescription>
            </CardHeader>
            <CardContent>
                <iframe
                    src={iframeSrc}
                    className="w-full h-[calc(100vh-350px)] border rounded-md overflow-hidden"
                    title="Balistik Testler Google Sheet"
                ></iframe>
            </CardContent>
        </Card>
    </div>
  );
}
