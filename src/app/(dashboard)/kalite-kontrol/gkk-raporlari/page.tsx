"use client";

import * as React from "react";
import { normalizeQCDecimalText } from "@/lib/quality-control";
import { normalizeGkkCriteria } from "@/lib/gkk-decimals";
import { useStore, type GkkProduct, type GkkItem } from "@/lib/store";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter, DialogDescription } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useToast } from "@/hooks/use-toast";
import { Loader2, Plus, Trash2, Edit, ArrowUp, ArrowDown } from "lucide-react";

import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";

interface DynamicCriteria {
  name: string;
  type?: "numeric" | "boolean";
  min: string;
  max: string;
  unit: string;
}

// 1. ÜRÜN RAPOR ŞABLONU TANIMLAMA MODALİ (Sadece GKK Raporları sayfasında çalışacak)
const ProductTemplateDialog = ({
  isOpen,
  setOpen,
  product,
  onSaveSuccess
}: {
  isOpen: boolean;
  setOpen: (open: boolean) => void;
  product: GkkProduct | null;
  onSaveSuccess: () => void;
}) => {
  const { updateGkkProduct } = useStore();
  const { toast } = useToast();
  const [criteriaList, setCriteriaList] = React.useState<DynamicCriteria[]>([]);
  const [docNo, setDocNo] = React.useState("FR-GKK-FF-02");
  const [relDate, setRelDate] = React.useState("04.03.2025");
  const [revNo, setRevNo] = React.useState("00");
  const [revDate, setRevDate] = React.useState("04.03.2025");
  const [drawingNo, setDrawingNo] = React.useState("");
  const [sketch, setSketch] = React.useState("");

  const defaultCriteria: DynamicCriteria[] = [
    { name: "Boy", min: "19.00", max: "19.30", unit: "mm", type: "numeric" },
    { name: "Dış Çap", min: "9.60", max: "9.70", unit: "mm", type: "numeric" },
    { name: "Ağız Çapı", min: "9.60", max: "9.70", unit: "mm", type: "numeric" },
    { name: "Ağırlık", min: "4.00", max: "4.20", unit: "g", type: "numeric" },
    { name: "Et Kalınlığı", min: "0.30", max: "0.40", unit: "mm", type: "numeric" }
  ];

  React.useEffect(() => {
    if (isOpen && product) {
      setCriteriaList(normalizeGkkCriteria<DynamicCriteria>(product.template?.criteriaList || defaultCriteria));
      setDocNo(product.template?.docNo || "FR-GKK-FF-02");
      setRelDate(product.template?.relDate || "04.03.2025");
      setRevNo(product.template?.revNo || "00");
      setRevDate(product.template?.revDate || "04.03.2025");
      setDrawingNo(product.template?.drawingNo || "");
      setSketch(product.template?.sketch || "");
    }
  }, [isOpen, product]);

  const handleAddCriteria = () => {
    setCriteriaList(prev => [...prev, { name: `Parametre ${prev.length + 1}`, min: "0.00", max: "0.00", unit: "mm", type: "numeric" }]);
  };

  const handleRemoveCriteria = (index: number) => {
    setCriteriaList(prev => prev.filter((_, i) => i !== index));
  };

  const handleMoveCriteria = (index: number, direction: -1 | 1) => {
    setCriteriaList(prev => {
      const target = index + direction;
      if (index < 0 || index >= prev.length || target < 0 || target >= prev.length) return prev;
      const reordered = [...prev];
      [reordered[index], reordered[target]] = [reordered[target], reordered[index]];
      return reordered;
    });
  };

  const handleCriteriaChange = (index: number, field: keyof DynamicCriteria, value: any) => {
    setCriteriaList(prev => prev.map((c, i) => {
      if (i === index) {
        return { ...c, [field]: field === "min" || field === "max" ? normalizeQCDecimalText(value) : value };
      }
      return c;
    }));
  };

  const handleSave = async () => {
    if (!product) return;
    try {
      const cleanCriteria = normalizeGkkCriteria(criteriaList.filter(c => c.name.trim() !== ""));
      await updateGkkProduct(product.id, {
        template: {
          criteriaList: cleanCriteria,
          docNo,
          relDate,
          revNo,
          revDate,
          drawingNo,
          sketch
        }
      });
      toast({ title: "Başarılı", description: `${product.name} için kalite rapor şablonu güncellendi.` });
      onSaveSuccess();
      setOpen(false);
    } catch (e: any) {
      toast({ title: "Hata", description: "Şablon kaydedilemedi: " + e.message, variant: "destructive" });
    }
  };

  return (
    <Dialog open={isOpen} onOpenChange={setOpen}>
      <DialogContent className="max-w-3xl max-h-[85vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>{product?.name} - Rapor Şablonu Belirleme</DialogTitle>
          <DialogDescription>
            Buradaki ölçü türleri ve tolerans limitleri yalnızca yeni GKK kayıtlarına uygulanır. Mevcut bir raporu GKK Takip üzerinden düzenleyebilirsiniz.
          </DialogDescription>
        </DialogHeader>

        <div className="grid grid-cols-2 md:grid-cols-4 gap-4 p-4 bg-slate-50 border rounded-md text-xs">
          <div>
            <Label className="text-[11px] font-bold text-slate-700">Dök. No / Doc No</Label>
            <Input 
              value={docNo} 
              onChange={(e) => setDocNo(e.target.value)} 
              className="h-8 mt-1 text-xs" 
              placeholder="örn: FR-GKK-FF-02"
            />
          </div>
          <div>
            <Label className="text-[11px] font-bold text-slate-700">Yayın Tar. / Rel Date</Label>
            <Input 
              value={relDate} 
              onChange={(e) => setRelDate(e.target.value)} 
              className="h-8 mt-1 text-xs" 
              placeholder="örn: 04.03.2025"
            />
          </div>
          <div>
            <Label className="text-[11px] font-bold text-slate-700">Rev. No / Rev No</Label>
            <Input 
              value={revNo} 
              onChange={(e) => setRevNo(e.target.value)} 
              className="h-8 mt-1 text-xs" 
              placeholder="örn: 00"
            />
          </div>
          <div>
            <Label className="text-[11px] font-bold text-slate-700">Rev. Tar. / Rev Date</Label>
            <Input 
              value={revDate} 
              onChange={(e) => setRevDate(e.target.value)} 
              className="h-8 mt-1 text-xs" 
              placeholder="örn: 04.03.2025"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 p-4 bg-slate-50 border rounded-md text-xs mt-2">
          <div>
            <Label className="text-[11px] font-bold text-slate-700">Teknik Resim No / Drawing No</Label>
            <Input 
              value={drawingNo} 
              onChange={(e) => setDrawingNo(e.target.value)} 
              className="h-8 mt-1 text-xs bg-white" 
              placeholder="örn: 100501-M08-001-R02"
            />
          </div>
          <div>
            <Label className="text-[11px] font-bold text-slate-700">Teknik Resim Görseli / Drawing Sketch</Label>
            <div className="flex items-center gap-2 mt-1">
              <Input 
                type="file" 
                accept="image/*"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (file) {
                    const reader = new FileReader();
                    reader.onloadend = () => {
                      setSketch(reader.result as string);
                    };
                    reader.readAsDataURL(file);
                  }
                }} 
                className="h-8 text-xs bg-white flex-1" 
              />
              {sketch && (
                <Button 
                  variant="outline" 
                  size="sm" 
                  onClick={() => setSketch("")} 
                  className="h-8 text-rose-500 border-rose-200 hover:bg-rose-50"
                >
                  Temizle
                </Button>
              )}
            </div>
            {sketch && (
              <div className="mt-2 border p-1 rounded max-w-[150px] bg-white">
                <img src={sketch} alt="Önizleme" className="max-h-20 object-contain mx-auto" />
              </div>
            )}
          </div>
        </div>

        <div className="space-y-4 py-2">
          <div className="flex justify-between items-center border-b pb-2">
            <span className="font-bold text-xs text-slate-700">Ölçüm Parametreleri ve Tolerans Limitleri</span>
            <Button size="sm" onClick={handleAddCriteria} className="bg-indigo-600 hover:bg-indigo-700 text-white h-7 text-xs">
              + Yeni Ölçüm Parametresi Ekle
            </Button>
          </div>

          <div className="grid grid-cols-1 gap-2 max-h-96 overflow-y-auto border p-2 rounded">
            {criteriaList.map((c, idx) => (
              <div key={idx} className="flex gap-2 items-center bg-slate-50 p-2 rounded border text-xs justify-between">
                <div className="flex shrink-0 items-center gap-0.5">
                  <span className="w-5 text-center tabular-nums text-muted-foreground">{idx + 1}</span>
                  <Button type="button" size="icon" variant="ghost" disabled={idx === 0} aria-label={`${c.name || 'Parametre'} yukarı taşı`} title="Yukarı taşı" onClick={() => handleMoveCriteria(idx, -1)} className="h-8 w-8"><ArrowUp className="h-4 w-4" /></Button>
                  <Button type="button" size="icon" variant="ghost" disabled={idx === criteriaList.length - 1} aria-label={`${c.name || 'Parametre'} aşağı taşı`} title="Aşağı taşı" onClick={() => handleMoveCriteria(idx, 1)} className="h-8 w-8"><ArrowDown className="h-4 w-4" /></Button>
                </div>
                <Input 
                  placeholder="Ölçü Adı (örn: Boy)" 
                  value={c.name} 
                  onChange={(e) => handleCriteriaChange(idx, "name", e.target.value)} 
                  className="h-8 text-xs font-semibold w-1/4"
                />
                
                <div className="flex items-center gap-1">
                  <span className="text-[10px] text-muted-foreground">Tip:</span>
                  <Select 
                    value={c.type || "numeric"} 
                    onValueChange={(val: any) => handleCriteriaChange(idx, "type", val)}
                  >
                    <SelectTrigger className="h-8 w-24 text-xs bg-white">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="numeric">Sayısal</SelectItem>
                      <SelectItem value="boolean">Tik/Onay</SelectItem>
                    </SelectContent>
                  </Select>
                </div>

                <div className="flex gap-1 items-center flex-grow">
                  {(c.type || "numeric") === "numeric" ? (
                    <>
                      <span className="text-[10px] text-muted-foreground">Min:</span>
                      <Input 
                        placeholder="19.00" 
                        value={c.min} 
                        onChange={(e) => handleCriteriaChange(idx, "min", e.target.value)} 
                        className="h-8 text-xs text-center w-16"
                      />
                      <span className="text-[10px] text-muted-foreground">Max:</span>
                      <Input 
                        placeholder="19.30" 
                        value={c.max} 
                        onChange={(e) => handleCriteriaChange(idx, "max", e.target.value)} 
                        className="h-8 text-xs text-center w-16"
                      />
                      <span className="text-[10px] text-muted-foreground">Birim:</span>
                      <Input 
                        placeholder="mm" 
                        value={c.unit} 
                        onChange={(e) => handleCriteriaChange(idx, "unit", e.target.value)} 
                        className="h-8 text-xs text-center w-12"
                      />
                    </>
                  ) : (
                    <span className="text-[10px] text-emerald-600 font-semibold ml-2">Tik/Onay (√ / X) Tipi Parametre</span>
                  )}
                </div>
                <Button size="icon" variant="ghost" onClick={() => handleRemoveCriteria(idx)} className="h-8 w-8 text-rose-500 hover:text-rose-700">
                  <Trash2 className="h-4 w-4" />
                </Button>
              </div>
            ))}
            {criteriaList.length === 0 && (
              <p className="text-xs text-muted-foreground italic text-center py-4">Bu ürüne ait henüz hiçbir kriter tanımlanmamış. Lütfen ekleyin.</p>
            )}
          </div>
        </div>

        <DialogFooter>
          <Button variant="outline" onClick={() => setOpen(false)}>İptal</Button>
          <Button onClick={handleSave} className="bg-indigo-600 hover:bg-indigo-700 text-white">Şablonu Kaydet</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
};

