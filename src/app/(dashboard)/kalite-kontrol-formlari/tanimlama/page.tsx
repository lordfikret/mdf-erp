"use client";

import * as React from "react";
import { useStore } from "@/lib/store";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useToast } from "@/hooks/use-toast";
import { db } from "@/lib/firebase/config";
import { collection, doc, getDocs, setDoc, deleteDoc } from "firebase/firestore";
import { Loader2, Plus, Edit, Trash2, Settings, PlusCircle, Check } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";

// Varsayılan Kapsül Çakma ve Perçinleme Form Şablonu (Eğer Firestore'da hiç şablon yoksa otomatik yüklenecek)
const DEFAULT_TEMPLATES = [
  {
    id: "FR-URT-FFD-02",
    documentNo: "FR-URT-FFD-02",
    documentName: "0,223 REM KAPSÜL ÇAKMA ve PERÇİNLEME KALİTE KONTROL FORMU",
    revisionNo: "-",
    revisionDate: "-",
    releaseDate: "26.03.2025",
    techDrawNo: "100115-M09-002-R00",
    productName: "0,223 REM",
    machineIds: [], // Kullanıcı belirleyecek
    parameters: [
      { key: "caseFollowNo", name: "Kapsüllü Kovan Takip No", type: "text" },
      { key: "caseGauge", name: "Kovan Mastarı (GO/NOGO)", type: "go_nogo" },
      { key: "primerGauge", name: "Kapsül Mastarı (GO/NOGO)", type: "go_nogo" },
      { key: "depths", name: "Kapsül Derinliği (mm)", type: "number_array", count: 12, min: 0.05, max: 0.20 },
      { key: "cameraControl", name: "Kamera Kontrol (GO)", type: "boolean" },
      { key: "visualControl", name: "Göz Kontrol (GO)", type: "boolean" },
      { key: "notes", name: "Ek Açıklamalar", type: "text" }
    ]
  }
];

