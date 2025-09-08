
"use client"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";

export default function GoogleSheetsPage() {
  const iframeCode = `
<!--
  1. Google E-Tablolar'da Dosya > Paylaş > Web'de yayınla'ya gidin.
  2. "Yerleştir" sekmesini seçin.
  3. "Yayınla"ya tıklayın ve size verilen <iframe> kodunu kopyalayın.
  4. Aşağıdaki yorum satırlarını silip kopyaladığınız kodu buraya yapıştırın.
-->
<div class="w-full h-full flex items-center justify-center bg-muted/50 rounded-lg">
  <p class="text-muted-foreground">Google E-Tablolar yerleştirme kodunuzu buraya yapıştırın.</p>
</div>
  `;

  return (
    <div className="flex flex-col gap-8">
        <div>
            <h1 className="text-3xl font-bold">Google Tablolar Entegrasyonu</h1>
            <p className="text-muted-foreground">
                Google E-Tablolar'dan paylaştığınız tabloları burada görüntüleyin.
            </p>
        </div>
        <Card>
            <CardHeader>
                <CardTitle>Gömülü Tablo</CardTitle>
                <CardDescription>
                    Bu sayfadaki kodu düzenleyerek Google E-Tablolar'dan yayınladığınız bir tabloyu yerleştirebilirsiniz.
                </CardDescription>
            </CardHeader>
            <CardContent>
                <div 
                    className="w-full h-[calc(100vh-350px)] border rounded-md overflow-hidden"
                    dangerouslySetInnerHTML={{ __html: iframeCode }} 
                />
            </CardContent>
        </Card>
    </div>
  );
}
