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
  Plus, 
  Trash2, 
  Save, 
  Settings, 
  ArrowLeft, 
  PlusCircle, 
  ClipboardList, 
  Edit3 
} from "lucide-react";
import { collection, addDoc, doc, setDoc, getDocs, deleteDoc, query, orderBy } from "firebase/firestore";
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
  id?: string;
  name: string;
  process: string;
  controlHours: string[];
  parameters: QCParameter[];
  createdAt?: string;
  updatedAt?: string;
}

export default function QualityControlTemplateDefinition() {
  const { currentUser, hasPermission, dataLoaded } = useStore();
  const { toast } = useToast();
  const router = useRouter();

  // --- SECURE ROUTE CHECK ---
  React.useEffect(() => {
    if (dataLoaded.users && !hasPermission('qc_define_template')) {
      toast({
        title: "Yetkisiz Erişim",
        description: "Şablon tanımlama yetkiniz bulunmamaktadır.",
        variant: "destructive"
      });
      router.replace("/dashboard");
    }
  }, [dataLoaded, hasPermission, router, toast]);

  // --- STATE ---
  const [templates, setTemplates] = React.useState<QCTemplate[]>([]);
  const [selectedTemplate, setSelectedTemplate] = React.useState<QCTemplate | null>(null);
  
  // Form State
  const [templateName, setTemplateName] = React.useState<string>("");
  const [selectedProcess, setSelectedProcess] = React.useState<string>("FMJ PRES");
  const [controlHoursInput, setControlHoursInput] = React.useState<string>("09:30, 11:30, 14:00, 15:30");
  const [parameters, setParameters] = React.useState<QCParameter[]>([]);

  const [isLoading, setIsLoading] = React.useState<boolean>(false);
  const [isSaving, setIsSaving] = React.useState<boolean>(false);

  // --- LOAD TEMPLATES FROM FIRESTORE ---
  const loadTemplates = async () => {
    setIsLoading(true);
    try {
      const q = query(collection(db, "qualityControlTemplates"), orderBy("name"));
      const snapshot = await getDocs(q);
      const list = snapshot.docs.map(d => ({ id: d.id, ...d.data() } as QCTemplate));
      setTemplates(list);
    } catch (err: any) {
      toast({
        title: "Hata",
        description: "Şablonlar yüklenirken hata oluştu: " + err.message,
        variant: "destructive"
      });
    } finally {
      setIsLoading(false);
    }
  };

  React.useEffect(() => {
    loadTemplates();
  }, []);

  // --- SELECT TEMPLATE ---
  const handleSelectTemplate = (tpl: QCTemplate | null) => {
    setSelectedTemplate(tpl);
    if (tpl) {
      setTemplateName(tpl.name);
      setSelectedProcess(tpl.process);
      setControlHoursInput(tpl.controlHours.join(", "));
      setParameters(tpl.parameters || []);
    } else {
      // Yeni Şablon Modu
      setTemplateName("");
      setSelectedProcess("FMJ PRES");
      setControlHoursInput("09:30, 11:30, 14:00, 15:30");
      setParameters([]);
    }
  };

  // --- PARAMETER OPERATIONS ---
  const handleAddParameter = () => {
    const newParam: QCParameter = {
      id: `param_${Date.now()}`,
      name: "",
      machineNo: "1",
      hatNo: "",
      tolerance: "",
      equipment: ""
    };
    setParameters(prev => [...prev, newParam]);
  };

  const handleRemoveParameter = (id: string) => {
    setParameters(prev => prev.filter(p => p.id !== id));
  };

  const handleParamChange = (id: string, field: keyof QCParameter, value: string) => {
    setParameters(prev => prev.map(p => {
      if (p.id === id) {
        return { ...p, [field]: value };
      }
      return p;
    }));
  };

  // --- SAVE TEMPLATE ---
  const handleSaveTemplate = async () => {
    if (!templateName.trim()) {
      toast({
        title: "Uyarı",
        description: "Lütfen şablon adını girin.",
        variant: "destructive"
      });
      return;
    }

    if (parameters.length === 0) {
      toast({
        title: "Uyarı",
        description: "Lütfen en az 1 adet ölçüm parametresi ekleyin.",
        variant: "destructive"
      });
      return;
    }

    // Boş parametre isimlerini engelle
    const hasEmptyParam = parameters.some(p => !p.name.trim() || !p.tolerance.trim());
    if (hasEmptyParam) {
      toast({
        title: "Uyarı",
        description: "Lütfen tüm parametrelerin adını ve tolerans aralığını doldurun.",
        variant: "destructive"
      });
      return;
    }

    setIsSaving(true);
    try {
      // Saat girdisini temizle ve diziye çevir
      const hours = controlHoursInput
        .split(",")
        .map(h => h.trim())
        .filter(h => h.length > 0);

      const templateData: Omit<QCTemplate, "id"> = {
        name: templateName.trim(),
        process: selectedProcess,
        controlHours: hours,
        parameters: parameters,
        updatedAt: new Date().toISOString()
      };

      if (selectedTemplate?.id) {
        // Güncelle
        await setDoc(doc(db, "qualityControlTemplates", selectedTemplate.id), templateData, { merge: true });
        toast({
          title: "Başarılı",
          description: `"${templateName}" şablonu başarıyla güncellendi.`,
        });
      } else {
        // Yeni Ekle
        await addDoc(collection(db, "qualityControlTemplates"), {
          ...templateData,
          createdAt: new Date().toISOString()
        });
        toast({
          title: "Başarılı",
          description: `"${templateName}" şablonu başarıyla oluşturuldu.`,
        });
      }

      // Temizle ve yenile
      handleSelectTemplate(null);
      await loadTemplates();
    } catch (err: any) {
      toast({
        title: "Hata",
        description: "Şablon kaydedilirken hata oluştu: " + err.message,
        variant: "destructive"
      });
    } finally {
      setIsSaving(false);
    }
  };

  // --- DELETE TEMPLATE ---
  const handleDeleteTemplate = async (id: string, name: string) => {
    if (!window.confirm(`"${name}" şablonunu tamamen silmek istediğinize emin misiniz?`)) {
      return;
    }

    try {
      await deleteDoc(doc(db, "qualityControlTemplates", id));
      toast({
        title: "Başarılı",
        description: "Şablon başarıyla silindi.",
      });
      if (selectedTemplate?.id === id) {
        handleSelectTemplate(null);
      }
      await loadTemplates();
    } catch (err: any) {
      toast({
        title: "Hata",
        description: "Şablon silinirken hata oluştu: " + err.message,
        variant: "destructive"
      });
    }
  };

  // --- RENDER ---
  return (
    <div className="space-y-6 p-1">
      <div>
        <h1 className="text-3xl font-extrabold tracking-tight text-slate-900 dark:text-slate-50">
          Kalite Form Şablon Tanımlama
        </h1>
        <p className="text-sm text-slate-500 dark:text-slate-400">
          Kalite kontrol formlarının ürün bazlı şablonlarını, parametrelerini ve ölçüm saatlerini düzenleyin.
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Şablon Listesi */}
        <Card className="shadow-md border-slate-100 dark:border-slate-800">
          <CardHeader className="py-4 bg-slate-50/50 dark:bg-slate-900/30 border-b flex flex-row items-center justify-between">
            <CardTitle className="text-sm font-semibold flex items-center gap-2">
              <ClipboardList className="h-4 w-4 text-primary" />
              Aktif Şablonlar
            </CardTitle>
            <Button size="sm" onClick={() => handleSelectTemplate(null)} className="h-7 text-xs font-bold bg-primary text-white">
              <Plus className="mr-1 h-3.5 w-3.5" />
              Yeni Ekle
            </Button>
          </CardHeader>
          <CardContent className="p-4 space-y-2 max-h-[500px] overflow-y-auto">
            {isLoading ? (
              <div className="flex h-40 w-full items-center justify-center">
                <Loader2 className="h-6 w-6 animate-spin text-primary" />
              </div>
            ) : templates.length === 0 ? (
              <div className="text-center py-8 text-xs text-slate-500">
                Kayıtlı kalite şablonu bulunmamaktadır.
              </div>
            ) : (
              templates.map(tpl => (
                <div 
                  key={tpl.id}
                  className={`p-3 rounded-lg border text-xs flex items-center justify-between transition-all cursor-pointer ${
                    selectedTemplate?.id === tpl.id 
                      ? "border-primary bg-primary/5 dark:bg-primary/10 shadow-sm" 
                      : "border-slate-100 hover:bg-slate-50 dark:border-slate-800 dark:hover:bg-slate-800/20"
                  }`}
                  onClick={() => handleSelectTemplate(tpl)}
                >
                  <div className="space-y-1">
                    <div className="font-bold text-slate-800 dark:text-slate-200">{tpl.name}</div>
                    <div className="text-[10px] text-slate-500 font-mono">{tpl.process}</div>
                  </div>
                  <div className="flex items-center gap-1.5" onClick={e => e.stopPropagation()}>
                    <Button 
                      size="icon" 
                      variant="ghost" 
                      className="h-7 w-7 text-destructive hover:bg-destructive/10"
                      onClick={() => handleDeleteTemplate(tpl.id!, tpl.name)}
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </Button>
                  </div>
                </div>
              ))
            )}
          </CardContent>
        </Card>

        {/* Şablon Oluşturma/Düzenleme Formu */}
        <Card className="shadow-lg lg:col-span-2 border-slate-200 dark:border-slate-800">
          <CardHeader className="py-4 bg-slate-50 dark:bg-slate-900/50 border-b">
            <CardTitle className="text-base font-bold flex items-center gap-2">
              <Settings className="h-4.5 w-4.5 text-primary" />
              <span>{selectedTemplate ? `Şablonu Düzenle: ${selectedTemplate.name}` : "Yeni Kalite Şablonu Oluştur"}</span>
            </CardTitle>
          </CardHeader>
          <CardContent className="p-5 space-y-6">
            
            {/* Temel Bilgiler Grid */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <Label className="text-xs font-semibold text-slate-600 dark:text-slate-400">Şablon İsmi (Ürün)</Label>
                <Input 
                  placeholder="Örn: FMJ Pres - 124 Grain" 
                  value={templateName}
                  onChange={(e) => setTemplateName(e.target.value)}
                />
              </div>

              <div className="space-y-1.5">
                <Label className="text-xs font-semibold text-slate-600 dark:text-slate-400">Üretim Prosesi</Label>
                <Select value={selectedProcess} onValueChange={setSelectedProcess}>
                  <SelectTrigger>
                    <SelectValue placeholder="Proses seçin..." />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="FMJ PRES">FMJ PRES</SelectItem>
                    <SelectItem value="Lead Core">Lead Core (Kurşun Nüve)</SelectItem>
                    <SelectItem value="KOVAN PRES">KOVAN PRES</SelectItem>
                    <SelectItem value="TIRNAK AÇMA">TIRNAK AÇMA</SelectItem>
                    <SelectItem value="KAPSÜL ÇAKMA">KAPSÜL ÇAKMA</SelectItem>
                    <SelectItem value="OTO DOLUM">OTO DOLUM</SelectItem>
                    <SelectItem value="MEK DOLUM">MEK DOLUM</SelectItem>
                    <SelectItem value="5.56mm KÇ">5.56mm KÇ</SelectItem>
                    <SelectItem value="5.56mm DOLUM">5.56mm DOLUM</SelectItem>
                    <SelectItem value="ÖRS 9 mm">ÖRS 9 mm</SelectItem>
                    <SelectItem value="CUP 9 mm">CUP 9 mm</SelectItem>
                    <SelectItem value="ÖRS 5,56 mm">ÖRS 5,56 mm</SelectItem>
                    <SelectItem value="CUP 5,56 mm">CUP 5,56 mm</SelectItem>
                    <SelectItem value="CUP 7,62 mm">CUP 7,62 mm</SelectItem>
                    <SelectItem value="ÖRS 7,62 mm">ÖRS 7,62 mm</SelectItem>
                    <SelectItem value="Paketleme">Paketleme</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>

            <div className="space-y-1.5">
              <Label className="text-xs font-semibold text-slate-600 dark:text-slate-400">
                Kontrol Saatleri (Virgülle Ayırın)
              </Label>
              <Input 
                placeholder="Örn: 09:30, 11:30, 14:00, 15:30" 
                value={controlHoursInput}
                onChange={(e) => setControlHoursInput(e.target.value)}
              />
              <span className="text-[10px] text-slate-500">
                * Vardiyada hangi saatlerde ölçüm alınacağını virgülle ayırarak girin.
              </span>
            </div>

            {/* Ölçüm Parametreleri Matrisi */}
            <div className="space-y-3 pt-2">
              <div className="flex items-center justify-between border-b pb-2">
                <Label className="text-xs font-bold text-slate-700 dark:text-slate-300 uppercase tracking-wider">
                  ÖLÇÜM PARAMETRELERİ
                </Label>
                <Button 
                  size="sm" 
                  variant="outline" 
                  onClick={handleAddParameter} 
                  className="h-8 text-xs font-bold border-dashed border-primary text-primary hover:bg-primary/5"
                >
                  <PlusCircle className="mr-1.5 h-3.5 w-3.5" />
                  Parametre Ekle
                </Button>
              </div>

              {parameters.length === 0 ? (
                <div className="text-center py-10 border border-dashed rounded-lg text-xs text-slate-500">
                  Henüz bir ölçüm parametresi eklenmedi. Lütfen sağ üstteki butondan parametre ekleyin.
                </div>
              ) : (
                <div className="space-y-3 max-h-[400px] overflow-y-auto pr-1">
                  {parameters.map((param, idx) => (
                    <div 
                      key={param.id} 
                      className="p-3 bg-slate-50 dark:bg-slate-900/30 border rounded-lg grid grid-cols-1 md:grid-cols-12 gap-3 items-center"
                    >
                      <div className="md:col-span-4 space-y-1">
                        <Label className="text-[10px] font-semibold text-slate-500">Parametre İsmi</Label>
                        <Input 
                          placeholder="Örn: Ağırlık (gr), Çap (mm)" 
                          value={param.name}
                          onChange={(e) => handleParamChange(param.id, 'name', e.target.value)}
                          className="h-8 text-xs"
                        />
                      </div>

                      <div className="md:col-span-2 space-y-1">
                        <Label className="text-[10px] font-semibold text-slate-500">Makine No</Label>
                        <Input 
                          placeholder="Örn: 1" 
                          value={param.machineNo}
                          onChange={(e) => handleParamChange(param.id, 'machineNo', e.target.value)}
                          className="h-8 text-xs text-center"
                        />
                      </div>

                      <div className="md:col-span-3 space-y-1">
                        <Label className="text-[10px] font-semibold text-slate-500">Tolerans Sınırları</Label>
                        <Input 
                          placeholder="Örn: 7.96 - 8.10" 
                          value={param.tolerance}
                          onChange={(e) => handleParamChange(param.id, 'tolerance', e.target.value)}
                          className="h-8 text-xs text-center font-mono font-bold text-blue-700 dark:text-blue-400"
                        />
                      </div>

                      <div className="md:col-span-2 space-y-1">
                        <Label className="text-[10px] font-semibold text-slate-500">Ölçüm Cihazı</Label>
                        <Input 
                          placeholder="Örn: Terazi, Kumpas" 
                          value={param.equipment}
                          onChange={(e) => handleParamChange(param.id, 'equipment', e.target.value)}
                          className="h-8 text-xs"
                        />
                      </div>

                      <div className="md:col-span-1 text-right pt-4 md:pt-0">
                        <Button 
                          size="icon" 
                          variant="ghost" 
                          onClick={() => handleRemoveParameter(param.id)} 
                          className="h-8 w-8 text-destructive hover:bg-destructive/10"
                        >
                          <Trash2 className="h-4 w-4" />
                        </Button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

          </CardContent>
          <CardFooter className="py-4 px-6 bg-slate-50 dark:bg-slate-900/30 border-t flex justify-end gap-3">
            {selectedTemplate && (
              <Button variant="outline" size="sm" onClick={() => handleSelectTemplate(null)} className="font-bold text-xs">
                İptal Et
              </Button>
            )}
            <Button 
              onClick={handleSaveTemplate} 
              disabled={isSaving} 
              className="font-bold text-xs bg-emerald-600 hover:bg-emerald-700 text-white"
            >
              {isSaving ? (
                <>
                  <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" />
                  Kaydediliyor...
                </>
              ) : (
                <>
                  <Save className="mr-1.5 h-3.5 w-3.5" />
                  Şablonu Kaydet
                </>
              )}
            </Button>
          </CardFooter>
        </Card>
      </div>
    </div>
  );
}