// 2. GKK RAPORLARI ANA SAYFASI
export default function GkkRaporlariPage() {
  const { gkkProducts, fetchGkkProducts, dataLoaded, hasPermission } = useStore();
  const [selectedProduct, setSelectedProduct] = React.useState<GkkProduct | null>(null);
  const [isTemplateDialogOpen, setTemplateDialogOpen] = React.useState(false);

  React.useEffect(() => {
    fetchGkkProducts();
  }, [fetchGkkProducts]);

  const handleOpenTemplate = (product: GkkProduct) => {
    setSelectedProduct(product);
    setTemplateDialogOpen(true);
  };

  if (!dataLoaded.gkkProducts) {
    return (
      <div className="flex h-[calc(100vh-200px)] w-full items-center justify-center">
        <Loader2 className="h-8 w-8 animate-spin" />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <Card>
        <CardHeader>
          <CardTitle>GKK Ürün Kalite Rapor Şablonları</CardTitle>
          <CardDescription>
            GKK Tanımlamaları sayfasında yer alan ürünler aşağıda listelenmiştir. Her bir ürünün kalite kontrol sırasında ölçülecek kriterlerini ve tolerans limitlerini (Boy, Çap, Ağırlık vb.) sağ taraftaki butonu kullanarak belirleyebilirsiniz.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Ürün Kodu</TableHead>
                <TableHead>Ürün Adı</TableHead>
                <TableHead>Tanımlı Kriter Sayısı</TableHead>
                <TableHead>Şablon Durumu</TableHead>
                <TableHead className="text-right">Eylem</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {gkkProducts.map((product) => {
                const criteriaCount = product.template?.criteriaList?.length || 0;
                return (
                  <TableRow key={product.id}>
                    <TableCell className="font-mono text-xs">{product.code}</TableCell>
                    <TableCell className="font-bold">{product.name}</TableCell>
                    <TableCell>{criteriaCount} Parametre</TableCell>
                    <TableCell>
                      {criteriaCount > 0 ? (
                        <Badge className="bg-emerald-600 hover:bg-emerald-700 text-white">Şablon Hazır</Badge>
                      ) : (
                        <Badge className="bg-slate-400 hover:bg-slate-500 text-white">Şablon Yok (Varsayılan Kullanılıyor)</Badge>
                      )}
                    </TableCell>
                    <TableCell className="text-right">
                      <Button disabled={!hasPermission("manage_gkk_report_templates")} size="sm" onClick={() => handleOpenTemplate(product)} className="bg-indigo-600 hover:bg-indigo-700 text-white text-xs h-7">
                        <Edit className="h-3 w-3 mr-1" /> Şablonu Düzenle
                      </Button>
                    </TableCell>
                  </TableRow>
                );
              })}
              {gkkProducts.length === 0 && (
                <TableRow>
                  <TableCell colSpan={5} className="h-24 text-center">GKK tanımlı ürün bulunamadı. Lütfen önce tanımlamalar sayfasından ürün ekleyin.</TableCell>
                </TableRow>
              )}
            </TableBody>
          </Table>
        </CardContent>
      </Card>

      <ProductTemplateDialog
        isOpen={isTemplateDialogOpen}
        setOpen={setTemplateDialogOpen}
        product={selectedProduct}
        onSaveSuccess={() => fetchGkkProducts()}
      />
    </div>
  );
}
