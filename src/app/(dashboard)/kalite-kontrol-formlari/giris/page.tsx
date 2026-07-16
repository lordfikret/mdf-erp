"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { useStore } from "@/lib/store";
import { useToast } from "@/hooks/use-toast";
import { Card, CardContent, CardDescription, CardHeader, CardTitle, CardFooter } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { 
  Loader2, 
  ClipboardCheck, 
  Printer, 
  Calendar as CalendarIcon, 
  AlertTriangle, 
  Wand2, 
  CheckCircle2, 
  XCircle, 
  Lock, 
  Unlock 
} from "lucide-react";
import { collection, addDoc, doc, setDoc, query, where, getDocs } from "firebase/firestore";
import { db } from "@/lib/firebase/config";

export default function QualityControlDataEntry() {
  const { currentUser, hasPermission, dataLoaded } = useStore();
  const { toast } = useToast();
  const router = useRouter();

  // --- SECURE ROUTE CHECK ---
  React.useEffect(() => {
    if (dataLoaded.users && !hasPermission('view_qc_records')) {
      toast({
        title: "Yetkisiz Erişim",
        description: "Kalite Kontrol Verileri sayfasını görüntüleme yetkiniz bulunmamaktadır.",
        variant: "destructive"
      });
      router.replace("/dashboard");
    }
  }, [dataLoaded, hasPermission, router, toast]);

  // --- STATE ---
  const [sheets, setSheets] = React.useState<string[]>([]);
  const [selectedSheet, setSelectedSheet] = React.useState<string>("");
  const [controlHours, setControlHours] = React.useState<string[]>([]);
  const [parameters, setParameters] = React.useState<any[]>([]);
  
  const [selectedDate, setSelectedDate] = React.useState<string>(new Date().toISOString().split('T')[0]);
  const [selectedShift, setSelectedShift] = React.useState<string>("Vardiya 1");
  const [selectedHour, setSelectedHour] = React.useState<string>("");
  
  // Ölçüm girişlerini tutan state: { [paramId]: { min: string, max: string } }
  const [measurements, setMeasurements] = React.useState<{ [key: string]: { min: string; max: string } }>({});
  
  const [isLoading, setIsLoading] = React.useState<boolean>(false);
  const [isSaving, setIsSaving] = React.useState<boolean>(false);

  // --- LOAD SHEETS ---
  React.useEffect(() => {
    async function loadSheets() {
      setIsLoading(true);
      try {
        const res = await fetch('/api/quality-control/parse-template');
        const data = await res.json();
        if (data.sheets) {
          setSheets(data.sheets);
          // Varsayılan olarak ilk sayfayı seç
          if (data.sheets.length > 0) {
            setSelectedSheet(data.sheets[0]);
          }
        }
      } catch (err: any) {
        toast({
          title: "Hata",
          description: "Şablon sayfaları yüklenirken hata oluştu: " + err.message,
          variant: "destructive"
        });
      } finally {
        setIsLoading(false);
      }
    }
    loadSheets();
  }, [toast]);

  // --- LOAD SHEET PARAMETERS & HOURS ---
  React.useEffect(() => {
    if (!selectedSheet) return;
    async function loadSheetDetails() {
      setIsLoading(true);
      try {
        const res = await fetch(`/api/quality-control/parse-template?sheet=${encodeURIComponent(selectedSheet)}`);
        const data = await res.json();
        if (data.controlHours && data.parameters) {
          setControlHours(data.controlHours);
          setParameters(data.parameters);
          
          // Varsayılan olarak ilk saati seç
          if (data.controlHours.length > 0) {
            setSelectedHour(data.controlHours[0]);
          }

          // Önceki kayıtları veritabanından çek ve doldur
          await fetchExistingMeasurements(selectedSheet, selectedDate, selectedShift, data.parameters);
        }
      } catch (err: any) {
        toast({
          title: "Hata",
          description: "Sayfa detayları yüklenirken hata oluştu: " + err.message,
          variant: "destructive"
        });
      } finally {
        setIsLoading(false);
      }
    }
    loadSheetDetails();
  }, [selectedSheet, selectedDate, selectedShift]);

  // --- FETCH EXISTING RECORD FOR DATE/SHIFT ---
  const fetchExistingMeasurements = async (sheet: string, date: string, shift: string, params: any[]) => {
    try {
      const q = query(
        collection(db, "qualityControlRecords"),
        where("sheetName", "==", sheet),
        where("date", "==", date),
        where("shift", "==", shift)
      );
      const querySnapshot = await getDocs(q);
      
      const newMeasurements: any = {};
      // İlklendir
      params.forEach(p => {
        newMeasurements[p.id] = { min: "", max: "" };
      });

      if (!querySnapshot.empty) {
        const recordData = querySnapshot.docs[0].data();
        if (recordData.measurements) {
          // İlgili saatteki verileri state'e doldur
          params.forEach(p => {
            const hourData = recordData.measurements[selectedHour]?.[p.id];
            newMeasurements[p.id] = {
              min: hourData?.min || "",
              max: hourData?.max || ""
            };
          });
        }
      }
      setMeasurements(newMeasurements);
    } catch (err) {
      console.error("Mevcut veriler yüklenirken hata:", err);
    }
  };

  // Seçilen saat değiştikçe mevcut verileri tekrar oku
  React.useEffect(() => {
    if (parameters.length > 0 && selectedSheet) {
      fetchExistingMeasurements(selectedSheet, selectedDate, selectedShift, parameters);
    }
  }, [selectedHour]);

  // --- TOLERANCE HELPER ---
  const parseToleranceRange = (tolerance: string) => {
    if (!tolerance) return null;
    // Format: "7.96- 8,10" veya "9.00 - 9.02" vb.
    const rangeRegex = /([0-9.,]+)\s*-\s*([0-9.,]+)/;
    const match = tolerance.match(rangeRegex);
    if (match) {
      const min = parseFloat(match[1].replace(',', '.'));
      const max = parseFloat(match[2].replace(',', '.'));
      return { min, max };
    }
    return null;
  };

  const isWithinTolerance = (valStr: string, tolerance: string) => {
    if (!valStr || !tolerance) return true;
    const val = parseFloat(valStr.replace(',', '.'));
    if (isNaN(val)) return true; // Sayısal değilse hata gösterme (görsel kontroller için)

    const range = parseToleranceRange(tolerance);
    if (range) {
      return val >= range.min && val <= range.max;
    }
    return true;
  };

  // --- AUTO FILL VALUES ---
  const handleAutoFill = () => {
    if (!hasPermission('use_qc_autofill')) {
      toast({
        title: "Yetkisiz İşlem",
        description: "Limitler dahilinde otomatik doldurma yetkiniz bulunmamaktadır.",
        variant: "destructive"
      });
      return;
    }

    const updated = { ...measurements };
    parameters.forEach(p => {
      const range = parseToleranceRange(p.tolerance);
      if (range) {
        // Tolerans aralığında rastgele mantıklı sayılar üret
        const rangeDiff = range.max - range.min;
        const randomMin = range.min + (Math.random() * (rangeDiff * 0.4)); // Min limitine yakın
        const randomMax = range.max - (Math.random() * (rangeDiff * 0.4)); // Max limitine yakın
        
        updated[p.id] = {
          min: randomMin.toFixed(2).replace('.', ','),
          max: randomMax.toFixed(2).replace('.', ',')
        };
      } else {
        // Eğer sayısal aralık değilse (örn: Uniform/Aynı yapıda, Pitting çukurlaşma vb. görsel kontroller)
        // Tolerans alanındaki metni doğrudan doldur
        const fallbackText = p.tolerance || "Tamam";
        updated[p.id] = {
          min: fallbackText,
          max: fallbackText
        };
      }
    });

    setMeasurements(updated);
    toast({
      title: "Otomatik Dolduruldu",
      description: "Tolerans limitleri dahilinde ölçüm değerleri otomatik üretildi.",
    });
  };

  // --- VALUE CHANGE ---
  const handleValueChange = (paramId: string, field: 'min' | 'max', value: string) => {
    setMeasurements(prev => ({
      ...prev,
      [paramId]: {
        ...prev[paramId],
        [field]: value
      }
    }));
  };

  // --- SAVE RECORD ---
  const handleSave = async () => {
    if (!hasPermission('add_qc_record')) {
      toast({
        title: "Yetkisiz İşlem",
        description: "Yeni ölçüm kaydetme yetkiniz bulunmamaktadır.",
        variant: "destructive"
      });
      return;
    }

    setIsSaving(true);
    try {
      // Önce bu tarih, vardiya ve proses için veritabanında kayıt var mı kontrol et
      const q = query(
        collection(db, "qualityControlRecords"),
        where("sheetName", "==", selectedSheet),
        where("date", "==", selectedDate),
        where("shift", "==", selectedShift)
      );
      const querySnapshot = await getDocs(q);
      
      let docId = "";
      let existingMeasurements: any = {};

      if (!querySnapshot.empty) {
        const docSnap = querySnapshot.docs[0];
        docId = docSnap.id;
        existingMeasurements = docSnap.data().measurements || {};
      }

      // Mevcut seçili saate ait girişleri birleştir
      const currentHourData: any = {};
      Object.entries(measurements).forEach(([paramId, val]) => {
        currentHourData[paramId] = {
          min: val.min,
          max: val.max
        };
      });

      const updatedMeasurements = {
        ...existingMeasurements,
        [selectedHour]: currentHourData
      };

      const recordData = {
        sheetName: selectedSheet,
        date: selectedDate,
        shift: selectedShift,
        measurements: updatedMeasurements,
        updatedAt: new Date().toISOString(),
        updatedBy: currentUser?.email || "Bilinmeyen Kullanıcı"
      };

      if (docId) {
        // Güncelle
        await setDoc(doc(db, "qualityControlRecords", docId), recordData, { merge: true });
      } else {
        // Yeni Ekle
        await addDoc(collection(db, "qualityControlRecords"), {
          ...recordData,
          createdAt: new Date().toISOString(),
          createdBy: currentUser?.email || "Bilinmeyen Kullanıcı"
        });
      }

      toast({
        title: "Başarılı",
        description: `"${selectedHour}" saati ölçüm verileri başarıyla kaydedildi.`,
      });

    } catch (err: any) {
      toast({
        title: "Hata",
        description: "Veriler kaydedilirken hata oluştu: " + err.message,
        variant: "destructive"
      });
    } finally {
      setIsSaving(false);
    }
  };

  // --- RENDER ---
  return (
    <div className="space-y-6 p-1">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h1 className="text-3xl font-extrabold tracking-tight text-slate-900 dark:text-slate-50">
            Kalite Kontrol Form Girişi
          </h1>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            Ölçüm sonuçlarını 2 saatte bir dikey kilitli modda hızlıca girin.
          </p>
        </div>
      </div>

      {/* Üst Seçim Kartı */}
      <Card className="shadow-md border-slate-100 dark:border-slate-800">
        <CardHeader className="py-4 bg-slate-50/50 dark:bg-slate-900/30 border-b">
          <CardTitle className="text-sm font-semibold flex items-center gap-2">
            <ClipboardCheck className="h-4 w-4 text-primary" />
            Parametre Seçimleri
          </CardTitle>
        </CardHeader>
        <CardContent className="p-4 grid grid-cols-1 md:grid-cols-3 gap-4">
          <div className="space-y-1.5">
            <Label className="text-xs font-semibold text-slate-600 dark:text-slate-400">Proses / Departman</Label>
            <Select value={selectedSheet} onValueChange={setSelectedSheet} disabled={isLoading}>
              <SelectTrigger>
                <SelectValue placeholder="Proses seçin..." />
              </SelectTrigger>
              <SelectContent>
                {sheets.map(name => (
                  <SelectItem key={name} value={name}>{name}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div className="space-y-1.5">
            <Label className="text-xs font-semibold text-slate-600 dark:text-slate-400">Tarih</Label>
            <Input 
              type="date" 
              value={selectedDate} 
              onChange={(e) => setSelectedDate(e.target.value)} 
              disabled={isLoading}
            />
          </div>

          <div className="space-y-1.5">
            <Label className="text-xs font-semibold text-slate-600 dark:text-slate-400">Vardiya</Label>
            <Select value={selectedShift} onValueChange={setSelectedShift} disabled={isLoading}>
              <SelectTrigger>
                <SelectValue placeholder="Vardiya seçin..." />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="Vardiya 1">Vardiya 1 (08:00 - 16:00)</SelectItem>
                <SelectItem value="Vardiya 2">Vardiya 2 (16:00 - 00:00)</SelectItem>
                <SelectItem value="Vardiya 3">Vardiya 3 (00:00 - 08:00)</SelectItem>
              </SelectContent>
            </Select>
          </div>
        </CardContent>
      </Card>

      {/* Kontrol Saati Seçim Adımı */}
      {controlHours.length > 0 && (
        <div className="space-y-2">
          <Label className="text-xs font-bold text-slate-600 dark:text-slate-400 uppercase tracking-wider">
            Aktif Ölçüm Saati Seçin
          </Label>
          <div className="grid grid-cols-2 sm:grid-cols-4 md:grid-cols-6 lg:grid-cols-8 gap-2">
            {controlHours.map(hour => (
              <Button
                key={hour}
                variant={selectedHour === hour ? "default" : "outline"}
                className={`h-11 font-bold text-xs transition-all ${
                  selectedHour === hour 
                    ? "bg-primary text-white shadow-md scale-[1.02]" 
                    : "hover:bg-slate-100 dark:hover:bg-slate-800"
                }`}
                onClick={() => setSelectedHour(hour)}
                disabled={isLoading}
              >
                {hour} Kontrolü
              </Button>
            ))}
          </div>
        </div>
      )}

      {/* Ana Ölçüm Tablosu */}
      <Card className="shadow-lg border-slate-200 dark:border-slate-800">
        <CardHeader className="py-4 bg-slate-50 dark:bg-slate-900/50 border-b flex flex-row items-center justify-between">
          <div>
            <CardTitle className="text-base font-bold flex items-center gap-2">
              <Unlock className="h-4 w-4 text-emerald-500" />
              <span>{selectedSheet} - {selectedHour} Kontrolü Ölçü Tablosu</span>
            </CardTitle>
            <CardDescription className="text-xs mt-1">
              Sadece seçili saatteki ölçümleri girin. Diğer saatlerin verileri otomatik kilitlenir.
            </CardDescription>
          </div>

          {hasPermission('use_qc_autofill') && (
            <Button 
              onClick={handleAutoFill} 
              variant="outline" 
              size="sm" 
              className="text-xs font-bold bg-amber-50 hover:bg-amber-100 text-amber-700 border-amber-200 dark:bg-amber-950/20 dark:hover:bg-amber-950/30 dark:text-amber-400"
            >
              <Wand2 className="mr-1.5 h-3.5 w-3.5" />
              Otomatik Doldur
            </Button>
          )}
        </CardHeader>
        
        <CardContent className="p-0 overflow-x-auto">
          {isLoading ? (
            <div className="flex h-60 w-full items-center justify-center">
              <Loader2 className="h-8 w-8 animate-spin text-primary" />
            </div>
          ) : parameters.length === 0 ? (
            <div className="flex h-40 w-full items-center justify-center text-slate-500">
              Bu sayfada tanımlı parametre bulunamadı.
            </div>
          ) : (
            <table className="w-full text-left border-collapse min-w-[700px]">
              <thead>
                <tr className="bg-slate-100/80 dark:bg-slate-800/40 text-[11px] font-bold text-slate-700 dark:text-slate-300 border-b border-slate-200 dark:border-slate-800">
                  <th className="py-2.5 px-4 w-[25%]">Kontrol Noktası (Parametre)</th>
                  <th className="py-2.5 px-2 text-center w-[10%]">Makine No</th>
                  <th className="py-2.5 px-2 text-center w-[10%]">Tolerans</th>
                  <th className="py-2.5 px-3 w-[15%]">Ekipman</th>
                  <th className="py-2.5 px-3 text-center bg-primary/5 dark:bg-primary/10 w-[20%] font-extrabold border-x border-slate-200 dark:border-slate-800">
                    {selectedHour} - MİN DEĞER
                  </th>
                  <th className="py-2.5 px-3 text-center bg-primary/5 dark:bg-primary/10 w-[20%] font-extrabold border-r border-slate-200 dark:border-slate-800">
                    {selectedHour} - MAX DEĞER
                  </th>
                </tr>
              </thead>
              <tbody>
                {parameters.map((p, idx) => {
                  const valMin = measurements[p.id]?.min || "";
                  const valMax = measurements[p.id]?.max || "";

                  const minOk = isWithinTolerance(valMin, p.tolerance);
                  const maxOk = isWithinTolerance(valMax, p.tolerance);

                  return (
                    <tr 
                      key={p.id} 
                      className={`border-b border-slate-100 dark:border-slate-800/50 hover:bg-slate-50/50 dark:hover:bg-slate-800/10 text-xs transition-colors ${
                        idx % 2 === 1 ? "bg-slate-50/30 dark:bg-slate-800/5" : ""
                      }`}
                    >
                      <td className="py-2 px-4 font-semibold text-slate-800 dark:text-slate-200 whitespace-pre-line">
                        {p.paramName}
                      </td>
                      <td className="py-2 px-2 text-center text-slate-600 dark:text-slate-400 font-bold">
                        {p.machineNo} {p.hatNo ? `(Hat ${p.hatNo})` : ''}
                      </td>
                      <td className="py-2 px-2 text-center font-mono font-bold text-blue-600 dark:text-blue-400">
                        {p.tolerance}
                      </td>
                      <td className="py-2 px-3 text-slate-600 dark:text-slate-400">
                        {p.equipment}
                      </td>
                      
                      {/* MİN GİRİŞ HÜCRESİ */}
                      <td className={`py-1.5 px-3 bg-primary/[0.01] border-x border-slate-100 dark:border-slate-800/50 transition-all ${
                        valMin && !minOk 
                          ? "bg-red-50 dark:bg-red-950/20" 
                          : valMin 
                            ? "bg-emerald-50/40 dark:bg-emerald-950/10" 
                            : ""
                      }`}>
                        <div className="flex items-center gap-1.5">
                          <Input
                            value={valMin}
                            onChange={(e) => handleValueChange(p.id, 'min', e.target.value)}
                            placeholder="Min girin..."
                            className={`h-8 text-center text-xs font-bold border-slate-200 ${
                              valMin && !minOk 
                                ? "border-red-500 focus-visible:ring-red-500 text-red-600 dark:text-red-400" 
                                : valMin 
                                  ? "border-emerald-500 focus-visible:ring-emerald-500 text-emerald-600 dark:text-emerald-400" 
                                  : ""
                            }`}
                          />
                          {valMin && !minOk && (
                            <AlertTriangle className="h-4 w-4 text-red-500 shrink-0 animate-bounce" />
                          )}
                        </div>
                      </td>

                      {/* MAX GİRİŞ HÜCRESİ */}
                      <td className={`py-1.5 px-3 bg-primary/[0.01] border-r border-slate-100 dark:border-slate-800/50 transition-all ${
                        valMax && !maxOk 
                          ? "bg-red-50 dark:bg-red-950/20" 
                          : valMax 
                            ? "bg-emerald-50/40 dark:bg-emerald-950/10" 
                            : ""
                      }`}>
                        <div className="flex items-center gap-1.5">
                          <Input
                            value={valMax}
                            onChange={(e) => handleValueChange(p.id, 'max', e.target.value)}
                            placeholder="Max girin..."
                            className={`h-8 text-center text-xs font-bold border-slate-200 ${
                              valMax && !maxOk 
                                ? "border-red-500 focus-visible:ring-red-500 text-red-600 dark:text-red-400" 
                                : valMax 
                                  ? "border-emerald-500 focus-visible:ring-emerald-500 text-emerald-600 dark:text-emerald-400" 
                                  : ""
                            }`}
                          />
                          {valMax && !maxOk && (
                            <AlertTriangle className="h-4 w-4 text-red-500 shrink-0 animate-bounce" />
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )}
        </CardContent>

        <CardFooter className="py-3 px-6 bg-slate-50 dark:bg-slate-900/30 border-t flex items-center justify-between">
          <span className="text-xs text-slate-500">
            * Kırmızı uyarı simgeleri, ölçümün resmi tolerans limitlerinin dışında olduğunu gösterir.
          </span>
          <Button 
            onClick={handleSave} 
            disabled={isSaving || isLoading || parameters.length === 0} 
            className="font-bold text-xs bg-emerald-600 hover:bg-emerald-700 text-white"
          >
            {isSaving ? (
              <>
                <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" />
                Kaydediliyor...
              </>
            ) : (
              <>
                <CheckCircle2 className="mr-1.5 h-3.5 w-3.5" />
                Ölçümleri Kaydet
              </>
            )}
          </Button>
        </CardFooter>
      </Card>
    </div>
  );
}
