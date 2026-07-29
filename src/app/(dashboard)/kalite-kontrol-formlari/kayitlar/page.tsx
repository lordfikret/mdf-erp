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
  Printer, 
  Trash2, 
  Calendar as CalendarIcon, 
  AlertTriangle, 
  FileSpreadsheet, 
  Layers,
  ClipboardList,
  RefreshCw
} from "lucide-react";
import { collection, query, where, getDocs, deleteDoc, doc, orderBy } from "firebase/firestore";
import { db } from "@/lib/firebase/config";

interface QCParameter {
  id: string;
  name: string;
  machineNo: string;
  hatNo?: string;
  tolerance: string;
  equipment: string;
  isMaster?: boolean;
}

interface QCTemplate {
  id: string;
  name: string;
  process: string;
  controlHours: string[];
  parameters: QCParameter[];
  sortOrder?: number;
}

export default function QualityControlRecords() {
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
  
  const [recordData, setRecordData] = React.useState<any>(null);
  const [recordDocId, setRecordDocId] = React.useState<string>("");

  const [todayRecords, setTodayRecords] = React.useState<any[]>([]);
  const [isLoadingToday, setIsLoadingToday] = React.useState<boolean>(false);

  const [isLoading, setIsLoading] = React.useState<boolean>(false);
  const [isDeleting, setIsDeleting] = React.useState<boolean>(false);

  const getShiftHours = (shift: string) => {
    if (shift === "Vardiya 1") return ["09:30", "11:30", "14:00", "15:30"];
    if (shift === "Vardiya 2") return ["17:30", "19:30", "22:00", "23:30"];
    if (shift === "Vardiya 3") return ["01:30", "03:30", "06:00", "07:30"];
    return [];
  };
  const hours = getShiftHours(selectedShift);

  const loadTodayRecords = async () => {
    setIsLoadingToday(true);
    try {
      const todayStr = new Date().toISOString().split('T')[0];
      const q = query(
        collection(db, "qualityControlRecords"),
        where("date", "==", todayStr)
      );
      const snap = await getDocs(q);
      const list = snap.docs.map(d => ({ id: d.id, ...d.data() }));
      setTodayRecords(list);
    } catch (err) {
      console.error("Bugünün kayıtları yüklenemedi:", err);
    } finally {
      setIsLoadingToday(false);
    }
  };

  React.useEffect(() => {
    loadTodayRecords();
  }, [selectedDate]); // Tarih değiştikçe bugünün listesi de güncellensin.

  // --- LOAD TEMPLATES FROM FIRESTORE ---
  React.useEffect(() => {
    async function loadTemplates() {
      setIsLoading(true);
      try {
        const q = query(collection(db, "qualityControlTemplates"));
        const snapshot = await getDocs(q);
        const list = snapshot.docs.map(d => ({ id: d.id, ...d.data() } as QCTemplate));
        list.sort((a, b) => (a.sortOrder ?? 0) - (b.sortOrder ?? 0));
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
  }, [selectedTemplateId, templates]);

  // --- LOAD RECORD DATA ---
  const loadRecords = async () => {
    if (!selectedTemplateId) return;
    setIsLoading(true);
    try {
      const q = query(
        collection(db, "qualityControlRecords"),
        where("templateId", "==", selectedTemplateId),
        where("date", "==", selectedDate),
        where("shift", "==", selectedShift)
      );
      const querySnapshot = await getDocs(q);

      if (!querySnapshot.empty) {
        const docSnap = querySnapshot.docs[0];
        setRecordData(docSnap.data());
        setRecordDocId(docSnap.id);
      } else {
        setRecordData(null);
        setRecordDocId("");
      }
    } catch (err: any) {
      toast({
        title: "Hata",
        description: "Kayıtlar yüklenirken hata oluştu: " + err.message,
        variant: "destructive"
      });
    } finally {
      setIsLoading(false);
    }
  };

  React.useEffect(() => {
    loadRecords();
  }, [selectedTemplateId, selectedDate, selectedShift]);

  // --- DELETE RECORD ---
  const handleDelete = async () => {
    if (!hasPermission('delete_qc_record')) {
      toast({
        title: "Yetkisiz İşlem",
        description: "Kalite Kontrol kayıtlarını silme yetkiniz bulunmamaktadır.",
        variant: "destructive"
      });
      return;
    }

    if (!window.confirm("Bu vardiyaya ait tüm kalite kontrol ölçüm kayıtlarını silmek istediğinize emin misiniz?")) {
      return;
    }

    setIsDeleting(true);
    try {
      await deleteDoc(doc(db, "qualityControlRecords", recordDocId));
      toast({
        title: "Başarılı",
        description: "Ölçüm kayıtları tamamen silindi.",
      });
      setRecordData(null);
      setRecordDocId("");
      await loadTodayRecords();
    } catch (err: any) {
      toast({
        title: "Hata",
        description: "Kayıt silinirken hata oluştu: " + err.message,
        variant: "destructive"
      });
    } finally {
      setIsDeleting(false);
    }
  };

  // --- PRINT FORM ---
  const handlePrint = () => {
    window.print();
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
    if (valStr === "OK") return true;
    if (valStr === "REJ") return false;
    if (!valStr || !tolerance) return true;
    const val = parseFloat(valStr.replace(',', '.'));
    if (isNaN(val)) return true;

    const range = parseToleranceRange(tolerance);
    if (range) {
      return val >= range.min && val <= range.max;
    }
    return true;
  };

  // --- RENDER ---
  return (
    <div className="space-y-6 p-1 printable-landscape">
      {/* Üst Başlık (Yazdırırken Gizlenir) */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 noprint">
        <div>
          <h1 className="text-3xl font-extrabold tracking-tight text-slate-900 dark:text-slate-50">
            Kalite Form Rapor ve Kayıtları
          </h1>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            Vardiya bazlı kalite kontrol geçmişini inceleyin, PDF olarak yazdırın veya silin.
          </p>
        </div>
      </div>

      {/* Rapor Filtreleme Kartı (Yazdırırken Gizlenir) */}
      <Card className="shadow-md border-slate-100 dark:border-slate-800 noprint">
        <CardHeader className="py-4 bg-slate-50/50 dark:bg-slate-900/30 border-b">
          <CardTitle className="text-sm font-semibold flex items-center gap-2">
            <Layers className="h-4 w-4 text-primary" />
            Şablon ve Filtre Seçimi
          </CardTitle>
        </CardHeader>
        <CardContent className="p-4 grid grid-cols-1 md:grid-cols-3 gap-4">
          <div className="space-y-1.5">
            <Label className="text-xs font-semibold text-slate-600 dark:text-slate-400">Aktif Kalite Şablonu</Label>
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

      {/* Kontrol Butonları (Yazdırırken Gizlenir) */}
      {recordData && (
        <div className="flex justify-end gap-3 noprint">
          {hasPermission('delete_qc_record') && (
            <Button 
              variant="destructive" 
              size="sm" 
              onClick={handleDelete}
              disabled={isDeleting}
              className="font-bold text-xs"
            >
              <Trash2 className="mr-1.5 h-3.5 w-3.5" />
              Tüm Vardiya Kaydını Sil
            </Button>
          )}
          <Button 
            variant="default" 
            size="sm" 
            onClick={handlePrint}
            className="font-bold text-xs bg-slate-700 hover:bg-slate-800 text-white"
          >
            <Printer className="mr-1.5 h-3.5 w-3.5" />
            Yazdır (PDF Kaydet)
          </Button>
        </div>
      )}

      {/* Form Alanı (Baskı Şablonu) */}
      {isLoading ? (
        <div className="flex h-80 w-full items-center justify-center noprint">
          <Loader2 className="h-8 w-8 animate-spin text-primary" />
        </div>
      ) : !recordData || !activeTemplate ? (
        <Card className="shadow-sm border-dashed border-2 text-center p-12 noprint">
          <div className="max-w-md mx-auto space-y-3">
            <FileSpreadsheet className="h-12 w-12 text-slate-400 mx-auto" />
            <h3 className="text-base font-bold text-slate-800 dark:text-slate-200">Kayıt Bulunmamaktadır</h3>
            <p className="text-xs text-slate-500">
              Seçilen tarih, vardiya ve şablona ait herhangi bir kalite kontrol ölçüm verisi girilmemiştir.
            </p>
          </div>
        </Card>
      ) : (
        <div className="print-area bg-white text-black p-6 border rounded-lg shadow-md font-sans text-xs">
          
          {/* Antet / Başlık Alanı */}
          <div className="border border-slate-900 grid grid-cols-4 text-center items-center mb-6">
            <div className="p-4 border-r border-slate-900 flex justify-center items-center h-20">
              <img src="/MEDEF_LOGO.png" alt="Logo" className="max-h-12 object-contain" />
            </div>
            <div className="col-span-2 border-r border-slate-900 p-2 h-20 flex flex-col justify-center">
              <h2 className="font-extrabold text-sm uppercase tracking-wide">MEDEF SAVUNMA SANAYİ A.Ş.</h2>
              <h3 className="font-bold text-xs uppercase text-slate-700 mt-1">{activeTemplate.name} KALİTE FORMU</h3>
            </div>
            <div className="p-2 text-left text-[9px] h-20 flex flex-col justify-between font-mono">
              <div><strong>Şablon:</strong> {activeTemplate.name}</div>
              <div><strong>Tarih:</strong> {selectedDate}</div>
              <div><strong>Vardiya:</strong> {selectedShift}</div>
              <div><strong>Onaycı:</strong> {recordData.updatedBy || recordData.createdBy}</div>
            </div>
          </div>

          {/* Tablo Alanı */}
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse border border-slate-900">
              <thead>
                {/* 1. Başlık Satırı */}
                <tr className="bg-slate-100 text-[10px] font-bold text-slate-800 border-b border-slate-900">
                  <th className="py-2 px-3 border-r border-slate-900 w-[200px]" rowSpan={3}>Kontrol Noktası</th>
                  <th className="py-2 px-1 text-center border-r border-slate-900 w-[50px]" rowSpan={3}>Makine</th>
                  <th className="py-2 px-1 text-center border-r border-slate-900 w-[80px]" rowSpan={3}>Tolerans</th>
                  <th className="py-2 px-2 border-r border-slate-900 w-[100px]" rowSpan={3}>Ekipman</th>
                  <th className="py-1 text-center border-b border-slate-900" colSpan={hours.length * 2}>KONTROL SAATLERİ</th>
                  <th className="py-2 px-2 border-l border-slate-900 w-[150px] text-center" rowSpan={3}>AÇIKLAMA</th>
                </tr>
                {/* 2. Saat Satırı */}
                <tr className="bg-slate-50 text-[9px] font-bold text-slate-700 border-b border-slate-900">
                  {hours.map(hour => (
                    <th key={hour} className="py-1 text-center border-r border-slate-900 last:border-r-0" colSpan={2}>
                      {hour}
                    </th>
                  ))}
                </tr>
                {/* 3. Min / Max Satırı */}
                <tr className="bg-slate-50/50 text-[8px] font-bold text-slate-600 border-b border-slate-900">
                  {hours.map(hour => (
                    <React.Fragment key={hour}>
                      <th className="py-1 text-center border-r border-slate-900 font-extrabold bg-slate-100/50">MİN</th>
                      <th className="py-1 text-center border-r border-slate-900 last:border-r-0 font-extrabold bg-slate-100/50">MAX</th>
                    </React.Fragment>
                  ))}
                </tr>
              </thead>
              <tbody>
                {activeTemplate.parameters.map((p, idx) => (
                  <tr 
                    key={p.id} 
                    className={`border-b border-slate-900 hover:bg-slate-50 text-[10px] ${
                      idx % 2 === 1 ? "bg-slate-50/30" : ""
                    }`}
                  >
                    <td className="py-1.5 px-3 border-r border-slate-900 font-semibold whitespace-pre-line">
                      {p.name}
                    </td>
                    <td className="py-1.5 px-1 text-center border-r border-slate-900 font-bold">
                      {p.machineNo} {p.hatNo ? `(H ${p.hatNo})` : ''}
                    </td>
                    <td className="py-1.5 px-1 text-center border-r border-slate-900 font-mono font-bold text-blue-700">
                      {p.tolerance}
                    </td>
                    <td className="py-1.5 px-2 border-r border-slate-900 text-slate-700">
                      {p.equipment}
                    </td>

                    {/* Her Saat için Min ve Max Değerler */}
                    {hours.map(hour => {
                      const valMin = recordData.measurements?.[hour]?.[p.id]?.min || "";
                      const valMax = recordData.measurements?.[hour]?.[p.id]?.max || "";

                      if (p.isMaster) {
                        return (
                          <td key={hour} colSpan={2} className={`py-1.5 px-1 text-center border-r border-slate-900 font-bold ${
                            valMin === "OK" 
                              ? "bg-emerald-50 text-emerald-700" 
                              : valMin === "REJ"
                                ? "bg-red-100 text-red-700 border-red-300"
                                : ""
                          }`}>
                            {valMin === "OK" ? "✓ UYGUN" : valMin === "REJ" ? "✗ REJ" : "—"}
                          </td>
                        );
                      }

                      const minOk = isWithinTolerance(valMin, p.tolerance);
                      const maxOk = isWithinTolerance(valMax, p.tolerance);

                      return (
                        <React.Fragment key={hour}>
                          <td className={`py-1.5 px-1 text-center border-r border-slate-900 font-bold ${
                            valMin && !minOk 
                              ? "bg-red-100 text-red-700 border-red-300" 
                              : valMin 
                                ? "bg-emerald-50 text-emerald-700" 
                                : ""
                          }`}>
                            {valMin}
                          </td>
                          <td className={`py-1.5 px-1 text-center border-r border-slate-900 last:border-r-0 font-bold ${
                            valMax && !maxOk 
                              ? "bg-red-100 text-red-700 border-red-300" 
                              : valMax 
                                ? "bg-emerald-50 text-emerald-700" 
                                : ""
                          }`}>
                            {valMax}
                          </td>
                        </React.Fragment>
                      );
                    })}
                    <td className="py-1.5 px-2 border-l border-slate-900 text-slate-800 text-left font-medium">
                      {recordData.paramNotes?.[p.id] || "—"}
                    </td>
                  </tr>
                ))}

                {/* Kontrol Eden Kişiler Satırı */}
                <tr className="border-t border-slate-900 bg-slate-50/50 font-bold">
                  <td colSpan={4} className="py-2 px-3 text-[9px] text-slate-700 text-left uppercase">
                    KONTROL EDEN PERSONEL
                  </td>
                  {hours.map(hour => {
                    const inspector = recordData.inspectors?.[hour] || "—";
                    return (
                      <td key={hour} colSpan={2} className="py-2 px-1 text-center border-l border-slate-900 text-[9px] text-slate-800 font-mono truncate max-w-[120px]">
                        {inspector}
                      </td>
                    );
                  })}
                  <td className="border-l border-slate-900 bg-slate-50/50"></td>
                </tr>
              </tbody>
            </table>
          </div>

          {/* İmza / Onay Bölümü */}
          <div className="mt-8 grid grid-cols-2 text-center text-[10px] font-bold">
            <div>
              <p className="border-b border-slate-900 pb-12 w-48 mx-auto">Kontrol Eden Kalite Teknisyeni</p>
              <p className="mt-2 font-mono text-[9px] text-slate-500">Ad Soyad / İmza</p>
            </div>
            <div>
              <p className="border-b border-slate-900 pb-12 w-48 mx-auto">Kalite Kontrol Yöneticisi</p>
              <p className="mt-2 font-mono text-[9px] text-slate-500">Ad Soyad / Onay</p>
            </div>
          </div>

        </div>
      )}

      {/* Bugünkü Kayıtlar Listesi */}
      <div className="mt-8 pt-6 border-t border-slate-200 dark:border-slate-800">
        <div className="flex items-center justify-between mb-4">
          <div>
            <h3 className="text-sm font-bold text-slate-800 dark:text-slate-200 uppercase tracking-wider flex items-center gap-2">
              <ClipboardList className="h-4 w-4 text-indigo-600" />
              Bugünün Kalite Girişleri ({selectedDate})
            </h3>
            <p className="text-[11px] text-slate-500">Bugün sisteme girilmiş olan tüm şablon ve vardiyaların özet listesi</p>
          </div>
          <Button 
            variant="ghost" 
            size="sm" 
            onClick={loadTodayRecords} 
            disabled={isLoadingToday}
            className="h-8 text-[11px] text-indigo-600 hover:bg-indigo-50 font-bold"
          >
            {isLoadingToday ? <Loader2 className="h-3 w-3 animate-spin mr-1" /> : <RefreshCw className="h-3 w-3 mr-1" />}
            Listeyi Yenile
          </Button>
        </div>

        {isLoadingToday ? (
          <div className="flex h-20 items-center justify-center"><Loader2 className="h-5 w-5 animate-spin text-indigo-600" /></div>
        ) : todayRecords.length === 0 ? (
          <div className="text-center py-6 border border-dashed rounded-xl text-xs text-slate-500 bg-slate-50/50">
            Bugün girilmiş herhangi bir kalite kontrol kaydı bulunamadı.
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
            {todayRecords.map((rec) => (
              <div 
                key={rec.id}
                className="p-3 bg-white dark:bg-slate-900 border rounded-xl shadow-sm flex flex-col justify-between hover:shadow-md transition-shadow"
              >
                <div>
                  <div className="flex items-center justify-between mb-1.5">
                    <span className="text-[11px] font-extrabold text-indigo-700 bg-indigo-50 dark:bg-indigo-950/40 px-2 py-0.5 rounded">
                      {rec.shift}
                    </span>
                    <span className="text-[9px] text-slate-400 font-mono">
                      {rec.updatedAt ? new Date(rec.updatedAt).toLocaleTimeString('tr-TR', {hour: '2-digit', minute:'2-digit'}) : '—'}
                    </span>
                  </div>
                  <h4 className="text-xs font-bold text-slate-800 dark:text-slate-200 line-clamp-1">
                    {rec.templateName}
                  </h4>
                  <p className="text-[10px] text-slate-500 mt-1">
                    Kayıtçı: {rec.updatedBy || rec.createdBy || '—'}
                  </p>
                </div>
                <div className="mt-3 pt-2.5 border-t flex justify-end">
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => {
                      setSelectedTemplateId(rec.templateId);
                      setSelectedShift(rec.shift);
                      setRecordData(rec);
                      setRecordDocId(rec.id);
                      toast({
                        title: "Kayıt Yüklendi",
                        description: `"${rec.templateName}" formu başarıyla yukarıdaki alana yüklendi.`,
                      });
                    }}
                    className="h-7 text-[10px] font-bold border-indigo-200 text-indigo-700 hover:bg-indigo-50 hover:border-indigo-300"
                  >
                    Detayı Göster
                  </Button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
