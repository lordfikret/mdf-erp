"use client";

import * as React from "react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useToast } from "@/hooks/use-toast";
import { db } from "@/lib/firebase/config";
import { doc, getDoc, setDoc } from "firebase/firestore";
import { 
  Loader2, 
  FileSpreadsheet, 
  Save, 
  ExternalLink, 
  AlertCircle,
  HelpCircle,
  Settings2
} from "lucide-react";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";

export default function GoogleETabloPage() {
  const { toast } = useToast();
  const [sheetUrl, setSheetUrl] = React.useState<string>("");
  const [savedUrl, setSavedUrl] = React.useState<string>("");
  const [isLoading, setIsLoading] = React.useState<boolean>(true);
  const [isSaving, setIsSaving] = React.useState<boolean>(false);

  React.useEffect(() => {
    loadSettings();
  }, []);

  const loadSettings = async () => {
    setIsLoading(true);
    try {
      const docRef = doc(db, "qcSettings", "googleSheets");
      const docSnap = await getDoc(docRef);
      if (docSnap.exists()) {
        const url = docSnap.data().url || "";
        setSheetUrl(url);
        setSavedUrl(url);
      }
    } catch (e) {
      console.error("Ayarlar yüklenemedi:", e);
    } finally {
      setIsLoading(false);
    }
  };

  const handleSaveSettings = async () => {
    setIsSaving(true);
    try {
      const docRef = doc(db, "qcSettings", "googleSheets");
      await setDoc(docRef, { 
        url: sheetUrl,
        updatedAt: new Date().toISOString()
      });
      setSavedUrl(sheetUrl);
      toast({
        title: "Başarılı",
        description: "Google E-Tablo bağlantısı kaydedildi."
      });
    } catch (e: any) {
      console.error("Kaydetme hatası:", e);
      toast({
        title: "Hata",
        description: "Ayarlar kaydedilemedi: " + e.message,
        variant: "destructive"
      });
    } finally {
      setIsSaving(false);
    }
  };

  // Google Sheets url'sini embed formatına dönüştüren yardımcı fonksiyon
  const getEmbedUrl = (url: string) => {
    if (!url) return "";
    try {
      // Örn: https://docs.google.com/spreadsheets/d/1BxiMVs0XRA5nFMdKv1a6eqw1Fp5b/edit#gid=0
      // veya: https://docs.google.com/spreadsheets/d/1BxiMVs0XRA5nFMdKv1a6eqw1Fp5b/edit?usp=sharing
      const matches = url.match(/\/d\/([a-zA-Z0-9-_]+)/);
      if (matches && matches[1]) {
        const spreadsheetId = matches[1];
        // embed/edit modu için link oluşturma (RM veya grid parametreleri eklenebilir)
        return `https://docs.google.com/spreadsheets/d/${spreadsheetId}/edit?rm=minimal`;
      }
    } catch (e) {
      console.error("URL parse hatası:", e);
    }
    return url;
  };

  const embedUrl = React.useMemo(() => getEmbedUrl(savedUrl), [savedUrl]);

  if (isLoading) {
    return (
      <div className="flex h-[calc(100vh-200px)] w-full items-center justify-center">
        <Loader2 className="h-8 w-8 animate-spin text-primary" />
      </div>
    );
  }

  return (
    <div className="space-y-6 pb-12">
      {/* BAŞLIK KARTALARI VE AYAR PANELİ */}
      <Card className="border-slate-200 bg-white shadow-sm">
        <CardHeader className="pb-4">
          <CardTitle className="text-xl font-bold flex items-center gap-2 text-emerald-600">
            <FileSpreadsheet className="h-5 w-5" /> Entegre Google E-Tablo Modülü
          </CardTitle>
          <CardDescription>
            Kalite kontrol formlarınızı Google E-Tablolar'da yönetin ve doğrudan web sitesi içinden veri girişi yapın.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          
          {/* LİNK GİRİŞ ALANI */}
          <div className="flex flex-col md:flex-row gap-3 items-end">
            <div className="flex-1 space-y-1.5">
              <Label htmlFor="sheet-url" className="text-xs font-semibold text-slate-700">Google Sheets Paylaşım Bağlantısı (URL)</Label>
              <Input 
                id="sheet-url"
                value={sheetUrl} 
                onChange={(e) => setSheetUrl(e.target.value)} 
                placeholder="https://docs.google.com/spreadsheets/d/.../edit?usp=sharing"
                className="bg-white text-xs"
              />
            </div>
            <div className="flex gap-2">
              <Button 
                onClick={handleSaveSettings} 
                className="bg-emerald-600 hover:bg-emerald-700 text-white font-semibold text-xs"
                disabled={isSaving}
              >
                {isSaving ? <Loader2 className="h-3.5 w-3.5 animate-spin mr-1.5" /> : <Save className="h-3.5 w-3.5 mr-1.5" />}
                Bağlantıyı Güncelle
              </Button>
              {savedUrl && (
                <Button 
                  variant="outline" 
                  onClick={() => window.open(savedUrl, "_blank")}
                  className="border-slate-200 text-xs"
                >
                  <ExternalLink className="h-3.5 w-3.5 mr-1.5" />
                  Dışarıda Aç
                </Button>
              )}
            </div>
          </div>

          {/* TALİMAT ALERTI */}
          <Alert className="bg-amber-50/50 border-amber-200 text-amber-900">
            <AlertCircle className="h-4 w-4 text-amber-600" />
            <AlertTitle className="font-semibold text-xs text-amber-800">Önemli Kurulum Talimatı</AlertTitle>
            <AlertDescription className="text-[11px] leading-relaxed mt-1">
              Google E-Tablo'nun web sitesi içinden **düzenlenebilir (edit) olması için**:
              <ol className="list-decimal pl-4 mt-1 space-y-0.5">
                <li>Google E-Tablonuzu açın ve sağ üstteki **Paylaş (Share)** butonuna tıklayın.</li>
                <li>Genel erişim ayarlarını **&quot;Bağlantıya sahip olan herkes - Düzenleyen (Anyone with link - Editor)&quot;** olarak değiştirin.</li>
                <li>Yukarıdaki tarayıcı adresini kopyalayarak buraya yapıştırın ve bağlantıyı güncelleyin.</li>
              </ol>
            </AlertDescription>
          </Alert>

        </CardContent>
      </Card>

      {/* EMBED GÖSTERİM ALANI */}
      {embedUrl ? (
        <Card className="border-slate-200 shadow-sm overflow-hidden">
          <CardContent className="p-0">
            <iframe 
              src={embedUrl}
              className="w-full border-none"
              style={{ height: "calc(100vh - 360px)", minHeight: "550px" }}
              allowFullScreen
            />
          </CardContent>
        </Card>
      ) : (
        <Card className="border-slate-200 border-dashed border-2 bg-slate-50/50">
          <CardContent className="flex flex-col items-center justify-center py-20 text-center space-y-3">
            <FileSpreadsheet className="h-12 w-12 text-slate-300" />
            <div className="space-y-1">
              <p className="font-semibold text-slate-600 text-sm">Google E-Tablo Bağlantısı Bulunmuyor</p>
              <p className="text-slate-400 text-xs max-w-sm">
                Arayüzü kullanabilmek için lütfen yukarıdaki alana düzenleme yetkisi verilmiş bir Google E-Tablo linki ekleyin.
              </p>
            </div>
          </CardContent>
        </Card>
      )}
    </div>
  );
}
