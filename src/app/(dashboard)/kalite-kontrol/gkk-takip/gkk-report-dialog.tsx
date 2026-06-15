"use client";

import * as React from "react";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter, DialogDescription } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { useToast } from "@/hooks/use-toast";
import { type GkkItem } from "@/lib/data";
import { useStore } from "@/lib/store";
import { FileDown, Plus, Trash2 } from "lucide-react";
import html2canvas from "html2canvas";
import jsPDF from "jspdf";

interface MeasurementRow {
  id: string;
  numuneNo: number;
  boy?: string;
  disCap?: string;
  agizCapi?: string;
  agirlik?: string;
  etKalinligi?: string;
  sertlik?: string;
  notlar?: string;
}

export const GkkReportDialog = ({
  isOpen,
  setOpen,
  item,
}: {
  isOpen: boolean;
  setOpen: (open: boolean) => void;
  item: GkkItem | null;
}) => {
  const { updateGkkItem, currentUser } = useStore();
  const { toast } = useToast();

  const [kontrolEden, setKontrolEden] = React.useState("");
  const [onaylayan, setOnaylayan] = React.useState("");
  const [kontrolTarihi, setKontrolTarihi] = React.useState("");
  const [karar, setKarar] = React.useState<"Onaylandı" | "Şartlı Kabul" | "Reddedildi">("Onaylandı");
  const [measurements, setMeasurements] = React.useState<MeasurementRow[]>([]);

  // Standart Toleranslar (9 mm Kovan Kase CuZn30)
  const TOLERANCES = {
    boy: { min: 19.00, max: 19.30, target: "19.15" },
    disCap: { min: 9.60, max: 9.70, target: "9.65" },
    agizCapi: { min: 9.60, max: 9.70, target: "9.65" },
    agirlik: { min: 4.00, max: 4.20, target: "4.10" },
    etKalinligi: { min: 0.30, max: 0.40, target: "0.35" },
    sertlik: { min: 110, max: 130, target: "120 HV" }
  };

  React.useEffect(() => {
    if (isOpen && item) {
      const savedReport = item.report || {};
      setKontrolEden(savedReport.kontrolEden || currentUser?.name || "");
      setOnaylayan(savedReport.onaylayan || "Kalite Yönetici");
      setKontrolTarihi(savedReport.kontrolTarihi || new Date().toISOString().split('T')[0]);
      setKarar(item.status || "Onaylandı");

      if (savedReport.measurements && savedReport.measurements.length > 0) {
        setMeasurements(savedReport.measurements);
      } else {
        // İlk açılışta 5 adet boş numune satırı koyalım
        const initialRows: MeasurementRow[] = Array.from({ length: 5 }).map((_, i) => ({
          id: Math.random().toString(36).substr(2, 9),
          numuneNo: i + 1,
          boy: "",
          disCap: "",
          agizCapi: "",
          agirlik: "",
          etKalinligi: "",
          sertlik: "",
          notlar: ""
        }));
        setMeasurements(initialRows);
      }
    }
  }, [isOpen, item, currentUser]);

  const handleAddNumune = () => {
    setMeasurements((prev) => [
      ...prev,
      {
        id: Math.random().toString(36).substr(2, 9),
        numuneNo: prev.length + 1,
        boy: "",
        disCap: "",
        agizCapi: "",
        agirlik: "",
        etKalinligi: "",
        sertlik: "",
        notlar: ""
      }
    ]);
  };

  const handleRemoveNumune = (id: string) => {
    setMeasurements((prev) => {
      const filtered = prev.filter(m => m.id !== id);
      return filtered.map((m, idx) => ({ ...m, numuneNo: idx + 1 }));
    });
  };

  const handleValueChange = (id: string, field: keyof MeasurementRow, value: string) => {
    setMeasurements((prev) =>
      prev.map((m) => (m.id === id ? { ...m, [field]: value } : m))
    );
  };

  const checkTolerance = (val: string | undefined, tolerance: { min: number; max: number }) => {
    if (!val) return "normal";
    const num = parseFloat(val.replace(",", "."));
    if (isNaN(num)) return "normal";
    if (num < tolerance.min || num > tolerance.max) return "out-of-tolerance";
    return "normal";
  };

  const handleSave = async () => {
    if (!item) return;
    try {
      const reportPayload = {
        kontrolEden,
        onaylayan,
        kontrolTarihi,
        measurements
      };

      await updateGkkItem(item.id, {
        status: karar,
        report: reportPayload
      });

      toast({ title: "Başarılı", description: "Kalite raporu kaydedildi." });
      setOpen(false);
    } catch (e: any) {
      toast({ title: "Hata", description: "Rapor kaydedilemedi: " + e.message, variant: "destructive" });
    }
  };

  const handleDownloadPDF = async () => {
    const reportElement = document.getElementById("gkk-pdf-print-area");
    if (!reportElement) return;

    try {
      // PDF nesnesini oluştur
      const pdf = new jsPDF("p", "pt", "a4");
      
      // Canvas olarak render et
      const canvas = await html2canvas(reportElement, {
        scale: 2,
        useCORS: true,
        logging: false
      });

      const imgData = canvas.toDataURL("image/png");
      const imgWidth = 595.28; // A4 Genişlik
      const pageHeight = 841.89; // A4 Yükseklik
      const imgHeight = (canvas.height * imgWidth) / canvas.width;

      pdf.addImage(imgData, "PNG", 0, 0, imgWidth, imgHeight);
      pdf.save(`GKK_Raporu_${item?.rawMaterialLot || "Kovan_Kase"}.pdf`);
      toast({ title: "Başarılı", description: "PDF rapor başarıyla indirildi." });
    } catch (err: any) {
      console.error(err);
      toast({ title: "Hata", description: "PDF oluşturulamadı: " + err.message, variant: "destructive" });
    }
  };

  return (
    <Dialog open={isOpen} onOpenChange={setOpen}>
      <DialogContent className="max-w-5xl max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Giriş Kalite Kontrol Raporu Düzenleme</DialogTitle>
          <DialogDescription>
            {item?.product} ({item?.rawMaterialLot}) malzemesi için ölçüm değerlerini ve test sonuçlarını girin.
          </DialogDescription>
        </DialogHeader>

        <div className="grid grid-cols-1 md:grid-cols-4 gap-4 mb-4 text-xs">
          <div>
            <Label>Kontrol Eden (Prepared By)</Label>
            <Input value={kontrolEden} onChange={(e) => setKontrolEden(e.target.value)} />
          </div>
          <div>
            <Label>Onaylayan (Approved By)</Label>
            <Input value={onaylayan} onChange={(e) => setOnaylayan(e.target.value)} />
          </div>
          <div>
            <Label>Kontrol Tarihi (Check Date)</Label>
            <Input type="date" value={kontrolTarihi} onChange={(e) => setKontrolTarihi(e.target.value)} />
          </div>
          <div>
            <Label>Karar (Status)</Label>
            <Select value={karar} onValueChange={(val: any) => setKarar(val)}>
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="Onaylandı">Kabul (Onaylandı)</SelectItem>
                <SelectItem value="Şartlı Kabul">Şartlı Kabul</SelectItem>
                <SelectItem value="Reddedildi">Red (Reddedildi)</SelectItem>
              </SelectContent>
            </Select>
          </div>
        </div>

        {/* Tablo Girişi */}
        <div className="border rounded-md overflow-hidden mb-4">
          <Table>
            <TableHeader className="bg-slate-50 text-[10px]">
              <TableRow>
                <TableHead className="w-12 text-center">Numune No</TableHead>
                <TableHead className="text-center">Boy (mm)<br/>{TOLERANCES.boy.min}-{TOLERANCES.boy.max}</TableHead>
                <TableHead className="text-center">Dış Çap (mm)<br/>{TOLERANCES.disCap.min}-{TOLERANCES.disCap.max}</TableHead>
                <TableHead className="text-center">Ağız Çapı (mm)<br/>{TOLERANCES.agizCapi.min}-{TOLERANCES.agizCapi.max}</TableHead>
                <TableHead className="text-center">Ağırlık (g)<br/>{TOLERANCES.agirlik.min}-{TOLERANCES.agirlik.max}</TableHead>
                <TableHead className="text-center">Et Kalınlığı (mm)<br/>{TOLERANCES.etKalinligi.min}-{TOLERANCES.etKalinligi.max}</TableHead>
                <TableHead className="text-center">Sertlik (HV)<br/>{TOLERANCES.sertlik.min}-{TOLERANCES.sertlik.max}</TableHead>
                <TableHead className="min-w-[120px]">Açıklama / Notlar</TableHead>
                <TableHead className="w-12"></TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {measurements.map((row) => (
                <TableRow key={row.id}>
                  <TableCell className="text-center font-bold text-xs">{row.numuneNo}</TableCell>
                  <TableCell>
                    <Input
                      value={row.boy}
                      onChange={(e) => handleValueChange(row.id, "boy", e.target.value)}
                      className={`h-8 text-center text-xs ${checkTolerance(row.boy, TOLERANCES.boy) === "out-of-tolerance" ? "border-rose-500 bg-rose-50 text-rose-700" : ""}`}
                    />
                  </TableCell>
                  <TableCell>
                    <Input
                      value={row.disCap}
                      onChange={(e) => handleValueChange(row.id, "disCap", e.target.value)}
                      className={`h-8 text-center text-xs ${checkTolerance(row.disCap, TOLERANCES.disCap) === "out-of-tolerance" ? "border-rose-500 bg-rose-50 text-rose-700" : ""}`}
                    />
                  </TableCell>
                  <TableCell>
                    <Input
                      value={row.agizCapi}
                      onChange={(e) => handleValueChange(row.id, "agizCapi", e.target.value)}
                      className={`h-8 text-center text-xs ${checkTolerance(row.agizCapi, TOLERANCES.agizCapi) === "out-of-tolerance" ? "border-rose-500 bg-rose-50 text-rose-700" : ""}`}
                    />
                  </TableCell>
                  <TableCell>
                    <Input
                      value={row.agirlik}
                      onChange={(e) => handleValueChange(row.id, "agirlik", e.target.value)}
                      className={`h-8 text-center text-xs ${checkTolerance(row.agirlik, TOLERANCES.agirlik) === "out-of-tolerance" ? "border-rose-500 bg-rose-50 text-rose-700" : ""}`}
                    />
                  </TableCell>
                  <TableCell>
                    <Input
                      value={row.etKalinligi}
                      onChange={(e) => handleValueChange(row.id, "etKalinligi", e.target.value)}
                      className={`h-8 text-center text-xs ${checkTolerance(row.etKalinligi, TOLERANCES.etKalinligi) === "out-of-tolerance" ? "border-rose-500 bg-rose-50 text-rose-700" : ""}`}
                    />
                  </TableCell>
                  <TableCell>
                    <Input
                      value={row.sertlik}
                      onChange={(e) => handleValueChange(row.id, "sertlik", e.target.value)}
                      className={`h-8 text-center text-xs ${checkTolerance(row.sertlik, TOLERANCES.sertlik) === "out-of-tolerance" ? "border-rose-500 bg-rose-50 text-rose-700" : ""}`}
                    />
                  </TableCell>
                  <TableCell>
                    <Input
                      value={row.notlar}
                      onChange={(e) => handleValueChange(row.id, "notlar", e.target.value)}
                      className="h-8 text-xs"
                      placeholder="Notlar..."
                    />
                  </TableCell>
                  <TableCell>
                    <Button variant="ghost" size="icon" onClick={() => handleRemoveNumune(row.id)} className="h-8 w-8 text-rose-500">
                      <Trash2 className="h-4 w-4" />
                    </Button>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>

        <div className="flex justify-between items-center mb-6">
          <Button variant="outline" size="sm" onClick={handleAddNumune} className="text-indigo-600 border-indigo-200 hover:bg-indigo-50">
            <Plus className="h-4 w-4 mr-1" /> Numune Satırı Ekle
          </Button>

          <Button variant="outline" size="sm" onClick={handleDownloadPDF} className="text-emerald-600 border-emerald-200 hover:bg-emerald-50">
            <FileDown className="h-4 w-4 mr-1" /> Resmi Rapor PDF İndir
          </Button>
        </div>

        {/* GİZLİ YAZDIRMA ALANI - BİREBİR ŞABLON TASARIMI */}
        <div className="overflow-hidden h-0 w-0">
          <div
            id="gkk-pdf-print-area"
            style={{
              width: "595px",
              minHeight: "841px",
              padding: "30px 40px",
              backgroundColor: "#ffffff",
              color: "#000000",
              fontFamily: "sans-serif",
              fontSize: "9px"
            }}
          >
            {/* Header / Üst Kısım */}
            <div style={{ display: "flex", border: "1px solid #000000", marginBottom: "15px" }}>
              <div style={{ width: "130px", borderRight: "1px solid #000000", padding: "10px", display: "flex", alignItems: "center", justifyContent: "center" }}>
                <img src="/MusteriSikayet/logo-medefence-light.png" alt="Logo" style={{ maxWidth: "100%", maxHeight: "40px" }} />
              </div>
              <div style={{ flex: 1, padding: "10px", display: "flex", flexDirection: "column", justifyContent: "center", alignItems: "center", borderRight: "1px solid #000000" }}>
                <div style={{ fontSize: "12px", fontWeight: "bold" }}>MEDEFENCE SAVUNMA SANAYİ A.Ş.</div>
                <div style={{ fontSize: "11px", fontWeight: "bold", marginTop: "3px" }}>GİRİŞ KALİTE KONTROL FORMU</div>
                <div style={{ fontSize: "8px", color: "#555", marginTop: "2px" }}>INCOMING QUALITY CONTROL FORM</div>
              </div>
              <div style={{ width: "140px", padding: "8px", display: "flex", flexDirection: "column", gap: "2px", fontSize: "7px" }}>
                <div><strong>Dök. No / Doc No:</strong> FR-GKK-FF-02</div>
                <div><strong>Yayın Tar. / Rel Date:</strong> 04.03.2025</div>
                <div><strong>Rev. No / Rev No:</strong> 00</div>
                <div><strong>Sayfa / Page:</strong> 1 / 1</div>
              </div>
            </div>

            {/* Ürün & Sevkiyat Bilgileri Tablosu */}
            <table style={{ width: "100%", borderCollapse: "collapse", border: "1px solid #000000", marginBottom: "15px" }}>
              <tbody>
                <tr>
                  <td style={{ border: "1px solid #000000", padding: "4px", fontWeight: "bold", width: "140px" }}>Malzeme Adı / Material Name</td>
                  <td style={{ border: "1px solid #000000", padding: "4px" }}>{item?.product}</td>
                  <td style={{ border: "1px solid #000000", padding: "4px", fontWeight: "bold", width: "140px" }}>Tedarikçi Firma / Supplier</td>
                  <td style={{ border: "1px solid #000000", padding: "4px" }}>{item?.supplier}</td>
                </tr>
                <tr>
                  <td style={{ border: "1px solid #000000", padding: "4px", fontWeight: "bold" }}>Fatura No / Invoice No</td>
                  <td style={{ border: "1px solid #000000", padding: "4px" }}>{item?.invoiceNumber}</td>
                  <td style={{ border: "1px solid #000000", padding: "4px", fontWeight: "bold" }}>Parti (Lot) No / Batch Lot</td>
                  <td style={{ border: "1px solid #000000", padding: "4px", fontFamily: "monospace", fontSize: "10px", fontWeight: "bold" }}>{item?.rawMaterialLot}</td>
                </tr>
                <tr>
                  <td style={{ border: "1px solid #000000", padding: "4px", fontWeight: "bold" }}>Kabul Tarihi / Check Date</td>
                  <td style={{ border: "1px solid #000000", padding: "4px" }}>{kontrolTarihi}</td>
                  <td style={{ border: "1px solid #000000", padding: "4px", fontWeight: "bold" }}>Miktar / Quantity</td>
                  <td style={{ border: "1px solid #000000", padding: "4px" }}>
                    {item?.quantityKg && `${item.quantityKg} kg`} {item?.quantityUnits && ` / ${item.quantityUnits} adet`}
                  </td>
                </tr>
              </tbody>
            </table>

            {/* Boyutsal Ölçümler ve Tolerans Tablosu */}
            <div style={{ fontWeight: "bold", fontSize: "10px", marginBottom: "5px" }}>BOYUTSAL ÖLÇÜM SONUÇLARI (DIMENSIONAL MEASUREMENTS)</div>
            <table style={{ width: "100%", borderCollapse: "collapse", border: "1px solid #000000", marginBottom: "15px", textAlign: "center" }}>
              <thead>
                <tr style={{ backgroundColor: "#f2f2f2" }}>
                  <th style={{ border: "1px solid #000000", padding: "4px", width: "80px" }}>Numune No</th>
                  <th style={{ border: "1px solid #000000", padding: "4px" }}>Boy (mm)<br/><span style={{ fontSize: "7px" }}>Nominal: {TOLERANCES.boy.target} ({TOLERANCES.boy.min}-{TOLERANCES.boy.max})</span></th>
                  <th style={{ border: "1px solid #000000", padding: "4px" }}>Dış Çap (mm)<br/><span style={{ fontSize: "7px" }}>Nominal: {TOLERANCES.disCap.target} ({TOLERANCES.disCap.min}-{TOLERANCES.disCap.max})</span></th>
                  <th style={{ border: "1px solid #000000", padding: "4px" }}>Ağız Çapı (mm)<br/><span style={{ fontSize: "7px" }}>Nominal: {TOLERANCES.agizCapi.target} ({TOLERANCES.agizCapi.min}-{TOLERANCES.agizCapi.max})</span></th>
                  <th style={{ border: "1px solid #000000", padding: "4px" }}>Ağırlık (g)<br/><span style={{ fontSize: "7px" }}>Nominal: {TOLERANCES.agirlik.target} ({TOLERANCES.agirlik.min}-{TOLERANCES.agirlik.max})</span></th>
                  <th style={{ border: "1px solid #000000", padding: "4px" }}>Et Kalınlığı (mm)<br/><span style={{ fontSize: "7px" }}>Nominal: {TOLERANCES.etKalinligi.target} ({TOLERANCES.etKalinligi.min}-{TOLERANCES.etKalinligi.max})</span></th>
                  <th style={{ border: "1px solid #000000", padding: "4px" }}>Sertlik (HV)<br/><span style={{ fontSize: "7px" }}>Nominal: {TOLERANCES.sertlik.target} ({TOLERANCES.sertlik.min}-{TOLERANCES.sertlik.max})</span></th>
                </tr>
              </thead>
              <tbody>
                {measurements.map((row) => (
                  <tr key={row.id}>
                    <td style={{ border: "1px solid #000000", padding: "3px", fontWeight: "bold" }}>{row.numuneNo}</td>
                    <td style={{ border: "1px solid #000000", padding: "3px", color: checkTolerance(row.boy, TOLERANCES.boy) === "out-of-tolerance" ? "red" : "black" }}>{row.boy || "-"}</td>
                    <td style={{ border: "1px solid #000000", padding: "3px", color: checkTolerance(row.disCap, TOLERANCES.disCap) === "out-of-tolerance" ? "red" : "black" }}>{row.disCap || "-"}</td>
                    <td style={{ border: "1px solid #000000", padding: "3px", color: checkTolerance(row.agizCapi, TOLERANCES.agizCapi) === "out-of-tolerance" ? "red" : "black" }}>{row.agizCapi || "-"}</td>
                    <td style={{ border: "1px solid #000000", padding: "3px", color: checkTolerance(row.agirlik, TOLERANCES.agirlik) === "out-of-tolerance" ? "red" : "black" }}>{row.agirlik || "-"}</td>
                    <td style={{ border: "1px solid #000000", padding: "3px", color: checkTolerance(row.etKalinligi, TOLERANCES.etKalinligi) === "out-of-tolerance" ? "red" : "black" }}>{row.etKalinligi || "-"}</td>
                    <td style={{ border: "1px solid #000000", padding: "3px", color: checkTolerance(row.sertlik, TOLERANCES.sertlik) === "out-of-tolerance" ? "red" : "black" }}>{row.sertlik || "-"}</td>
                  </tr>
                ))}
              </tbody>
            </table>

            {/* Karar / İmza Bölümü */}
            <table style={{ width: "100%", borderCollapse: "collapse", border: "1px solid #000000", marginTop: "40px" }}>
              <tbody>
                <tr style={{ height: "60px" }}>
                  <td style={{ border: "1px solid #000000", padding: "8px", verticalAlign: "top", width: "50%" }}>
                    <div style={{ fontWeight: "bold", textDecoration: "underline" }}>KONTROL EDEN / PREPARED BY</div>
                    <div style={{ marginTop: "15px" }}>Adı Soyadı: {kontrolEden}</div>
                    <div>İmza:</div>
                  </td>
                  <td style={{ border: "1px solid #000000", padding: "8px", verticalAlign: "top", width: "50%" }}>
                    <div style={{ fontWeight: "bold", textDecoration: "underline" }}>ONAYLAYAN / APPROVED BY</div>
                    <div style={{ marginTop: "15px" }}>Adı Soyadı: {onaylayan}</div>
                    <div>Karar: <span style={{ fontWeight: "bold", color: karar === "Reddedildi" ? "red" : karar === "Şartlı Kabul" ? "orange" : "green" }}>{karar.toUpperCase()}</span></div>
                  </td>
                </tr>
              </tbody>
            </table>

            <div style={{ fontSize: "7px", color: "#666", marginTop: "30px", textAlign: "center", borderTop: "1px dashed #ccc", paddingTop: "5px" }}>
              Bu belge MEDEF ERP sistemi tarafından otomatik olarak üretilmiştir.
            </div>
          </div>
        </div>

        <DialogFooter>
          <Button variant="outline" onClick={() => setOpen(false)}>Vazgeç</Button>
          <Button onClick={handleSave} className="bg-indigo-600 hover:bg-indigo-700 text-white">Raporu Kaydet</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
};
