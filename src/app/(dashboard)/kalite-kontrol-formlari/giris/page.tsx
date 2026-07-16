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
  AlertTriangle, 
  Wand2, 
  CheckCircle2, 
  Layers 
} from "lucide-react";
import { collection, addDoc, doc, setDoc, query, where, getDocs, orderBy } from "firebase/firestore";
import { db } from "@/lib/firebase/config";

interface QCParameter {
  id: string;
  name: string;
  machineNo: string;
  hatNo?: string;
  tolerance: string;
  equipment: string;
}

interface QCTemplate {
  id: string;
  name: string;
  process: string;
  controlHours: string[];
  parameters: QCParameter[];
}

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
  const [templates, setTemplates] = React.useState<QCTemplate[]>([]);
  const [selectedTemplateId, setSelectedTemplateId] = React.useState<string>("");
  const [activeTemplate, setActiveTemplate] = React.useState<QCTemplate | null>(null);
  
  const [selectedDate, setSelectedDate] = React.useState<string>(new Date().toISOString().split('T')[0]);
  const [selectedShift, setSelectedShift] = React.useState<string>("Vardiya 1");
  
  // Ölçüm girişlerini tutan state: { [hour]: { [paramId]: { min: string, max: string } } }
  const [measurements, setMeasurements] = React.useState<{ 
    [hour: string]: { 
      [paramId: string]: { min: string; max: string } 
    } 
  }>({});
  
  const [isLoading, setIsLoading] = React.useState<boolean>(false);
  const [isSaving, setIsSaving] = React.useState<boolean>(false);

  // --- LOAD TEMPLATES FROM FIRESTORE ---
  React.useEffect(() => {
    async function loadTemplates() {
      setIsLoading(true);
      try {
        const q = query(collection(db, "qualityControlTemplates"), orderBy("name"));
        const snapshot = await getDocs(q);
        const list = snapshot.docs.map(d => ({ id: d.id, ...d.data() } as QCTemplate));
        setTemplates(list);
        if (list.length > 0) {
          setSelectedTemplateId(list[0].id);
        }
      } catch (err: any) {
        toast({
          title: "Hata",
          description: "Şablonlar yüklenirken hata oluştu: " + err.message,
          variant: "destructive"
        });
      } finally {
        setIsLoading(false);
      }
    }
    loadTemplates();
  }, [toast]);

  // --- SET ACTIVE TEMPLATE ---
  React.useEffect(() => {
    const active = templates.find(t => t.id === selectedTemplateId) || null;
    setActiveTemplate(active);
    if (active) {
      fetchExistingMeasurements(active, selectedDate, selectedShift);
    }
  }, [selectedTemplateId, templates, selectedDate, selectedShift]);

  // --- FETCH EXISTING RECORD FOR DATE/SHIFT ---
  const fetchExistingMeasurements = async (tpl: QCTemplate, date: string, shift: string) => {
    setIsLoading(true);
    try {
      const q = query(
        collection(db, "qualityControlRecords"),
        where("templateId", "==", tpl.id),
        where("date", "==", date),
        where("shift", "==", shift)
      );
      const querySnapshot = await getDocs(q);
      
      const newMeasurements: any = {};
      // İlklendir
      tpl.controlHours.forEach(hour => {
        newMeasurements[hour] = {};
        tpl.parameters.forEach(p => {
          newMeasurements[hour][p.id] = { min: "", max: "" };
        });
      });

      if (!querySnapshot.empty) {
        const recordData = querySnapshot.docs[0].data();
        if (recordData.measurements) {
          // İlgili saatteki verileri state'e doldur
          tpl.controlHours.forEach(hour => {
            tpl.parameters.forEach(p => {
              const hourData = recordData.measurements[hour]?.[p.id];
              newMeasurements[hour][p.id] = {
                min: hourData?.min || "",
                max: hourData?.max || ""
              };
            });
          });
        }
      }
      setMeasurements(newMeasurements);
    } catch (err) {
      console.error("Mevcut veriler yüklenirken hata:", err);
    } finally {
      setIsLoading(false);
    }
  };

  // --- TOLERANCE HELPER ---
  const parseToleranceRange = (tolerance: string) => {
    if (!tolerance) return null;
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
    if (isNaN(val)) return true;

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

    if (!activeTemplate) return;

    const updated = { ...measurements };
    activeTemplate.controlHours.forEach(hour => {
      if (!updated[hour]) updated[hour] = {};
      
      activeTemplate.parameters.forEach(p => {
        const range = parseToleranceRange(p.tolerance);
        if (range) {
          const rangeDiff = range.max - range.min;
          const randomMin = range.min + (Math.random() * (rangeDiff * 0.4));
          const randomMax = range.max - (Math.random() * (rangeDiff * 0.4));
          
          updated[hour][p.id] = {
            min: randomMin.toFixed(2).replace('.', ','),
            max: randomMax.toFixed(2).replace('.', ',')
          };
        } else {
          const fallbackText = p.tolerance || "Tamam";
          updated[hour][p.id] = {
            min: fallbackText,
            max: fallbackText
          };
        }
      });
    });

    setMeasurements(updated);
    toast({
      title: "Otomatik Dolduruldu",
      description: "Tüm saat kolonları tolerans sınırları dahilinde dolduruldu.",
    });
  };

  // --- VALUE CHANGE ---
  const handleValueChange = (hour: string, paramId: string, field: 'min' | 'max', value: string) => {
    setMeasurements(prev => ({
      ...prev,
      [hour]: {
        ...prev[hour],
        [paramId]: {
          ...prev[hour]?.[paramId],
          [field]: value
        }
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

    if (!activeTemplate) return;

    setIsSaving(true);
    try {
      const q = query(
        collection(db, "qualityControlRecords"),
        where("templateId", "==", activeTemplate.id),
        where("date", "==", selectedDate),
        where("shift", "==", selectedShift)
      );
      const querySnapshot = await getDocs(q);
      
      let docId = "";

      if (!querySnapshot.empty) {
        docId = querySnapshot.docs[0].id;
      }

      const recordData = {
        templateId: activeTemplate.id,
        templateName: activeTemplate.name,
        sheetName: activeTemplate.process, // Raporlar ve klasör adları için proses eşleşmesi
        date: selectedDate,
        shift: selectedShift,
        measurements: measurements,
        updatedAt: new Date().toISOString(),
        updatedBy: currentUser?.email || "Bilinmeyen Kullanıcı"
      };

      if (docId) {
        await setDoc(doc(db, "qualityControlRecords", docId), recordData, { merge: true });
      } else {
        await addDoc(collection(db, "qualityControlRecords"), {
          ...recordData,
          createdAt: new Date().toISOString(),
          createdBy: currentUser?.email || "Bilinmeyen Kullanıcı"
        });
      }

      toast({
        title: "Başarılı",
        description: "Kalite kontrol ölçüm verileri başarıyla kaydedildi.",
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
            Kalite şablonunuzu seçerek tüm kontrol saatlerinin ölçümlerini tek bir matristen girin.
          </p>
        </div>
      </div>

      {/* Seçim Paneli */}
      <Card className="shadow-md border-slate-100 dark:border-slate-800">
        <CardHeader className="py-4 bg-slate-50/50 dark:bg-slate-900/30 border-b">
          <CardTitle className="text-sm font-semibold flex items-center gap-2">
            <Layers className="h-4 w-4 text-primary" />
            Şablon ve Vardiya Seçimi
          </CardTitle>
        </CardHeader>
        <CardContent className="p-4 grid grid-cols-1 md:grid-cols-3 gap-4">
          <div className="space-y-1.5">
            <Label className="text-xs font-semibold text-slate-600 dark:text-slate-400">Aktif Kalite Şablonu (Ürün)</Label>
            <Select value={selectedTemplateId} onValueChange={setSelectedTemplateId} disabled={isLoading}>
              <SelectTrigger>
                <SelectValue placeholder="Şablon seçin..." />
              </SelectTrigger>
              <SelectContent>
                {templates.map(tpl => (
                  <SelectItem key={tpl.id} value={tpl.id}>{tpl.name}</SelectItem>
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

      {/* Matris Veri Tablosu */}
      {activeTemplate && (
        <Card className="shadow-lg border-slate-200 dark:border-slate-800">
          <CardHeader className="py-4 bg-slate-50 dark:bg-slate-900/50 border-b flex flex-row items-center justify-between">
            <div>
              <CardTitle className="text-base font-bold flex items-center gap-2">
                <ClipboardCheck className="h-4.5 w-4.5 text-primary" />
                <span>{activeTemplate.name} Ölçüm Giriş Matrisi</span>
              </CardTitle>
              <CardDescription className="text-xs mt-1">
                Tüm saatlerin Min/Max değerlerini serbestçe girin. Tolerans dışı ölçümler kırmızıyla işaretlenir.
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
            ) : activeTemplate.parameters.length === 0 ? (
              <div className="flex h-40 w-full items-center justify-center text-slate-500 text-xs">
                Şablonda tanımlı parametre bulunamadı. Lütfen "Şablon Düzenleme" sayfasından parametre ekleyin.
              </div>
            ) : (
              <table className="w-full text-left border-collapse border border-slate-200 dark:border-slate-800">
                <thead>
                  {/* 1. Başlık Satırı */}
                  <tr className="bg-slate-100/80 dark:bg-slate-800/40 text-[11px] font-bold text-slate-700 dark:text-slate-300 border-b border-slate-200 dark:border-slate-800">
                    <th className="py-2.5 px-4 w-[250px] border-r border-slate-200 dark:border-slate-800" rowSpan={2}>Ölçüm Noktası</th>
                    <th className="py-2.5 px-2 text-center w-[80px] border-r border-slate-200 dark:border-slate-800" rowSpan={2}>Makine</th>
                    <th className="py-2.5 px-2 text-center w-[100px] border-r border-slate-200 dark:border-slate-800" rowSpan={2}>Tolerans</th>
                    <th className="py-2.5 px-3 w-[120px] border-r border-slate-200 dark:border-slate-800" rowSpan={2}>Ekipman</th>
                    {activeTemplate.controlHours.map(hour => (
                      <th 
                        key={hour} 
                        className="py-1.5 text-center font-extrabold border-r border-b border-slate-200 dark:border-slate-800 bg-primary/[0.03] dark:bg-primary/[0.07]" 
                        colSpan={2}
                      >
                        {hour}
                      </th>
                    ))}
                  </tr>
                  {/* 2. Alt Başlık Satırı (Min/Max) */}
                  <tr className="bg-slate-50/80 dark:bg-slate-800/20 text-[10px] font-bold text-slate-600 dark:text-slate-400 border-b border-slate-200 dark:border-slate-800">
                    {activeTemplate.controlHours.map(hour => (
                      <React.Fragment key={hour}>
                        <th className="py-1 text-center border-r border-slate-200 dark:border-slate-800 bg-slate-100/20 w-[80px]">MİN</th>
                        <th className="py-1 text-center border-r border-slate-200 dark:border-slate-800 bg-slate-100/20 w-[80px]">MAX</th>
                      </React.Fragment>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {activeTemplate.parameters.map((p, idx) => (
                    <tr 
                      key={p.id} 
                      className={`border-b border-slate-200 dark:border-slate-800/50 hover:bg-slate-50/50 dark:hover:bg-slate-800/10 text-xs transition-colors ${
                        idx % 2 === 1 ? "bg-slate-50/30 dark:bg-slate-800/5" : ""
                      }`}
                    >
                      <td className="py-2 px-4 font-semibold text-slate-800 dark:text-slate-200 border-r border-slate-200 dark:border-slate-800 whitespace-pre-line">
                        {p.name}
                      </td>
                      <td className="py-2 px-2 text-center text-slate-600 dark:text-slate-400 font-bold border-r border-slate-200 dark:border-slate-800">
                        {p.machineNo} {p.hatNo ? `(H ${p.hatNo})` : ''}
                      </td>
                      <td className="py-2 px-2 text-center font-mono font-bold text-blue-600 dark:text-blue-400 border-r border-slate-200 dark:border-slate-800">
                        {p.tolerance}
                      </td>
                      <td className="py-2 px-3 text-slate-600 dark:text-slate-400 border-r border-slate-200 dark:border-slate-800">
                        {p.equipment}
                      </td>

                      {/* Her kontrol saati için Min ve Max hücreleri */}
                      {activeTemplate.controlHours.map(hour => {
                        const valMin = measurements[hour]?.[p.id]?.min || "";
                        const valMax = measurements[hour]?.[p.id]?.max || "";

                        const minOk = isWithinTolerance(valMin, p.tolerance);
                        const maxOk = isWithinTolerance(valMax, p.tolerance);

                        return (
                          <React.Fragment key={hour}>
                            {/* MİN HÜCRESİ */}
                            <td className={`p-1 border-r border-slate-200 dark:border-slate-800/50 transition-all ${
                              valMin && !minOk 
                                ? "bg-red-50 dark:bg-red-950/20" 
                                : valMin 
                                  ? "bg-emerald-50/40 dark:bg-emerald-950/10" 
                                  : ""
                            }`}>
                              <div className="flex items-center gap-1">
                                <Input
                                  value={valMin}
                                  onChange={(e) => handleValueChange(hour, p.id, 'min', e.target.value)}
                                  placeholder="Min"
                                  className={`h-7 px-1 text-center text-xs font-bold border-slate-200 dark:border-slate-700 bg-transparent ${
                                    valMin && !minOk 
                                      ? "border-red-500 text-red-600 dark:text-red-400 focus-visible:ring-red-500" 
                                      : valMin 
                                        ? "border-emerald-500 text-emerald-600 dark:text-emerald-400 focus-visible:ring-emerald-500" 
                                        : ""
                                  }`}
                                />
                                {valMin && !minOk && (
                                  <AlertTriangle className="h-3 w-3 text-red-500 shrink-0" />
                                )}
                              </div>
                            </td>

                            {/* MAX HÜCRESİ */}
                            <td className={`p-1 border-r border-slate-200 dark:border-slate-800/50 transition-all last:border-r-0 ${
                              valMax && !maxOk 
                                ? "bg-red-50 dark:bg-red-950/20" 
                                : valMax 
                                  ? "bg-emerald-50/40 dark:bg-emerald-950/10" 
                                  : ""
                            }`}>
                              <div className="flex items-center gap-1">
                                <Input
                                  value={valMax}
                                  onChange={(e) => handleValueChange(hour, p.id, 'max', e.target.value)}
                                  placeholder="Max"
                                  className={`h-7 px-1 text-center text-xs font-bold border-slate-200 dark:border-slate-700 bg-transparent ${
                                    valMax && !maxOk 
                                      ? "border-red-500 text-red-600 dark:text-red-400 focus-visible:ring-red-500" 
                                      : valMax 
                                        ? "border-emerald-500 text-emerald-600 dark:text-emerald-400 focus-visible:ring-emerald-500" 
                                        : ""
                                  }`}
                                />
                                {valMax && !maxOk && (
                                  <AlertTriangle className="h-3 w-3 text-red-500 shrink-0" />
                                )}
                              </div>
                            </td>
                          </React.Fragment>
                        );
                      })}
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </CardContent>

          <CardFooter className="py-4 px-6 bg-slate-50 dark:bg-slate-900/30 border-t flex items-center justify-between">
            <span className="text-xs text-slate-500">
              * Kırmızı işaretli alanlar ölçümün tolerans dışı olduğunu gösterir.
            </span>
            <Button 
              onClick={handleSave} 
              disabled={isSaving || isLoading || activeTemplate.parameters.length === 0} 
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
      )}
    </div>
  );
}
