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
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { 
  Loader2, 
  Plus, 
  Trash2, 
  Save, 
  Settings, 
  ArrowLeft, 
  PlusCircle, 
  ClipboardList, 
  Edit3,
  Eye,
  ArrowUp,
  ArrowDown,
  GripVertical,
  Copy
} from "lucide-react";
import { collection, addDoc, doc, setDoc, getDocs, deleteDoc, query, orderBy, writeBatch } from "firebase/firestore";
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
  id?: string;
  name: string;
  process: string;
  controlHours: string[];
  parameters: QCParameter[];
  sortOrder?: number;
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
  const [controlHoursInput, setControlHoursInput] = React.useState<string>("09:30, 11:30, 14:00, 15:30");
  const [parameters, setParameters] = React.useState<QCParameter[]>([]);
  const [sortOrder, setSortOrder] = React.useState<string>("0");

  // Preview State
  const [previewTemplate, setPreviewTemplate] = React.useState<QCTemplate | null>(null);
  const [isPreviewOpen, setIsPreviewOpen] = React.useState<boolean>(false);

  const [isLoading, setIsLoading] = React.useState<boolean>(false);
  const [isSaving, setIsSaving] = React.useState<boolean>(false);

  // --- LOAD TEMPLATES FROM FIRESTORE ---
  const loadTemplates = async () => {
    setIsLoading(true);
    try {
      const q = query(collection(db, "qualityControlTemplates"));
      const snapshot = await getDocs(q);
      const list = snapshot.docs.map(d => ({ id: d.id, ...d.data() } as QCTemplate));
      list.sort((a, b) => (a.sortOrder ?? 9999) - (b.sortOrder ?? 9999));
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
      setControlHoursInput(tpl.controlHours.join(", "));
      setParameters(tpl.parameters || []);
      setSortOrder(String(tpl.sortOrder || 1));
    } else {
      // Yeni Şablon Modu
      setTemplateName("");
      setControlHoursInput("09:30, 11:30, 14:00, 15:30");
      setParameters([]);
      const nextOrder = templates.length > 0 ? Math.max(...templates.map(t => t.sortOrder || 0)) + 1 : 1;
      setSortOrder(String(nextOrder));
    }
  };

  // --- PARAMETER OPERATIONS ---
  const moveParameterUp = (index: number) => {
    if (index === 0) return;
    setParameters(prev => {
      const arr = [...prev];
      const temp = arr[index];
      arr[index] = arr[index - 1];
      arr[index - 1] = temp;
      return arr;
    });
  };

  const moveParameterDown = (index: number) => {
    if (index === parameters.length - 1) return;
    setParameters(prev => {
      const arr = [...prev];
      const temp = arr[index];
      arr[index] = arr[index + 1];
      arr[index + 1] = temp;
      return arr;
    });
  };

  const moveTemplateUp = async (index: number) => {
    if (index === 0) return;
    const newList = [...templates];
    const temp = newList[index];
    newList[index] = newList[index - 1];
    newList[index - 1] = temp;

    const updatedList = newList.map((t, idx) => ({ ...t, sortOrder: idx + 1 }));
    setTemplates(updatedList);

    try {
      const batch = writeBatch(db);
      updatedList.forEach(t => {
        if (t.id) {
          batch.set(doc(db, "qualityControlTemplates", t.id), { sortOrder: t.sortOrder }, { merge: true });
        }
      });
      await batch.commit();
      toast({ title: "Başarılı", description: "Şablon sıralaması güncellendi." });
    } catch (err: any) {
      toast({ title: "Hata", description: "Sıralama güncellenemedi: " + err.message, variant: "destructive" });
    }
  };

  const moveTemplateDown = async (index: number) => {
    if (index === templates.length - 1) return;
    const newList = [...templates];
    const temp = newList[index];
    newList[index] = newList[index + 1];
    newList[index + 1] = temp;

    const updatedList = newList.map((t, idx) => ({ ...t, sortOrder: idx + 1 }));
    setTemplates(updatedList);

    try {
      const batch = writeBatch(db);
      updatedList.forEach(t => {
        if (t.id) {
          batch.set(doc(db, "qualityControlTemplates", t.id), { sortOrder: t.sortOrder }, { merge: true });
        }
      });
      await batch.commit();
      toast({ title: "Başarılı", description: "Şablon sıralaması güncellendi." });
    } catch (err: any) {
      toast({ title: "Hata", description: "Sıralama güncellenemedi: " + err.message, variant: "destructive" });
    }
  };

  // --- DRAG AND DROP TEMPLATES ---
  const dragTemplateIndex = React.useRef<number | null>(null);
  const dragOverTemplateIndex = React.useRef<number | null>(null);

  const handleTemplateDragStart = (index: number) => {
    dragTemplateIndex.current = index;
  };

  const handleTemplateDragOver = (e: React.DragEvent, index: number) => {
    e.preventDefault();
    dragOverTemplateIndex.current = index;
  };

  const handleTemplateDragEnd = async () => {
    if (dragTemplateIndex.current === null || dragOverTemplateIndex.current === null) return;
    if (dragTemplateIndex.current === dragOverTemplateIndex.current) return;

    const newList = [...templates];
    const draggedItem = newList[dragTemplateIndex.current];
    newList.splice(dragTemplateIndex.current, 1);
    newList.splice(dragOverTemplateIndex.current, 0, draggedItem);

    const updatedList = newList.map((t, idx) => ({ ...t, sortOrder: idx + 1 }));
    setTemplates(updatedList);

    dragTemplateIndex.current = null;
    dragOverTemplateIndex.current = null;

    try {
      const batch = writeBatch(db);
      updatedList.forEach(t => {
        if (t.id) {
          batch.set(doc(db, "qualityControlTemplates", t.id), { sortOrder: t.sortOrder }, { merge: true });
        }
      });
      await batch.commit();
      toast({ title: "Başarılı", description: "Şablon sıralaması güncellendi." });
    } catch (err: any) {
      toast({ title: "Hata", description: "Sıralama güncellenemedi: " + err.message, variant: "destructive" });
    }
  };

  // --- DRAG AND DROP PARAMETERS ---
  const dragParamIndex = React.useRef<number | null>(null);
  const dragOverParamIndex = React.useRef<number | null>(null);

  const handleParamDragStart = (index: number) => {
    dragParamIndex.current = index;
  };

  const handleParamDragOver = (e: React.DragEvent, index: number) => {
    e.preventDefault();
    dragOverParamIndex.current = index;
  };

  const handleParamDragEnd = () => {
    if (dragParamIndex.current === null || dragOverParamIndex.current === null) return;
    if (dragParamIndex.current === dragOverParamIndex.current) return;

    const newList = [...parameters];
    const draggedItem = newList[dragParamIndex.current];
    newList.splice(dragParamIndex.current, 1);
    newList.splice(dragOverParamIndex.current, 0, draggedItem);

    setParameters(newList);

    dragParamIndex.current = null;
    dragOverParamIndex.current = null;
  };

  const handleAddParameter = () => {
    const newParam: QCParameter = {
      id: `param_${Date.now()}`,
      name: "",
      machineNo: "1",
      hatNo: "",
      tolerance: "",
      equipment: "",
      isMaster: false
    };
    setParameters(prev => [...prev, newParam]);
  };

  const handleRemoveParameter = (id: string) => {
    setParameters(prev => prev.filter(p => p.id !== id));
  };

  const handleParamChange = (id: string, field: keyof QCParameter, value: any) => {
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
    const hasEmptyParam = parameters.some(p => !p.name.trim());
    if (hasEmptyParam) {
      toast({
        title: "Uyarı",
        description: "Lütfen tüm parametrelerin adını doldurun.",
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

      const parsedOrder = parseInt(sortOrder, 10);
      const calculatedSortOrder = !isNaN(parsedOrder) && parsedOrder > 0
        ? parsedOrder
        : (selectedTemplate?.sortOrder ?? (templates.length > 0 ? Math.max(...templates.map(t => t.sortOrder || 0)) + 1 : 1));

      const templateData: Omit<QCTemplate, "id"> = {
        name: templateName.trim(),
        process: "",
        controlHours: hours,
        parameters: parameters,
        sortOrder: calculatedSortOrder,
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

  // --- DUPLICATE TEMPLATE ---
  const handleDuplicateTemplate = async (tpl: QCTemplate, e: React.MouseEvent) => {
    e.stopPropagation();
    if (!window.confirm(`"${tpl.name}" şablonunu kopyalamak istediğinize emin misiniz?`)) {
      return;
    }

    try {
      const calculatedSortOrder = templates.length > 0 
        ? Math.max(...templates.map(t => t.sortOrder || 0)) + 1 
        : 1;

      const templateData = {
        name: `${tpl.name} - Kopya`,
        process: tpl.process || "",
        controlHours: [...tpl.controlHours],
        parameters: tpl.parameters.map(p => ({
          ...p,
          id: `param_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`
        })),
        sortOrder: calculatedSortOrder,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString()
      };

      await addDoc(collection(db, "qualityControlTemplates"), templateData);
      toast({
        title: "Başarılı",
        description: `"${tpl.name}" şablonu başarıyla kopyalandı.`,
      });
      await loadTemplates();
    } catch (err: any) {
      toast({
        title: "Hata",
        description: "Şablon kopyalanırken hata oluştu: " + err.message,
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
              templates.map((tpl, idx) => (
                <div 
                  key={tpl.id}
                  draggable={true}
                  onDragStart={() => handleTemplateDragStart(idx)}
                  onDragOver={(e) => handleTemplateDragOver(e, idx)}
                  onDragEnd={handleTemplateDragEnd}
                  className={`p-2.5 rounded-lg border text-xs flex items-center justify-between transition-all cursor-pointer select-none active:opacity-60 ${
                    selectedTemplate?.id === tpl.id 
                      ? "border-primary bg-primary/5 dark:bg-primary/10 shadow-sm" 
                      : "border-slate-100 hover:bg-slate-50 dark:border-slate-800 dark:hover:bg-slate-800/20"
                  }`}
                  onClick={() => handleSelectTemplate(tpl)}
                >
                  <div className="flex items-center gap-1">
                    <GripVertical className="h-3.5 w-3.5 text-slate-400 cursor-grab active:cursor-grabbing mr-0.5" />
                    {/* Sıralama okları */}
                    <div className="flex flex-col gap-0.5" onClick={e => e.stopPropagation()}>
                      <Button
                        size="icon"
                        variant="ghost"
                        onClick={() => moveTemplateUp(idx)}
                        disabled={idx === 0}
                        className="h-5 w-5 hover:bg-slate-200 dark:hover:bg-slate-800 text-slate-500 disabled:opacity-20"
                        title="Yukarı Taşı"
                      >
                        <ArrowUp className="h-3 w-3" />
                      </Button>
                      <Button
                        size="icon"
                        variant="ghost"
                        onClick={() => moveTemplateDown(idx)}
                        disabled={idx === templates.length - 1}
                        className="h-5 w-5 hover:bg-slate-200 dark:hover:bg-slate-800 text-slate-500 disabled:opacity-20"
                        title="Aşağı Taşı"
                      >
                        <ArrowDown className="h-3 w-3" />
                      </Button>
                    </div>

                    <div className="space-y-0.5">
                      <div className="font-bold text-slate-800 dark:text-slate-200 flex items-center gap-1">
                        {tpl.name}
                        {tpl.sortOrder ? (
                          <span className="text-[9px] text-indigo-600 bg-indigo-50 dark:bg-indigo-950/40 px-1 rounded font-extrabold">
                            {tpl.sortOrder}
                          </span>
                        ) : null}
                      </div>
                    </div>
                  </div>
                  <div className="flex items-center gap-1" onClick={e => e.stopPropagation()}>
                    <Button 
                      size="icon" 
                      variant="ghost" 
                      className="h-7 w-7 text-indigo-600 hover:bg-indigo-50 dark:text-indigo-400 dark:hover:bg-indigo-950/30"
                      onClick={() => {
                        setPreviewTemplate(tpl);
                        setIsPreviewOpen(true);
                      }}
                      title="Şablonu Önizle"
                    >
                      <Eye className="h-3.5 w-3.5" />
                    </Button>
                    <Button 
                      size="icon" 
                      variant="ghost" 
                      className="h-7 w-7 text-blue-600 hover:bg-blue-50 dark:text-blue-400 dark:hover:bg-blue-950/30"
                      onClick={(e) => handleDuplicateTemplate(tpl, e)}
                      disabled={!hasPermission('qc_define_template')}
                      title="Şablonu Kopyala"
                    >
                      <Copy className="h-3.5 w-3.5" />
                    </Button>
                    <Button 
                      size="icon" 
                      variant="ghost" 
                      className="h-7 w-7 text-destructive hover:bg-destructive/10"
                      onClick={() => handleDeleteTemplate(tpl.id!, tpl.name)}
                      disabled={!hasPermission('qc_define_template')}
                      title="Şablonu Sil"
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
              <div className="space-y-1.5 md:col-span-1">
                <Label className="text-xs font-semibold text-slate-600 dark:text-slate-400">Şablon İsmi (Ürün)</Label>
                <Input 
                  placeholder="Örn: FMJ Pres - 124 Grain" 
                  value={templateName}
                  onChange={(e) => setTemplateName(e.target.value)}
                />
              </div>

              <div className="space-y-1.5 md:col-span-1">
                <Label className="text-xs font-semibold text-slate-600 dark:text-slate-400">Sıra No (Listeleme Sırası)</Label>
                <Input 
                  type="number"
                  min="1"
                  placeholder="Örn: 1, 2, 3" 
                  value={sortOrder}
                  onChange={(e) => setSortOrder(e.target.value)}
                />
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
                      draggable={true}
                      onDragStart={() => handleParamDragStart(idx)}
                      onDragOver={(e) => handleParamDragOver(e, idx)}
                      onDragEnd={handleParamDragEnd}
                      className="p-3 bg-slate-50 dark:bg-slate-900/30 border rounded-lg grid grid-cols-1 md:grid-cols-12 gap-3 items-center select-none active:opacity-75"
                    >
                      <div className="md:col-span-1 flex items-center justify-center gap-1.5">
                        <GripVertical className="h-4 w-4 text-slate-400 cursor-grab active:cursor-grabbing" />
                        <div className="flex flex-col gap-0.5">
                          <Button 
                            type="button" 
                            size="icon" 
                            variant="ghost" 
                            onClick={() => moveParameterUp(idx)}
                            disabled={idx === 0}
                            className="h-5 w-5 text-slate-500 hover:text-slate-900 disabled:opacity-25 hover:bg-slate-200 dark:hover:bg-slate-800 text-[9px] font-bold"
                            title="Yukarı Taşı"
                          >
                            ▲
                          </Button>
                          <Button 
                            type="button" 
                            size="icon" 
                            variant="ghost" 
                            onClick={() => moveParameterDown(idx)}
                            disabled={idx === parameters.length - 1}
                            className="h-5 w-5 text-slate-500 hover:text-slate-900 disabled:opacity-25 hover:bg-slate-200 dark:hover:bg-slate-800 text-[9px] font-bold"
                            title="Aşağı Taşı"
                          >
                            ▼
                          </Button>
                        </div>
                      </div>

                      <div className="md:col-span-3 space-y-1">
                        <Label className="text-[10px] font-semibold text-slate-500">Parametre İsmi</Label>
                        <Input 
                          placeholder="Örn: Ağırlık (gr), Çap (mm)" 
                          value={param.name}
                          onChange={(e) => handleParamChange(param.id, 'name', e.target.value)}
                          className="h-8 text-xs"
                        />
                      </div>

                      <div className="md:col-span-1 space-y-1">
                        <Label className="text-[10px] font-semibold text-slate-500 text-center block">Makine</Label>
                        <Input 
                          placeholder="No" 
                          value={param.machineNo}
                          onChange={(e) => handleParamChange(param.id, 'machineNo', e.target.value)}
                          className="h-8 text-xs text-center"
                        />
                      </div>

                      <div className="md:col-span-1.5 flex flex-col items-center justify-center space-y-1">
                        <Label className="text-[10px] font-semibold text-slate-500">Mastar</Label>
                        <input 
                          type="checkbox"
                          checked={!!param.isMaster}
                          onChange={(e) => {
                            const isChecked = e.target.checked;
                            handleParamChange(param.id, 'isMaster', isChecked);
                            if (isChecked) {
                              handleParamChange(param.id, 'tolerance', "Mastar Kontrolü");
                              handleParamChange(param.id, 'equipment', "Mastar");
                            } else {
                              handleParamChange(param.id, 'tolerance', "");
                              handleParamChange(param.id, 'equipment', "");
                            }
                          }}
                          className="h-4 w-4 rounded border-slate-300 text-primary focus:ring-primary cursor-pointer"
                        />
                      </div>

                      <div className="md:col-span-2.5 space-y-1">
                        <Label className="text-[10px] font-semibold text-slate-500">Tolerans Sınırları</Label>
                        <Input 
                          placeholder="Örn: 7.96 - 8.10" 
                          value={param.tolerance}
                          disabled={param.isMaster}
                          onChange={(e) => handleParamChange(param.id, 'tolerance', e.target.value)}
                          className="h-8 text-xs text-center font-mono font-bold text-blue-700 dark:text-blue-400 disabled:bg-slate-100 disabled:text-slate-500"
                        />
                      </div>

                      <div className="md:col-span-2 space-y-1">
                        <Label className="text-[10px] font-semibold text-slate-500">Ölçüm Cihazı</Label>
                        <Input 
                          placeholder="Örn: Terazi, Kumpas" 
                          value={param.equipment}
                          disabled={param.isMaster}
                          onChange={(e) => handleParamChange(param.id, 'equipment', e.target.value)}
                          className="h-8 text-xs disabled:bg-slate-100 disabled:text-slate-500"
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

      {/* Şablon Önizleme Modali */}
      <Dialog open={isPreviewOpen} onOpenChange={setIsPreviewOpen}>
        <DialogContent className="max-w-4xl max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle className="text-base font-bold flex items-center gap-2 text-indigo-700">
              <Eye className="h-4.5 w-4.5" />
              Şablon Önizleme: {previewTemplate?.name}
            </DialogTitle>
            <DialogDescription className="text-xs">
              Bu şablonun veri giriş tablosunda nasıl listeleneceğini ve yapısını inceleyin.
            </DialogDescription>
          </DialogHeader>

          {previewTemplate && (
            <div className="space-y-4 py-2">
              <div className="grid grid-cols-2 md:grid-cols-3 gap-2 text-xs border p-3 rounded-lg bg-slate-50 dark:bg-slate-900/40">
                <div><strong>Şablon Adı:</strong> <span className="text-slate-700 dark:text-slate-300">{previewTemplate.name}</span></div>
                <div><strong>Sıra No:</strong> <span className="text-indigo-700 font-bold">{previewTemplate.sortOrder || 0}</span></div>
                <div><strong>Kontrol Saatleri:</strong> <span className="text-slate-700 dark:text-slate-300">{previewTemplate.controlHours?.join(", ")}</span></div>
              </div>

              <div className="border rounded-lg overflow-hidden">
                <table className="w-full text-xs text-left border-collapse">
                  <thead>
                    <tr className="bg-slate-100 dark:bg-slate-800 border-b font-bold text-slate-700">
                      <th className="py-2 px-3 border-r">Parametre / Ölçüm Noktası</th>
                      <th className="py-2 px-2 text-center border-r">Makine No</th>
                      <th className="py-2 px-2 text-center border-r">Tolerans</th>
                      <th className="py-2 px-2 border-r">Ölçüm Cihazı</th>
                      <th className="py-2 px-2 text-center">Ölçüm Saatleri Sütun Sayısı</th>
                    </tr>
                  </thead>
                  <tbody>
                    {previewTemplate.parameters?.map((p, idx) => (
                      <tr key={p.id} className="border-b last:border-b-0 hover:bg-slate-50 dark:hover:bg-slate-800/10">
                        <td className="py-2 px-3 border-r font-medium text-slate-800 dark:text-slate-200">{p.name}</td>
                        <td className="py-2 px-2 text-center border-r text-slate-700 dark:text-slate-300">{p.machineNo}</td>
                        <td className={`py-2 px-2 text-center border-r font-mono font-bold ${p.isMaster ? 'text-purple-600 dark:text-purple-400' : 'text-blue-700 dark:text-blue-400'}`}>
                          {p.isMaster ? "Mastar (Tik)" : p.tolerance}
                        </td>
                        <td className="py-2 px-2 border-r text-slate-600 dark:text-slate-400">{p.equipment}</td>
                        <td className="py-2 px-2 text-center font-bold text-emerald-600 dark:text-emerald-400">{previewTemplate.controlHours?.length} sütun ({previewTemplate.controlHours?.join(", ")})</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          <DialogFooter>
            <Button size="sm" onClick={() => setIsPreviewOpen(false)} className="bg-slate-800 text-white font-bold text-xs">
              Kapat
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