export default function FormTanimlamaPage() {
  const { machines, fetchMachines, dataLoaded } = useStore();
  const { toast } = useToast();
  
  const [templates, setTemplates] = React.useState<any[]>([]);
  const [isLoading, setIsLoading] = React.useState<boolean>(true);
  
  // Dialog/Modal State
  const [isOpen, setIsOpen] = React.useState<boolean>(false);
  const [editingTemplate, setEditingTemplate] = React.useState<any | null>(null);

  // Form Fields State
  const [documentNo, setDocumentNo] = React.useState("");
  const [documentName, setDocumentName] = React.useState("");
  const [revisionNo, setRevisionNo] = React.useState("-");
  const [revisionDate, setRevisionDate] = React.useState("-");
  const [releaseDate, setReleaseDate] = React.useState("");
  const [techDrawNo, setTechDrawNo] = React.useState("");
  const [productName, setProductName] = React.useState("0,223 REM");
  const [selectedMachineIds, setSelectedMachineIds] = React.useState<string[]>([]);
  
  // Parametreler State'i (Form Sütunları)
  const [parameters, setParameters] = React.useState<any[]>([]);

  React.useEffect(() => {
    fetchMachines();
    loadTemplates();
  }, [fetchMachines]);

  const loadTemplates = async () => {
    setIsLoading(true);
    try {
      const qSnapshot = await getDocs(collection(db, "qcFormDefinitions"));
      if (qSnapshot.empty) {
        // Eğer hiç şablon yoksa varsayılanı yükleyelim ve kaydedelim
        const list: any[] = [];
        for (const t of DEFAULT_TEMPLATES) {
          await setDoc(doc(db, "qcFormDefinitions", t.id), t);
          list.push(t);
        }
        setTemplates(list);
      } else {
        const list = qSnapshot.docs.map(doc => doc.data());
        setTemplates(list);
      }
    } catch (error) {
      console.error("Şablonlar yüklenirken hata:", error);
      toast({
        title: "Hata",
        description: "Form tanımlamaları yüklenirken bir hata oluştu.",
        variant: "destructive"
      });
    } finally {
      setIsLoading(false);
    }
  };

  const handleOpenDialog = (template: any | null = null) => {
    if (template) {
      setEditingTemplate(template);
      setDocumentNo(template.documentNo || "");
      setDocumentName(template.documentName || "");
      setRevisionNo(template.revisionNo || "-");
      setRevisionDate(template.revisionDate || "-");
      setReleaseDate(template.releaseDate || "");
      setTechDrawNo(template.techDrawNo || "");
      setProductName(template.productName || "");
      setSelectedMachineIds(template.machineIds || []);
      setParameters(template.parameters || []);
    } else {
      setEditingTemplate(null);
      setDocumentNo("");
      setDocumentName("");
      setRevisionNo("-");
      setRevisionDate("-");
      setReleaseDate("");
      setTechDrawNo("");
      setProductName("0,223 REM");
      setSelectedMachineIds([]);
      setParameters([
        { key: "caseFollowNo", name: "Takip Numarası", type: "text" },
        { key: "notes", name: "Açıklama", type: "text" }
      ]);
    }
    setIsOpen(true);
  };

  const handleToggleMachine = (machineId: string) => {
    setSelectedMachineIds(prev => 
      prev.includes(machineId)
        ? prev.filter(id => id !== machineId)
        : [...prev, machineId]
    );
  };

  const handleAddParameter = () => {
    const newKey = `param_${Date.now()}`;
    setParameters(prev => [
      ...prev,
      { key: newKey, name: `Yeni Alan ${prev.length + 1}`, type: "text", count: 1, min: "", max: "" }
    ]);
  };

  const handleRemoveParameter = (index: number) => {
    setParameters(prev => prev.filter((_, i) => i !== index));
  };

  const handleParameterChange = (index: number, field: string, value: any) => {
    setParameters(prev => prev.map((p, i) => {
      if (i === index) {
        return { ...p, [field]: value };
      }
      return p;
    }));
  };

  const handleSave = async () => {
    if (!documentNo.trim() || !documentName.trim()) {
      toast({
        title: "Hata",
        description: "Lütfen Doküman No ve Doküman Adı giriniz.",
        variant: "destructive"
      });
      return;
    }

    const templateId = documentNo.trim();
    const cleanParameters = parameters.filter(p => p.name.trim() !== "");

    const newTemplate = {
      id: templateId,
      documentNo: templateId,
      documentName: documentName.trim(),
      revisionNo: revisionNo.trim(),
      revisionDate: revisionDate.trim(),
      releaseDate: releaseDate.trim(),
      techDrawNo: techDrawNo.trim(),
      productName: productName.trim(),
      machineIds: selectedMachineIds,
      parameters: cleanParameters
    };

    try {
      await setDoc(doc(db, "qcFormDefinitions", templateId), newTemplate);
      
      // Eğer ID değiştiyse ve eski kayıt varsa eskisini silelim
      if (editingTemplate && editingTemplate.id !== templateId) {
        await deleteDoc(doc(db, "qcFormDefinitions", editingTemplate.id));
      }

      toast({
        title: "Başarılı",
        description: "Kalite kontrol form şablonu kaydedildi."
      });
      setIsOpen(false);
      loadTemplates();
    } catch (error) {
      console.error("Kaydetme hatası:", error);
      toast({
        title: "Hata",
        description: "Şablon kaydedilirken hata oluştu.",
        variant: "destructive"
      });
    }
  };

  const handleDelete = async (templateId: string) => {
    if (confirm("Bu form şablonunu silmek istediğinize emin misiniz? Bu işlem geri alınamaz.")) {
      try {
        await deleteDoc(doc(db, "qcFormDefinitions", templateId));
        toast({
          title: "Başarılı",
          description: "Şablon silindi."
        });
        loadTemplates();
      } catch (error) {
        console.error("Silme hatası:", error);
        toast({
          title: "Hata",
          description: "Şablon silinirken hata oluştu.",
          variant: "destructive"
        });
      }
    }
  };

  if (!dataLoaded.machines || isLoading) {
    return (
      <div className="flex h-[calc(100vh-200px)] w-full items-center justify-center">
        <Loader2 className="h-8 w-8 animate-spin text-primary" />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <Card className="border-slate-200 bg-white shadow-sm">
        <CardHeader className="flex flex-row items-center justify-between pb-4">
          <div>
            <CardTitle className="text-xl font-bold flex items-center gap-2 text-indigo-600">
              <Settings className="h-5 w-5" /> Kalite Kontrol Form Tanımlamaları
            </CardTitle>
            <CardDescription>
              Operatörlerin sahada veri girdiği periyodik kalite kontrol formlarının şablonlarını, ölçüm sütunlarını ve toleranslarını buradan yapılandırabilirsiniz.
            </CardDescription>
          </div>
          <Button onClick={() => handleOpenDialog()} className="bg-indigo-600 hover:bg-indigo-700 text-white font-semibold">
            <Plus className="mr-2 h-4 w-4" /> Yeni Form Tanımla
          </Button>
        </CardHeader>
        <CardContent>
          <Table>
            <TableHeader className="bg-slate-50">
              <TableRow>
                <TableHead className="w-[120px]">Doküman No</TableHead>
                <TableHead>Form Adı</TableHead>
                <TableHead>Ürün</TableHead>
                <TableHead>Tasarım No</TableHead>
                <TableHead>İlişkili Makineler</TableHead>
                <TableHead className="w-[120px] text-center">Parametre Sayısı</TableHead>
                <TableHead className="w-[100px] text-right">İşlemler</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {templates.map((t) => (
                <TableRow key={t.id} className="hover:bg-slate-50/50">
                  <TableCell className="font-bold text-slate-800 font-mono">{t.documentNo}</TableCell>
                  <TableCell className="font-semibold text-slate-700">{t.documentName}</TableCell>
                  <TableCell>{t.productName}</TableCell>
                  <TableCell className="font-mono text-xs">{t.techDrawNo || "—"}</TableCell>
                  <TableCell>
                    <div className="flex flex-wrap gap-1">
                      {t.machineIds && t.machineIds.map((mid: string) => {
                        const mName = machines.find(m => m.id === mid)?.name || mid;
                        return (
                          <Badge key={mid} variant="secondary" className="bg-slate-100 text-slate-700 text-[10px] font-medium border">
                            {mName}
                          </Badge>
                        );
                      })}
                      {(!t.machineIds || t.machineIds.length === 0) && (
                        <span className="text-muted-foreground italic text-xs">Makineli eşleşme yok (Tümünde açılabilir)</span>
                      )}
                    </div>
                  </TableCell>
                  <TableCell className="text-center font-bold">{t.parameters?.length || 0} Sütun</TableCell>
                  <TableCell className="text-right">
                    <div className="flex justify-end gap-1">
                      <Button size="icon" variant="ghost" onClick={() => handleOpenDialog(t)} className="h-8 w-8 text-indigo-600 hover:text-indigo-800 hover:bg-indigo-50">
                        <Edit className="h-4 w-4" />
                      </Button>
                      <Button size="icon" variant="ghost" onClick={() => handleDelete(t.id)} className="h-8 w-8 text-rose-600 hover:text-rose-800 hover:bg-rose-50">
                        <Trash2 className="h-4 w-4" />
                      </Button>
                    </div>
                  </TableCell>
                </TableRow>
              ))}
              {templates.length === 0 && (
                <TableRow>
                  <TableCell colSpan={7} className="h-24 text-center text-muted-foreground italic">Henüz tanımlanmış form bulunmamaktadır.</TableCell>
                </TableRow>
              )}
            </TableBody>
          </Table>
        </CardContent>
      </Card>

      {/* DETAY DİALOG MODAL */}
      <Dialog open={isOpen} onOpenChange={setIsOpen}>
        <DialogContent className="max-w-4xl max-h-[85vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle className="text-lg font-bold text-slate-800 flex items-center gap-2 border-b pb-2">
              {editingTemplate ? `${editingTemplate.documentNo} Düzenle` : "Yeni Kalite Kontrol Formu Tanımla"}
            </DialogTitle>
            <DialogDescription>
              Matbuu kalite formunun antet bilgilerini ve veri girişi yapılacak olan ölçüm alanlarını (sütunlarını) tanımlayın.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-6 py-4">
            {/* ÜST BİLGİLER (METADATA) */}
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4 p-4 bg-slate-50 border rounded-md text-xs">
              <div className="space-y-1">
                <Label>Doküman Numarası</Label>
                <Input value={documentNo} onChange={(e) => setDocumentNo(e.target.value)} placeholder="örn: FR-URT-FFD-02" />
              </div>
              <div className="space-y-1 col-span-1 md:col-span-2">
                <Label>Doküman Adı / Form Başlığı</Label>
                <Input value={documentName} onChange={(e) => setDocumentName(e.target.value)} placeholder="örn: 0,223 REM KAPSÜL ÇAKMA ve PERÇİNLEME FORM" />
              </div>
              <div className="space-y-1">
                <Label>Revizyon No</Label>
                <Input value={revisionNo} onChange={(e) => setRevisionNo(e.target.value)} />
              </div>
              <div className="space-y-1">
                <Label>Revizyon Tarihi</Label>
                <Input value={revisionDate} onChange={(e) => setRevisionDate(e.target.value)} />
              </div>
              <div className="space-y-1">
                <Label>Yayım Tarihi</Label>
                <Input value={releaseDate} onChange={(e) => setReleaseDate(e.target.value)} placeholder="örn: 26.03.2025" />
              </div>
              <div className="space-y-1">
                <Label>Teknik Resim No (Tech. Draw. No)</Label>
                <Input value={techDrawNo} onChange={(e) => setTechDrawNo(e.target.value)} placeholder="örn: 100115-M09-002-R00" />
              </div>
              <div className="space-y-1">
                <Label>Ürün (Product)</Label>
                <Input value={productName} onChange={(e) => setProductName(e.target.value)} placeholder="örn: 0,223 REM" />
              </div>
            </div>

            {/* MAKİNE EŞLEŞTİRME */}
            <div className="space-y-2">
              <Label className="font-bold text-slate-700">Bu Formu Doldurmaya Yetkili Makineler</Label>
              <div className="flex flex-wrap gap-2 p-3 border rounded-md bg-white max-h-[120px] overflow-y-auto">
                {machines.map(m => {
                  const isSelected = selectedMachineIds.includes(m.id);
                  return (
                    <button
                      key={m.id}
                      type="button"
                      onClick={() => handleToggleMachine(m.id)}
                      className={cn(
                        "text-xs px-2.5 py-1 rounded-full border transition-all flex items-center gap-1",
                        isSelected 
                          ? "bg-indigo-50 border-indigo-300 text-indigo-700 font-semibold" 
                          : "bg-slate-50 border-slate-200 text-slate-600 hover:bg-slate-100"
                      )}
                    >
                      {isSelected && <Check className="h-3 w-3" />}
                      {m.name}
                    </button>
                  );
                })}
              </div>
              <p className="text-[10px] text-muted-foreground">Makine seçmezseniz, bu form tüm makinelerde açılabilir olacaktır.</p>
            </div>

            {/* PARAMETRELER (SÜTUNLAR) */}
            <div className="space-y-4">
              <div className="flex justify-between items-center border-b pb-2">
                <span className="font-bold text-slate-700 text-sm">Form Kolonları (Ölçüm Parametreleri)</span>
                <Button size="sm" onClick={handleAddParameter} className="bg-indigo-600 hover:bg-indigo-700 text-white text-xs h-8">
                  <PlusCircle className="mr-1.5 h-4 w-4" /> Yeni Kolon Ekle
                </Button>
              </div>

              <div className="space-y-2 border p-2 rounded-md bg-slate-50 max-h-[300px] overflow-y-auto">
                {parameters.map((p, idx) => (
                  <div key={p.key} className="flex gap-2 items-center bg-white p-2.5 rounded border text-xs justify-between">
                    <div className="flex-1 max-w-[180px]">
                      <Input
                        placeholder="Kolon Anahtarı (örn: depth)"
                        value={p.key}
                        onChange={(e) => handleParameterChange(idx, "key", e.target.value)}
                        className="h-8 text-xs font-mono"
                        disabled={p.key === "caseFollowNo" || p.key === "notes"} // Temel kovan takip ve notlar kilitli
                      />
                    </div>
                    <div className="flex-1">
                      <Input
                        placeholder="Görünen Kolon Adı (örn: Kapsül Derinliği)"
                        value={p.name}
                        onChange={(e) => handleParameterChange(idx, "name", e.target.value)}
                        className="h-8 text-xs font-bold"
                      />
                    </div>

                    <div className="w-[140px]">
                      <Select 
                        value={p.type} 
                        onValueChange={(val: any) => handleParameterChange(idx, "type", val)}
                        disabled={p.key === "caseFollowNo" || p.key === "notes"}
                      >
                        <SelectTrigger className="h-8 text-xs bg-white">
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="text">Metin Girişi (Text)</SelectItem>
                          <SelectItem value="boolean">Onay Kutusu (Go ✔)</SelectItem>
                          <SelectItem value="go_nogo">Çift Buton (GO/NOGO)</SelectItem>
                          <SelectItem value="number_array">Ölçüm Serisi (N adet sayı)</SelectItem>
                        </SelectContent>
                      </Select>
                    </div>

                    {/* DİNAMİK YAPILANDIRMALAR */}
                    {p.type === "number_array" && (
                      <div className="flex items-center gap-1 w-[200px] border-l pl-2">
                        <span className="text-[10px] text-muted-foreground">Adet:</span>
                        <Input
                          type="number"
                          value={p.count || 1}
                          onChange={(e) => handleParameterChange(idx, "count", parseInt(e.target.value) || 1)}
                          className="h-8 w-12 text-center text-xs"
                        />
                        <span className="text-[10px] text-muted-foreground">Min:</span>
                        <Input
                          placeholder="0.05"
                          value={p.min || ""}
                          onChange={(e) => handleParameterChange(idx, "min", e.target.value)}
                          className="h-8 w-14 text-center text-xs"
                        />
                        <span className="text-[10px] text-muted-foreground">Max:</span>
                        <Input
                          placeholder="0.20"
                          value={p.max || ""}
                          onChange={(e) => handleParameterChange(idx, "max", e.target.value)}
                          className="h-8 w-14 text-center text-xs"
                        />
                      </div>
                    )}

                    {p.key !== "caseFollowNo" && p.key !== "notes" ? (
                      <Button size="icon" variant="ghost" onClick={() => handleRemoveParameter(idx)} className="h-8 w-8 text-rose-500 hover:text-rose-700 hover:bg-rose-50">
                        <Trash2 className="h-4 w-4" />
                      </Button>
                    ) : (
                      <div className="w-8 h-8" /> // Boşluk koruma
                    )}
                  </div>
                ))}
              </div>
            </div>
          </div>

          <DialogFooter className="border-t pt-4">
            <Button variant="outline" onClick={() => setIsOpen(false)}>İptal</Button>
            <Button onClick={handleSave} className="bg-indigo-600 hover:bg-indigo-700 text-white font-semibold">Şablonu Kaydet</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
