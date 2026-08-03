"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { useStore } from "@/lib/store";
import { useToast } from "@/hooks/use-toast";
import { Card, CardContent, CardHeader, CardTitle, CardFooter } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Loader2, AlertTriangle, Wand2, CheckCircle2, Layers, Save } from "lucide-react";
import { collection, addDoc, doc, setDoc, query, where, getDocs, orderBy } from "firebase/firestore";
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

export default function QualityControlDataEntry() {
  const { currentUser, hasPermission, dataLoaded } = useStore();
  const { toast } = useToast();
  const router = useRouter();

  React.useEffect(() => {
    if (dataLoaded.users && !hasPermission('view_qc_records')) {
      toast({ title: "Yetkisiz Erişim", description: "Kalite Kontrol sayfasını görüntüleme yetkiniz yok.", variant: "destructive" });
      router.replace("/dashboard");
    }
  }, [dataLoaded, hasPermission, router, toast]);

  const [templates, setTemplates] = React.useState<QCTemplate[]>([]);
  const [selectedTemplateId, setSelectedTemplateId] = React.useState<string>("");
  const [activeTemplate, setActiveTemplate] = React.useState<QCTemplate | null>(null);
  const [selectedDate, setSelectedDate] = React.useState<string>(new Date().toISOString().split('T')[0]);
  const [selectedShift, setSelectedShift] = React.useState<string>("Vardiya 1");
  const [measurements, setMeasurements] = React.useState<{ [hour: string]: { [paramId: string]: { min: string; max: string } } }>({});
  const [inspectors, setInspectors] = React.useState<{ [hour: string]: string }>({});
  const [paramNotes, setParamNotes] = React.useState<{ [paramId: string]: string }>({});
  const [isLoading, setIsLoading] = React.useState(false);
  const [isSaving, setIsSaving] = React.useState(false);
  const [existingDocId, setExistingDocId] = React.useState<string>("");

  const getShiftHours = (shift: string) => {
    if (shift === "Vardiya 1") return ["09:30", "11:30", "14:00", "15:30"];
    if (shift === "Vardiya 2") return ["17:30", "19:30", "22:00", "23:30"];
    if (shift === "Vardiya 3") return ["01:30", "03:30", "06:00", "07:30"];
    return [];
  };
  const hours = getShiftHours(selectedShift);

  // Şablonları yükle
  React.useEffect(() => {
    (async () => {
      setIsLoading(true);
      try {
        const q = query(collection(db, "qualityControlTemplates"));
        const snap = await getDocs(q);
        const list = snap.docs.map(d => ({ id: d.id, ...d.data() } as QCTemplate));
        // Client-side sort: undefined sortOrder is treated as 0
        list.sort((a, b) => (a.sortOrder ?? 0) - (b.sortOrder ?? 0));
        setTemplates(list);
        if (list.length > 0) setSelectedTemplateId(list[0].id);
      } catch (err: any) {
        toast({ title: "Hata", description: err.message, variant: "destructive" });
      } finally { setIsLoading(false); }
    })();
  }, [toast]);

  // Seçilen şablonu güncelle
  React.useEffect(() => {
    const t = templates.find(t => t.id === selectedTemplateId) || null;
    setActiveTemplate(t);
  }, [selectedTemplateId, templates]);

  // Mevcut verileri yükle
  React.useEffect(() => {
    if (!activeTemplate) return;
    (async () => {
      setIsLoading(true);
      try {
        const q = query(
          collection(db, "qualityControlRecords"),
          where("templateId", "==", activeTemplate.id),
          where("date", "==", selectedDate),
          where("shift", "==", selectedShift)
        );
        const snap = await getDocs(q);

        const init: any = {};
        const initInspectors: any = {};
        const initNotes: any = {};

        hours.forEach(h => {
          init[h] = {};
          initInspectors[h] = "";
          activeTemplate.parameters.forEach(p => {
            init[h][p.id] = { min: "", max: "" };
          });
        });

        activeTemplate.parameters.forEach(p => {
          initNotes[p.id] = "";
        });

        if (!snap.empty) {
          const data = snap.docs[0].data();
          setExistingDocId(snap.docs[0].id);
          setInspectors(data.inspectors || initInspectors);
          setParamNotes(data.paramNotes || initNotes);
          if (data.measurements) {
            hours.forEach(h => {
              activeTemplate.parameters.forEach(p => {
                const v = data.measurements[h]?.[p.id];
                if (v) { init[h][p.id] = { min: v.min || "", max: v.max || "" }; }
              });
            });
          }
        } else {
          setExistingDocId("");
          setInspectors(initInspectors);
          setParamNotes(initNotes);
        }
        setMeasurements(init);
      } catch (err) { console.error(err); }
      finally { setIsLoading(false); }
    })();
  }, [activeTemplate, selectedDate, selectedShift]);

  // Gelişmiş Tolerans Ayrıştırıcı (Tüm Formatlar Desteklenir)
  const parseTol = (t: string) => {
    if (!t) return null;
    const cleanStr = t.trim();

    // Format 1: 12.30 - 12.50 veya 12,30 – 12,50
    const rangeMatch = cleanStr.match(/([0-9.,]+)\s*[-–]\s*([0-9.,]+)/);
    if (rangeMatch) {
      const min = parseFloat(rangeMatch[1].replace(',', '.'));
      const max = parseFloat(rangeMatch[2].replace(',', '.'));
      if (!isNaN(min) && !isNaN(max)) return { min: Math.min(min, max), max: Math.max(min, max) };
    }

    // Format 2: 12.5 ± 0.1 veya 12,5 +/- 0,1
    const plusMinusMatch = cleanStr.match(/([0-9.,]+)\s*(?:±|\+\/-|\+|-)\s*([0-9.,]+)/);
    if (plusMinusMatch) {
      const nominal = parseFloat(plusMinusMatch[1].replace(',', '.'));
      const dev = parseFloat(plusMinusMatch[2].replace(',', '.'));
      if (!isNaN(nominal) && !isNaN(dev)) return { min: nominal - dev, max: nominal + dev };
    }

    // Format 3: Tek sayı (Örn: 12.50)
    const singleNumMatch = cleanStr.match(/^([0-9.,]+)$/);
    if (singleNumMatch) {
      const val = parseFloat(singleNumMatch[1].replace(',', '.'));
      if (!isNaN(val)) return { min: val - 0.05, max: val + 0.05 };
    }

    return null;
  };

  const checkTol = (val: string, tol: string) => {
    if (val === "OK") return true;
    if (val === "REJ") return false;
    if (!val || !tol) return true;
    const n = parseFloat(val.replace(',', '.'));
    if (isNaN(n)) return true;
    const r = parseTol(tol);
    return r ? n >= r.min && n <= r.max : true;
  };

  // Tolerans İçin Gerçekçi, Yakın & Sıkı Değer Üretici
  const generateRealisticValue = (toleranceStr: string): { min: string; max: string } => {
    const r = parseTol(toleranceStr);
    if (!r) {
      return { min: "OK", max: "OK" };
    }

    const range = r.max - r.min;
    const center = (r.min + r.max) / 2;

    const decCount = (toleranceStr.split('.')[1] || toleranceStr.split(',')[1] || '').length || 2;
    const decimals = Math.min(Math.max(decCount, 2), 3);

    // Sıkı bant: Tolerans açıklığının %15'i kadar dar bir bantta imalat ortası değer üret
    const tightBand = range > 0 ? range * 0.15 : 0.02;
    
    const valMin = center - (Math.random() * tightBand * 0.4);
    const valMax = valMin + (Math.random() * tightBand * 0.4);

    const finalMin = Math.max(r.min, Math.min(r.max, valMin));
    const finalMax = Math.max(finalMin, Math.min(r.max, valMax));

    return {
      min: finalMin.toFixed(decimals).replace('.', ','),
      max: finalMax.toFixed(decimals).replace('.', ',')
    };
  };

  // Tüm saatleri otomatik doldur
  const handleAutoFill = () => {
    if (!hasPermission('use_qc_autofill') || !activeTemplate) return;
    const upd = { ...measurements };
    hours.forEach(h => {
      if (!upd[h]) upd[h] = {};
      activeTemplate.parameters.forEach(p => {
        if (p.isMaster) {
          upd[h][p.id] = { min: "OK", max: "OK" };
        } else {
          upd[h][p.id] = generateRealisticValue(p.tolerance);
        }
      });
    });
    setMeasurements(upd);
    toast({ title: "Otomatik Dolduruldu", description: "Tüm saatler ideal ve yakın tolerans değerleriyle dolduruldu." });
  };

  // Saat bazlı tek bir kontrol saati için otomatik doldur
  const handleAutoFillHour = (hour: string) => {
    if (!hasPermission('use_qc_autofill') || !activeTemplate) return;
    const upd = { ...measurements };
    if (!upd[hour]) upd[hour] = {};

    activeTemplate.parameters.forEach(p => {
      if (p.isMaster) {
        upd[hour][p.id] = { min: "OK", max: "OK" };
      } else {
        upd[hour][p.id] = generateRealisticValue(p.tolerance);
      }
    });
    setMeasurements(upd);
    toast({ title: "Otomatik Dolduruldu", description: `${hour} kontrol saati ideal tolerans değerleriyle dolduruldu.` });
  };

  const handleChange = (hour: string, pid: string, field: 'min' | 'max', val: string) => {
    setMeasurements(prev => ({ ...prev, [hour]: { ...prev[hour], [pid]: { ...prev[hour]?.[pid], [field]: val } } }));
  };

  // Kaydet
  const handleSave = async () => {
    if (!hasPermission('add_qc_record') || !activeTemplate) return;
    setIsSaving(true);
    try {
      const data = {
        templateId: activeTemplate.id,
        templateName: activeTemplate.name,
        sheetName: activeTemplate.process,
        date: selectedDate,
        shift: selectedShift,
        measurements,
        inspectors,
        paramNotes,
        updatedAt: new Date().toISOString(),
        updatedBy: currentUser?.email || ""
      };
      if (existingDocId) {
        await setDoc(doc(db, "qualityControlRecords", existingDocId), data, { merge: true });
      } else {
        const ref = await addDoc(collection(db, "qualityControlRecords"), { ...data, createdAt: new Date().toISOString(), createdBy: currentUser?.email || "" });
        setExistingDocId(ref.id);
      }
      toast({ title: "Başarılı", description: "Ölçüm verileri kaydedildi." });
    } catch (err: any) {
      toast({ title: "Hata", description: err.message, variant: "destructive" });
    } finally { setIsSaving(false); }
  };

  // Parametreleri sırala: önce parametre adına göre, sonra makine no, sonra hat no
  const sortedParams = React.useMemo(() => {
    if (!activeTemplate) return [];
    return [...activeTemplate.parameters].sort((a, b) => {
      if (a.name !== b.name) return a.name.localeCompare(b.name, 'tr');
      const mA = parseInt(a.machineNo) || 0, mB = parseInt(b.machineNo) || 0;
      if (mA !== mB) return mA - mB;
      const hA = parseInt(a.hatNo || '0') || 0, hB = parseInt(b.hatNo || '0') || 0;
      return hA - hB;
    });
  }, [activeTemplate]);

  // Parametreleri grupla (parametre adına göre)
  const paramGroups = React.useMemo(() => {
    const groups: { name: string; params: typeof sortedParams }[] = [];
    let lastGroup = '';
    sortedParams.forEach(p => {
      if (p.name !== lastGroup) {
        groups.push({ name: p.name, params: [p] });
        lastGroup = p.name;
      } else {
        groups[groups.length - 1].params.push(p);
      }
    });
    return groups;
  }, [sortedParams]);


  return (
    <div className="space-y-5 p-1">
      {/* Başlık */}
      <div>
        <h1 className="text-2xl font-extrabold tracking-tight text-slate-900 dark:text-slate-50">Kalite Kontrol Veri Girişi</h1>
        <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">Şablon seçerek ölçüm sonuçlarını profesyonel matris üzerinden girin.</p>
      </div>

      {/* Hızlı Şablon Seçim Butonları */}
      {templates.length > 0 && (
        <div className="bg-slate-50 dark:bg-slate-900/50 border rounded-xl p-3 shadow-sm flex flex-wrap gap-1.5 items-center">
          <span className="text-[10px] font-bold text-slate-500 uppercase tracking-wider mr-2">Hızlı Seçim:</span>
          {templates.map(t => (
            <Button
              key={t.id}
              type="button"
              variant={selectedTemplateId === t.id ? "default" : "outline"}
              onClick={() => setSelectedTemplateId(t.id)}
              className={`h-7 px-3 text-[11px] font-bold rounded-lg transition-all ${
                selectedTemplateId === t.id
                  ? "bg-indigo-600 hover:bg-indigo-700 text-white"
                  : "bg-white text-slate-700 hover:bg-slate-50 dark:bg-slate-950 dark:text-slate-300"
              }`}
            >
              {t.name}
            </Button>
          ))}
        </div>
      )}

      {/* Seçimler */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 bg-white dark:bg-slate-900 border rounded-xl p-4 shadow-sm">
        <div className="space-y-1">
          <Label className="text-[11px] font-bold text-slate-500 uppercase tracking-wider">Form Şablonu</Label>
          <Select value={selectedTemplateId} onValueChange={setSelectedTemplateId} disabled={isLoading}>
            <SelectTrigger className="h-9 text-xs"><SelectValue placeholder="Şablon seçin..." /></SelectTrigger>
            <SelectContent className="max-h-[300px]">
              {templates.map(t => <SelectItem key={t.id} value={t.id} className="text-xs">{t.name}</SelectItem>)}
            </SelectContent>
          </Select>
        </div>
        <div className="space-y-1">
          <Label className="text-[11px] font-bold text-slate-500 uppercase tracking-wider">Tarih</Label>
          <Input type="date" value={selectedDate} onChange={e => setSelectedDate(e.target.value)} className="h-9 text-xs" disabled={isLoading} />
        </div>
        <div className="space-y-1">
          <Label className="text-[11px] font-bold text-slate-500 uppercase tracking-wider">Vardiya</Label>
          <Select value={selectedShift} onValueChange={setSelectedShift} disabled={isLoading}>
            <SelectTrigger className="h-9 text-xs"><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value="Vardiya 1" className="text-xs">Vardiya 1 (08:00–16:00)</SelectItem>
              <SelectItem value="Vardiya 2" className="text-xs">Vardiya 2 (16:00–00:00)</SelectItem>
              <SelectItem value="Vardiya 3" className="text-xs">Vardiya 3 (00:00–08:00)</SelectItem>
            </SelectContent>
          </Select>
        </div>
        <div className="flex items-end gap-2">
          <Button onClick={handleSave} disabled={isSaving || isLoading || !activeTemplate} size="sm" className="h-9 text-[11px] font-bold bg-emerald-600 hover:bg-emerald-700 text-white">
            {isSaving ? <Loader2 className="mr-1 h-3.5 w-3.5 animate-spin" /> : <Save className="mr-1 h-3.5 w-3.5" />}
            {isSaving ? "Kaydediliyor..." : "Kaydet"}
          </Button>
        </div>
      </div>

      {/* Ölçüm Matrisi */}
      {isLoading ? (
        <div className="flex h-60 items-center justify-center"><Loader2 className="h-8 w-8 animate-spin text-primary" /></div>
      ) : activeTemplate && sortedParams.length > 0 ? (
        <div className="bg-white dark:bg-slate-900 border rounded-xl shadow-sm overflow-hidden">
          {/* Şablon bilgi şeridi */}
          <div className="px-4 py-2.5 bg-slate-800 dark:bg-slate-950 text-white flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Layers className="h-4 w-4 text-emerald-400" />
              <span className="text-xs font-bold">{activeTemplate.name}</span>
              <span className="text-[10px] text-slate-400 ml-2">{sortedParams.length} parametre · {hours.length} kontrol</span>
            </div>
            <span className="text-[10px] text-slate-400">{selectedDate} · {selectedShift}</span>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full border-collapse min-w-[900px]">
              <thead>
                {/* Saat başlıkları */}
                <tr className="border-b-2 border-slate-200 dark:border-slate-700">
                  <th className="sticky left-0 z-10 bg-slate-100 dark:bg-slate-800 text-[10px] font-bold text-slate-600 dark:text-slate-300 py-2 px-3 text-left border-r-2 border-slate-200 dark:border-slate-700 w-[200px]" rowSpan={2}>
                    ÖLÇÜM NOKTASI
                  </th>
                  <th className="bg-slate-100 dark:bg-slate-800 text-[10px] font-bold text-slate-600 dark:text-slate-300 py-2 px-1 text-center border-r border-slate-200 dark:border-slate-700 w-[50px]" rowSpan={2}>MAK</th>
                  <th className="bg-slate-100 dark:bg-slate-800 text-[10px] font-bold text-slate-600 dark:text-slate-300 py-2 px-1 text-center border-r border-slate-200 dark:border-slate-700 w-[40px]" rowSpan={2}>HAT</th>
                  <th className="bg-slate-100 dark:bg-slate-800 text-[10px] font-bold text-blue-600 dark:text-blue-400 py-2 px-1 text-center border-r border-slate-200 dark:border-slate-700 w-[90px]" rowSpan={2}>TOLERANS</th>
                  <th className="bg-slate-100 dark:bg-slate-800 text-[10px] font-bold text-slate-600 dark:text-slate-300 py-2 px-1 text-center border-r-2 border-slate-200 dark:border-slate-700 w-[90px]" rowSpan={2}>EKİPMAN</th>
                  {hours.map(h => (
                    <th key={h} colSpan={2} className="bg-emerald-50 dark:bg-emerald-950/30 text-[11px] font-extrabold text-emerald-800 dark:text-emerald-300 py-1.5 px-1 text-center border-r border-slate-200 dark:border-slate-700 last:border-r-0">
                      <div className="flex items-center justify-center gap-1.5">
                        <span>{h}</span>
                        {hasPermission('use_qc_autofill') && (
                          <Button
                            type="button"
                            size="icon"
                            variant="ghost"
                            onClick={() => handleAutoFillHour(h)}
                            className="h-5 w-5 p-0 text-amber-600 hover:text-amber-700 hover:bg-amber-100/80 dark:text-amber-400 dark:hover:bg-amber-950/60 rounded"
                            title={`${h} saati için verileri otomatik doldur`}
                          >
                            <Wand2 className="h-3 w-3" />
                          </Button>
                        )}
                      </div>
                    </th>
                  ))}
                  <th className="bg-slate-100 dark:bg-slate-800 text-[10px] font-bold text-slate-600 dark:text-slate-300 py-2 px-3 text-center border-l-2 border-slate-200 dark:border-slate-700 w-[180px]" rowSpan={2}>
                    AÇIKLAMA
                  </th>
                </tr>
                <tr className="border-b border-slate-200 dark:border-slate-700">
                  {hours.map(h => (
                    <React.Fragment key={h}>
                      <th className="bg-emerald-50/50 dark:bg-emerald-950/10 text-[9px] font-bold text-slate-500 py-1 text-center border-r border-slate-100 dark:border-slate-800 w-[70px]">MİN</th>
                      <th className="bg-emerald-50/50 dark:bg-emerald-950/10 text-[9px] font-bold text-slate-500 py-1 text-center border-r border-slate-200 dark:border-slate-700 last:border-r-0 w-[70px]">MAX</th>
                    </React.Fragment>
                  ))}
                </tr>
              </thead>
              <tbody>
                {paramGroups.map((group, gi) => (
                  <React.Fragment key={gi}>
                    {group.params.map((p, pi) => {
                      const isFirst = pi === 0;
                      const isLast = pi === group.params.length - 1;
                      return (
                        <tr key={p.id} className={`border-b ${isLast ? 'border-slate-200 dark:border-slate-700' : 'border-slate-100 dark:border-slate-800/50'} hover:bg-slate-50/50 dark:hover:bg-slate-800/10 transition-colors`}>
                          {/* Parametre Adı - sadece grubun ilk satırında göster, rowSpan ile */}
                          {isFirst && (
                            <td
                              rowSpan={group.params.length}
                              className="sticky left-0 z-10 bg-white dark:bg-slate-900 py-1.5 px-3 text-[11px] font-bold text-slate-800 dark:text-slate-200 border-r-2 border-slate-200 dark:border-slate-700 align-middle"
                            >
                              <span className="block leading-tight">{p.name}</span>
                            </td>
                          )}
                          <td className="py-1 px-1 text-center text-[11px] font-bold text-slate-700 dark:text-slate-300 border-r border-slate-100 dark:border-slate-800">{p.machineNo}</td>
                          <td className="py-1 px-1 text-center text-[11px] font-medium text-slate-500 border-r border-slate-100 dark:border-slate-800">{p.hatNo || '–'}</td>
                          <td className="py-1 px-1 text-center text-[10px] font-mono font-bold text-blue-600 dark:text-blue-400 border-r border-slate-100 dark:border-slate-800">{p.tolerance}</td>
                          {isFirst ? (
                            <td rowSpan={group.params.length} className="py-1 px-1 text-center text-[10px] text-slate-500 border-r-2 border-slate-200 dark:border-slate-700 align-middle">{p.equipment}</td>
                          ) : null}

                          {hours.map(h => {
                            const vMin = measurements[h]?.[p.id]?.min || "";
                            const vMax = measurements[h]?.[p.id]?.max || "";
                            const okMin = checkTol(vMin, p.tolerance);
                            const okMax = checkTol(vMax, p.tolerance);

                            if (p.isMaster) {
                              return (
                                <td key={h} colSpan={2} className="p-0.5 border-r border-slate-200 dark:border-slate-700 text-center align-middle">
                                  <button
                                    type="button"
                                    onClick={() => {
                                      let newVal = "";
                                      if (vMin === "") newVal = "OK";
                                      else if (vMin === "OK") newVal = "REJ";
                                      else newVal = "";
                                      handleChange(h, p.id, 'min', newVal);
                                      handleChange(h, p.id, 'max', newVal);
                                    }}
                                    className={`w-[90%] py-1 text-[10px] font-bold rounded border transition-all cursor-pointer select-none inline-flex items-center justify-center gap-1
                                      ${vMin === "OK" 
                                        ? 'bg-emerald-100 border-emerald-300 text-emerald-800 dark:bg-emerald-950/40 dark:border-emerald-800 dark:text-emerald-400'
                                        : vMin === "REJ"
                                          ? 'bg-red-100 border-red-300 text-red-800 dark:bg-red-950/40 dark:border-red-800 dark:text-red-400'
                                          : 'bg-slate-50 border-slate-200 text-slate-400 hover:bg-slate-100 dark:bg-slate-900 dark:border-slate-800 dark:text-slate-500'
                                      }`}
                                  >
                                    {vMin === "OK" ? "✓ UYGUN" : vMin === "REJ" ? "✗ REJ" : "Seçiniz"}
                                  </button>
                                </td>
                              );
                            }

                            return (
                              <React.Fragment key={h}>
                                <td className={`p-0.5 border-r border-slate-100 dark:border-slate-800/50 ${vMin && !okMin ? 'bg-red-50 dark:bg-red-950/20' : ''}`}>
                                  <input
                                    value={vMin}
                                    onChange={e => handleChange(h, p.id, 'min', e.target.value)}
                                    placeholder="–"
                                    className={`w-full h-7 text-center text-[11px] font-semibold rounded border bg-transparent outline-none focus:ring-1 transition-colors
                                      ${vMin && !okMin
                                        ? 'border-red-400 text-red-600 focus:ring-red-400 dark:text-red-400'
                                        : vMin
                                          ? 'border-emerald-300 text-emerald-700 focus:ring-emerald-400 dark:text-emerald-400 dark:border-emerald-700'
                                          : 'border-slate-200 text-slate-700 focus:ring-primary dark:border-slate-700 dark:text-slate-300'
                                      }`}
                                  />
                                </td>
                                <td className={`p-0.5 border-r border-slate-200 dark:border-slate-700 last:border-r-0 ${vMax && !okMax ? 'bg-red-50 dark:bg-red-950/20' : ''}`}>
                                  <input
                                    value={vMax}
                                    onChange={e => handleChange(h, p.id, 'max', e.target.value)}
                                    placeholder="–"
                                    className={`w-full h-7 text-center text-[11px] font-semibold rounded border bg-transparent outline-none focus:ring-1 transition-colors
                                      ${vMax && !okMax
                                        ? 'border-red-400 text-red-600 focus:ring-red-400 dark:text-red-400'
                                        : vMax
                                          ? 'border-emerald-300 text-emerald-700 focus:ring-emerald-400 dark:text-emerald-400 dark:border-emerald-700'
                                          : 'border-slate-200 text-slate-700 focus:ring-primary dark:border-slate-700 dark:text-slate-300'
                                      }`}
                                  />
                                </td>
                              </React.Fragment>
                            );
                          })}
                          <td className="p-1 border-l-2 border-slate-200 dark:border-slate-700">
                            <input
                              value={paramNotes[p.id] || ""}
                              onChange={e => setParamNotes(prev => ({ ...prev, [p.id]: e.target.value }))}
                              placeholder="Açıklama yazın..."
                              className="w-full h-7 px-2 text-[11px] rounded border border-slate-200 focus:ring-primary dark:border-slate-700 bg-transparent text-slate-800 dark:text-slate-200"
                            />
                          </td>
                        </tr>
                      );
                    })}
                  </React.Fragment>
                ))}

                {/* Kontrol Eden Kişiler Satırı */}
                <tr className="border-t-2 border-slate-300 bg-slate-50 dark:bg-slate-800/40">
                  <td colSpan={5} className="py-2 px-3 text-[10px] font-extrabold text-slate-700 dark:text-slate-300 text-left uppercase tracking-wider">
                    KONTROL EDEN PERSONEL
                  </td>
                  {hours.map(h => (
                    <td key={h} colSpan={2} className="p-1 text-center border-r border-slate-200 dark:border-slate-700 last:border-r-0">
                      <button
                        type="button"
                        onClick={() => {
                          setInspectors(prev => ({
                            ...prev,
                            [h]: prev[h] === (currentUser?.name || "") ? "" : (currentUser?.name || "")
                          }));
                        }}
                        className={`w-full py-1 px-1 text-[9px] font-bold rounded border transition-all truncate max-w-[130px]
                          ${inspectors[h] 
                            ? 'bg-amber-50 border-amber-300 text-amber-800 dark:bg-amber-950/20 dark:border-amber-700 dark:text-amber-400' 
                            : 'bg-white border-slate-200 text-slate-400 hover:bg-slate-50 dark:bg-slate-900 dark:border-slate-800 dark:text-slate-500'
                          }`}
                      >
                        {inspectors[h] || "İsim Doldur"}
                      </button>
                    </td>
                  ))}
                  <td className="border-l-2 border-slate-200 dark:border-slate-700 bg-slate-100/50"></td>
                </tr>
              </tbody>
            </table>
          </div>

          {/* Alt bilgi */}
          <div className="px-4 py-2.5 bg-slate-50 dark:bg-slate-900/50 border-t flex items-center justify-between text-[10px] text-slate-500">
            <div className="flex items-center gap-4">
              <span className="flex items-center gap-1"><span className="inline-block w-2.5 h-2.5 rounded-sm bg-emerald-100 border border-emerald-300" /> Tolerans dahilinde</span>
              <span className="flex items-center gap-1"><span className="inline-block w-2.5 h-2.5 rounded-sm bg-red-100 border border-red-300" /> Tolerans dışı</span>
            </div>
            <Button onClick={handleSave} disabled={isSaving || isLoading} size="sm" className="h-8 text-[11px] font-bold bg-emerald-600 hover:bg-emerald-700 text-white">
              {isSaving ? <Loader2 className="mr-1 h-3 w-3 animate-spin" /> : <CheckCircle2 className="mr-1 h-3 w-3" />}
              Ölçümleri Kaydet
            </Button>
          </div>
        </div>
      ) : activeTemplate ? (
        <div className="text-center py-12 text-sm text-slate-500">Bu şablonda parametre tanımlanmamış.</div>
      ) : null}
    </div>
  );
}
