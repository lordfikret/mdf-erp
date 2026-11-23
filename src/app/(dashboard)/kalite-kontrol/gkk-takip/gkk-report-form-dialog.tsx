"use client";

import * as React from "react";
import { GkkMobileMeasurements } from "@/components/gkk-mobile-measurements";
import { useReportAutosave } from "@/hooks/use-report-autosave";
import { normalizeQCDecimalText } from "@/lib/quality-control";
import { normalizeGkkCriteria, normalizeGkkMeasurements } from "@/lib/gkk-decimals";
import { editGkkReportCriteria, resolveGkkReportProduct, resolveGkkReportTemplate, type GkkReportCriterion, type GkkReportCriterionDraft } from "@/lib/gkk-report-criteria";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter, DialogDescription } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { useToast } from "@/hooks/use-toast";
import { type GkkItem } from "@/lib/data";
import { useStore } from "@/lib/store";
import { ArrowDown, ArrowUp, FileDown, Plus, Settings2, Trash2 } from "lucide-react";
import html2canvas from "html2canvas";
import jsPDF from "jspdf";
import { ref, uploadBytes, getDownloadURL } from 'firebase/storage';
import { storage } from '@/lib/firebase/config';
import { appendGkkReportPhotos, type GkkReportPhoto } from '@/lib/gkk-report-photos';
import { compressQCUploadImage } from '@/lib/quality-control-image-upload';
import { GKK_REPORT_LOGO, prepareGkkReportLogo } from '@/lib/gkk-report-logo';
import { fitGkkReportWidth, prepareGkkReportDrawing } from '@/lib/gkk-report-drawing';

interface MeasurementRow {
  id: string;
  numuneNo: number;
  [key: string]: any;
}

interface ChecklistItem {
  id: string;
  name: string;
  status: "OK" | "RET";
}

export const GkkReportFormDialog = ({
  isOpen,
  setOpen,
  item,
  onSaveSuccess,
  downloadOnly = false,
}: {
  isOpen: boolean;
  setOpen: (open: boolean) => void;
  item: GkkItem | null;
  onSaveSuccess: () => void;
  downloadOnly?: boolean;
}) => {
  const { updateGkkItem, gkkProducts, currentUser } = useStore();
  const { toast } = useToast();
  const initializedItem = React.useRef<string | null>(null);
  const reportPrintRef = React.useRef<HTMLDivElement>(null);
  const directDownloadStarted = React.useRef(false);
  const [loadedItemId, setLoadedItemId] = React.useState<string | null>(null);
  const [closing, setClosing] = React.useState(false);
  const closeLock = React.useRef(false);

  const [kontrolEden, setKontrolEden] = React.useState("");
  const [onaylayan, setOnaylayan] = React.useState("");
  const [kontrolTarihi, setKontrolTarihi] = React.useState("");
  const [karar, setKarar] = React.useState<"Onaylandı" | "Şartlı Kabul" | "Reddedildi">("Onaylandı");
  const [measurements, setMeasurements] = React.useState<MeasurementRow[]>([]);
  const [criteriaList, setCriteriaList] = React.useState<GkkReportCriterion[]>([]);
  const [criteriaDraft, setCriteriaDraft] = React.useState<GkkReportCriterionDraft[] | null>(null);
  const [criteriaError, setCriteriaError] = React.useState("");

  // Document metadata states
  const [docNo, setDocNo] = React.useState("FR-GKK-FF-02");
  const [relDate, setRelDate] = React.useState("04.03.2025");
  const [revNo, setRevNo] = React.useState("00");
  const [revDate, setRevDate] = React.useState("04.03.2025");
  const [drawingNo, setDrawingNo] = React.useState("");
  const [sketch, setSketch] = React.useState("");
  const [photos, setPhotos] = React.useState<GkkReportPhoto[]>([]);
  const [uploadingPhotos, setUploadingPhotos] = React.useState(false);
  const photoUploadLock = React.useRef(false);

  // Checklist states
  const [ambalajYeterli, setAmbalajYeterli] = React.useState<boolean>(true);
  const [deformasyonVar, setDeformasyonVar] = React.useState<boolean>(false);
  const [sertifikaVar, setSertifikaVar] = React.useState<boolean>(true);
  const [hasarVar, setHasarVar] = React.useState<boolean>(false);
  const [etiketYeterli, setEtiketYeterli] = React.useState<boolean>(true);

  // Rejection evaluation
  const [redDegerlendirme, setRedDegerlendirme] = React.useState("");

  // Staff roles/titles
  const [kontrolEdenGorev, setKontrolEdenGorev] = React.useState("");
  const [onaylayanGorev, setOnaylayanGorev] = React.useState("");

  // Checklist state
  const [checklist, setChecklist] = React.useState<ChecklistItem[]>([]);

  React.useEffect(() => {
    if (!isOpen) { initializedItem.current = null; setLoadedItemId(null); return; }
    if (isOpen && item) {
      // Store updates from autosave must not replace the open form's newer edits.
      if (initializedItem.current === item.id) return;
      initializedItem.current = item.id;
      setCriteriaDraft(null);
      setCriteriaError("");
      const savedReport = item.report || {};
      setPhotos(savedReport.photos || []);
      setKontrolEden(savedReport.kontrolEden || currentUser?.name || "");
      setOnaylayan(savedReport.onaylayan || "Kalite Sorumlusu");
      setKontrolTarihi(savedReport.kontrolTarihi || new Date().toISOString().split('T')[0]);
      setKarar(savedReport.karar || "Onaylandı");

      const matchedProduct = resolveGkkReportProduct(item, gkkProducts);
      const snapshot = resolveGkkReportTemplate(item, matchedProduct);
      const activeCriteria = snapshot.criteriaList;
      setCriteriaList(activeCriteria);

      setDocNo(snapshot.docNo);
      setRelDate(snapshot.relDate);
      setRevNo(snapshot.revNo);
      setRevDate(snapshot.revDate);
      setDrawingNo(snapshot.drawingNo);
      // Teknik resim ürün şablonundan gelir. Şablondan kaldırıldığında eski rapor
      // kaydında kalan görselin PDF çıktısına yeniden eklenmesine izin verme.
      setSketch(matchedProduct?.template?.sketch || "");

      // Load checklist
      if (savedReport.checklist && savedReport.checklist.length > 0) {
        setChecklist(savedReport.checklist);
      } else {
        const legacyAmbalaj = savedReport.ambalajYeterli !== undefined ? savedReport.ambalajYeterli : true;
        const legacySertifika = savedReport.sertifikaVar !== undefined ? savedReport.sertifikaVar : true;
        const legacyEtiket = savedReport.etiketYeterli !== undefined ? savedReport.etiketYeterli : true;
        const legacyDeformasyon = savedReport.deformasyonVar !== undefined ? savedReport.deformasyonVar : false;
        const legacyHasar = savedReport.hasarVar !== undefined ? savedReport.hasarVar : false;

        setChecklist([
          { id: "1", name: "Ambalajlama Yeterli mi?", status: legacyAmbalaj ? "OK" : "RET" },
          { id: "2", name: "K.K. Raporu veya Sertifikası Var mı?", status: legacySertifika ? "OK" : "RET" },
          { id: "3", name: "Tanımlama Etiketleri Yeterli mi?", status: legacyEtiket ? "OK" : "RET" },
          { id: "4", name: "Malzeme Deformasyon Durumu", status: legacyDeformasyon ? "RET" : "OK" },
          { id: "5", name: "Malzeme Hasar Durumu", status: legacyHasar ? "RET" : "OK" },
        ]);
      }

      // Load staff roles
      setKontrolEdenGorev(savedReport.kontrolEdenGorev || "");
      setOnaylayanGorev(savedReport.onaylayanGorev || "");

      // Rejection evaluation
      setRedDegerlendirme(savedReport.redDegerlendirme || "");

      if (savedReport.measurements && savedReport.measurements.length > 0) {
        setMeasurements(normalizeGkkMeasurements(savedReport.measurements, activeCriteria));
      } else {
        const initialRows = Array.from({ length: 5 }).map((_, i) => {
          const row: MeasurementRow = {
            id: Math.random().toString(36).substr(2, 9),
            numuneNo: i + 1,
            notlar: ""
          };
          activeCriteria.forEach((c: any) => {
            row[c.name] = "";
          });
          return row;
        });
        setMeasurements(initialRows);
      }
      setLoadedItemId(item.id);
    }
  }, [isOpen, item, gkkProducts, currentUser]);

  const updateCriteriaDraft = (index: number, change: Partial<GkkReportCriterionDraft>) => {
    setCriteriaError("");
    setCriteriaDraft(previous => previous?.map((row, position) => position === index ? { ...row, ...change } : row) ?? null);
  };

  const moveCriteriaDraft = (index: number, step: -1 | 1) => {
    setCriteriaDraft(previous => {
      const next = index + step;
      if (!previous || next < 0 || next >= previous.length) return previous;
      const reordered = [...previous];
      [reordered[index], reordered[next]] = [reordered[next], reordered[index]];
      return reordered;
    });
  };

  const applyCriteriaDraft = () => {
    if (!criteriaDraft) return;
    try {
      const next = editGkkReportCriteria(criteriaDraft, criteriaList, measurements);
      setMeasurements(next.measurements);
      setCriteriaList(next.criteriaList);
      setCriteriaDraft(null);
      setCriteriaError("");
    } catch (error) {
      setCriteriaError(error instanceof Error ? error.message : "Parametreler düzenlenemedi.");
    }
  };

  const handleAddChecklistItem = () => {
    const name = window.prompt("Yeni Sevk ve Ambalaj Kriteri Adı:");
    if (!name || !name.trim()) return;
    setChecklist((prev) => [
      ...prev,
      {
        id: Math.random().toString(36).substr(2, 9),
        name: name.trim(),
        status: "OK",
      },
    ]);
  };

  const handleRemoveChecklistItem = (id: string) => {
    setChecklist((prev) => prev.filter((item) => item.id !== id));
  };

  const handleChecklistStatusChange = (id: string, status: "OK" | "RET") => {
    setChecklist((prev) =>
      prev.map((item) => (item.id === id ? { ...item, status } : item))
    );
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>, numuneNo: number, criteriaName: string, colIndex: number) => {
    if (e.key === "Tab") {
      e.preventDefault();
      const isShift = e.shiftKey;
      const nextNumuneNo = isShift ? numuneNo - 1 : numuneNo + 1;
      const nextInput = document.getElementById(`input-${nextNumuneNo}-${criteriaName}`) as HTMLInputElement | null;
      
      if (nextInput) {
        nextInput.focus();
        nextInput.select();
      } else {
        if (!isShift) {
          const nextCriteria = criteriaList[colIndex + 1];
          if (nextCriteria) {
            const firstInputOfNextCol = document.getElementById(`input-1-${nextCriteria.name}`) as HTMLInputElement | null;
            if (firstInputOfNextCol) {
              firstInputOfNextCol.focus();
              firstInputOfNextCol.select();
            }
          }
        } else {
          const prevCriteria = criteriaList[colIndex - 1];
          if (prevCriteria) {
            const lastInputOfPrevCol = document.getElementById(`input-${measurements.length}-${prevCriteria.name}`) as HTMLInputElement | null;
            if (lastInputOfPrevCol) {
              lastInputOfPrevCol.focus();
              lastInputOfPrevCol.select();
            }
          }
        }
      }
    }
    if (e.key === "ArrowDown") {
      e.preventDefault();
      const nextInput = document.getElementById(`input-${numuneNo + 1}-${criteriaName}`) as HTMLInputElement | null;
      if (nextInput) { nextInput.focus(); nextInput.select(); }
    }
    if (e.key === "ArrowUp") {
      e.preventDefault();
      const prevInput = document.getElementById(`input-${numuneNo - 1}-${criteriaName}`) as HTMLInputElement | null;
      if (prevInput) { prevInput.focus(); prevInput.select(); }
    }
  };

  const handleAddNumune = () => {
    setMeasurements((prev) => {
      const newRow: MeasurementRow = {
        id: Math.random().toString(36).substr(2, 9),
        numuneNo: prev.length + 1,
        notlar: ""
      };
      criteriaList.forEach(c => {
        newRow[c.name] = "";
      });
      return [...prev, newRow];
    });
  };

  const handleRemoveNumune = (id: string) => {
    setMeasurements((prev) => {
      const filtered = prev.filter(m => m.id !== id);
      return filtered.map((m, idx) => ({ ...m, numuneNo: idx + 1 }));
    });
  };

  const handleValueChange = (id: string, field: string, value: string) => {
    const criterion = criteriaList.find(criterion => criterion.name === field);
    const normalized = field !== "notlar" && criterion && criterion.type !== "boolean" ? normalizeQCDecimalText(value) : value;
    setMeasurements((prev) =>
      prev.map((m) => (m.id === id ? { ...m, [field]: normalized } : m))
    );
  };

  const checkTolerance = (val: string | undefined, min: any, max: any, type?: string) => {
    if (type === "boolean") return "normal";
    if (!val) return "normal";
    const num = parseFloat(val.replace(",", "."));
    if (isNaN(num)) return "normal";
    const minVal = parseFloat(String(min).replace(",", "."));
    const maxVal = parseFloat(String(max).replace(",", "."));
    if (!isNaN(minVal) && num < minVal) return "out-of-tolerance";
    if (!isNaN(maxVal) && num > maxVal) return "out-of-tolerance";
    return "normal";
  };

  const uploadPhotos = async (files: FileList | null) => {
    if (!files || !item || photoUploadLock.current) return;
    const selectedFiles = Array.from(files);
    if (selectedFiles.some(file => !['image/jpeg', 'image/png', 'image/webp'].includes(file.type) || file.size > 10 * 1024 * 1024)) { toast({ title: 'JPG, PNG veya WEBP görselleri seçin. Görsel başına sınır 10 MB.', variant: 'destructive' }); return; }
    photoUploadLock.current = true; setUploadingPhotos(true);
    try {
      for (const file of selectedFiles) {
        const id = crypto.randomUUID(); const storagePath = `gkk-reports/${item.id}/${id}`;
        const compressed = await compressQCUploadImage(file);
        const target = ref(storage, storagePath); await uploadBytes(target, compressed, { contentType: compressed.type });
        const photo = { id, name: file.name, url: await getDownloadURL(target), storagePath, note: '' };
        setPhotos(previous => [...previous, photo]);
      }
    } catch { toast({ title: 'Görsel yüklenemedi', description: 'Yüklenen görseller korunmuştur. Eksik dosyayı tekrar seçebilirsiniz.', variant: 'destructive' }); }
    finally { photoUploadLock.current = false; setUploadingPhotos(false); }
  };

  const reportPayload = React.useMemo(() => ({
        kontrolEden,
        onaylayan,
        kontrolTarihi,
        measurements: normalizeGkkMeasurements(measurements, criteriaList),
        criteriaList: normalizeGkkCriteria(criteriaList),
        docNo,
        relDate,
        revNo,
        revDate,
        drawingNo,
        sketch,
        checklist,
        ambalajYeterli: checklist.find(c => c.name.includes("Ambalaj"))?.status === "OK",
        deformasyonVar: checklist.find(c => c.name.includes("Deformasyon"))?.status === "RET",
        sertifikaVar: checklist.find(c => c.name.includes("Sertifika") || c.name.includes("Rapor"))?.status === "OK",
        hasarVar: checklist.find(c => c.name.includes("Hasar"))?.status === "RET",
        etiketYeterli: checklist.find(c => c.name.includes("Etiket"))?.status === "OK",
        kontrolEdenGorev,
        onaylayanGorev,
        redDegerlendirme,
        karar,
        photos
      }), [kontrolEden, onaylayan, kontrolTarihi, measurements, criteriaList, docNo, relDate, revNo, revDate, drawingNo, sketch, checklist, kontrolEdenGorev, onaylayanGorev, redDegerlendirme, karar, photos]);

  const autosave = useReportAutosave({
    sessionKey: !downloadOnly && isOpen && item ? item.id : null,
    ready: !!item && loadedItemId === item.id,
    paused: uploadingPhotos,
    value: reportPayload,
    persist: async (id, report) => { await updateGkkItem(id, { report }); },
  });

  const handleClose = async () => {
    if (closeLock.current) return;
    if (photoUploadLock.current) {
      toast({ title: 'Görseller yükleniyor', description: 'Yükleme tamamlanınca otomatik kaydedilecek.' });
      return;
    }
    closeLock.current = true; setClosing(true);
    try {
      await autosave.flush();
      setOpen(false);
      if (autosave.savedAt) onSaveSuccess();
    } catch {
      toast({ title: 'Rapor kaydedilemedi', description: 'Değişiklikler açık formda korunuyor. Bağlantıyı kontrol edip Tekrar Dene’ye basın.', variant: 'destructive' });
    } finally { closeLock.current = false; setClosing(false); }
  };

  const handleDownloadPDF = async () => {
    const reportElement = reportPrintRef.current;
    if (!reportElement) return;

    let restoreReportWidth = () => {};
    try {
      await prepareGkkReportLogo(reportElement);
      const pdf = new jsPDF("p", "pt", "a4");
      const pageWidth = pdf.internal.pageSize.getWidth();
      const pageHeight = pdf.internal.pageSize.getHeight();
      restoreReportWidth = await fitGkkReportWidth(reportElement, pageWidth, pageHeight);
      const drawing = await prepareGkkReportDrawing(reportElement);
      const canvas = await html2canvas(reportElement, {
        scale: 2,
        useCORS: true,
        logging: false,
        backgroundColor: "#ffffff"
      });

      // Optimization: Using compressed JPEG (70% quality) instead of PNG reduces file size by ~90%
      const imgData = canvas.toDataURL("image/jpeg", 0.70);
      const widthRatio = pageWidth / canvas.width;
      const heightRatio = pageHeight / canvas.height;
      const fitRatio = Math.min(widthRatio, heightRatio);
      const imgWidth = canvas.width * fitRatio;
      const imgHeight = canvas.height * fitRatio;
      const offsetX = (pageWidth - imgWidth) / 2;
      const offsetY = (pageHeight - imgHeight) / 2;

      pdf.addImage(imgData, "JPEG", offsetX, offsetY, imgWidth, imgHeight, undefined, "FAST");
      if (drawing) {
        pdf.addImage(drawing.canvas, "PNG",
          offsetX + drawing.x * imgWidth, offsetY + drawing.y * imgHeight,
          drawing.width * imgWidth, drawing.height * imgHeight, undefined, "FAST");
      }
      if (photos.length && item) await appendGkkReportPhotos(pdf, photos, item.product || '', item.rawMaterialLot || '', item.id);
      if (reportPrintRef.current !== reportElement) return;
      pdf.save(`GKK_Raporu_${item?.rawMaterialLot || "Urun"}.pdf`);
      toast({ title: "Başarılı", description: photos.length ? "Rapor ve ikinci sayfadaki görseller indirildi." : "PDF rapor tek sayfa olarak indirildi." });
    } catch (err: any) {
      toast({ title: "Hata", description: "PDF oluşturulamadı: " + err.message, variant: "destructive" });
    } finally {
      restoreReportWidth();
    }
  };

  React.useEffect(() => {
    if (!downloadOnly || !isOpen || !item?.report || loadedItemId !== item.id || directDownloadStarted.current) return;
    directDownloadStarted.current = true;
    void handleDownloadPDF().finally(() => setOpen(false));
  }, [downloadOnly, isOpen, item, loadedItemId, handleDownloadPDF, setOpen]);

  const printArea = (
        <div className="overflow-hidden h-0 w-0" aria-hidden="true">
          <div
            id="gkk-pdf-print-area-takip"
            ref={reportPrintRef}
            style={{
              width: "595px",
              minHeight: "842px",
              boxSizing: "border-box",
              padding: "22px 32px",
              backgroundColor: "#ffffff",
              color: "#000000",
              fontFamily: "sans-serif",
              fontSize: "9px"
            }}
          >
            {/* Header */}
            <div style={{ display: "flex", border: "1px solid #000000", marginBottom: sketch ? "0px" : "15px" }}>
              <div style={{ width: "110px", borderRight: "1px solid #000000", padding: "6px", display: "flex", alignItems: "center", justifyContent: "center" }}>
                <img data-gkk-report-logo src={GKK_REPORT_LOGO} alt="MEDEF Logo" width={96} height={35} loading="eager" style={{ width: "96px", height: "35px", objectFit: "contain", display: "block", flexShrink: 0 }} />
              </div>
              <div style={{ flex: 1, padding: "6px", display: "flex", flexDirection: "column", justifyContent: "center", alignItems: "center", borderRight: "1px solid #000000" }}>
                <div style={{ fontSize: "11px", fontWeight: "bold", marginTop: "3px", textAlign: "center" }}>
                  {item?.product ? item.product.toUpperCase() : "ÜRÜN"} GİRİŞ KALİTE KONTROL FORMU
                </div>
              </div>
              <div style={{ width: "160px", padding: "5px", display: "flex", flexDirection: "column", gap: "2px", fontSize: "7px" }}>
                <div style={{ display: "flex", justifyContent: "space-between" }}><strong>Doküman No:</strong> <span>{docNo}</span></div>
                <div style={{ display: "flex", justifyContent: "space-between" }}><strong>Revizyon No:</strong> <span>{revNo}</span></div>
                <div style={{ display: "flex", justifyContent: "space-between" }}><strong>Revizyon Tarihi:</strong> <span>{revDate}</span></div>
                <div style={{ display: "flex", justifyContent: "space-between" }}><strong>Yayın Tarihi:</strong> <span>{relDate}</span></div>
              </div>
            </div>

            {/* Ürün Teknik Resmi / Sketch */}
            {sketch && (
              <div style={{ display: "flex", justifyContent: "center", alignItems: "center", border: "1px solid #000000", borderTop: "none", padding: "8px", backgroundColor: "#ffffff", marginBottom: "15px" }}>
                <img data-gkk-report-drawing src={sketch} alt="Sketch" loading="eager" style={{ maxHeight: "140px", maxWidth: "90%", objectFit: "contain" }} />
              </div>
            )}

            {/* Ürün & Sevkiyat Bilgileri Tablosu */}
            <div style={{ fontWeight: "bold", fontSize: "8px", marginBottom: "3px" }}>Malzeme Tanımı: {item?.product}</div>
            <table style={{ width: "100%", borderCollapse: "collapse", border: "1px solid #000000", marginBottom: "12px", fontSize: "7.5px" }}>
              <tbody>
                <tr style={{ backgroundColor: "#f2f2f2", fontWeight: "bold", textAlign: "center" }}>
                  <td style={{ border: "1px solid #000000", padding: "4px", width: "25%" }}>Tedarikçi Firma</td>
                  <td style={{ border: "1px solid #000000", padding: "4px", width: "25%" }}>Sevk Tarihi</td>
                  <td style={{ border: "1px solid #000000", padding: "4px", width: "25%" }}>Kontrol Tarihi</td>
                  <td style={{ border: "1px solid #000000", padding: "4px", width: "25%" }}>Teknik Resim No</td>
                </tr>
                <tr style={{ textAlign: "center" }}>
                  <td style={{ border: "1px solid #000000", padding: "4px" }}>{item?.supplier || "-"}</td>
                  <td style={{ border: "1px solid #000000", padding: "4px" }}>
                    {item?.shipmentDate ? (() => {
                      try {
                        const d = new Date(item.shipmentDate);
                        return isNaN(d.getTime()) ? item.shipmentDate : d.toLocaleDateString('tr-TR');
                      } catch {
                        return item.shipmentDate;
                      }
                    })() : "-"}
                  </td>
                  <td style={{ border: "1px solid #000000", padding: "4px" }}>
                    {kontrolTarihi ? (() => {
                      try {
                        const d = new Date(kontrolTarihi);
                        return isNaN(d.getTime()) ? kontrolTarihi : d.toLocaleDateString('tr-TR');
                      } catch {
                        return kontrolTarihi;
                      }
                    })() : "-"}
                  </td>
                  <td style={{ border: "1px solid #000000", padding: "4px", fontWeight: "bold" }}>{drawingNo || "-"}</td>
                </tr>
                <tr style={{ backgroundColor: "#f2f2f2", fontWeight: "bold", textAlign: "center" }}>
                  <td colSpan={2} style={{ border: "1px solid #000000", padding: "4px" }}>Fatura No</td>
                  <td style={{ border: "1px solid #000000", padding: "4px" }}>GKK Lot Numarası</td>
                  <td style={{ border: "1px solid #000000", padding: "4px" }}>Miktar (Adet)</td>
                </tr>
                <tr style={{ textAlign: "center" }}>
                  <td colSpan={2} style={{ border: "1px solid #000000", padding: "4px" }}>{item?.invoiceNumber || "-"}</td>
                  <td style={{ border: "1px solid #000000", padding: "4px", fontFamily: "monospace", fontWeight: "bold" }}>{item?.rawMaterialLot || "-"}</td>
                  <td style={{ border: "1px solid #000000", padding: "4px" }}>
                    {item?.quantityUnits || (item?.quantityKg ? `${item.quantityKg} kg` : "-")}
                  </td>
                </tr>
              </tbody>
            </table>

            {/* Giriş Sevk Kriterleri Tablosu */}
            <div style={{ fontWeight: "bold", fontSize: "8px", marginBottom: "3px" }}>AMBALAJ VE SEVK KONTROL KRİTERLERİ (PACKAGING & SHIPPING CHECKLIST)</div>
            <table style={{ width: "100%", borderCollapse: "collapse", border: "1px solid #000000", marginBottom: "12px", fontSize: "8px" }}>
              <thead>
                <tr style={{ backgroundColor: "#f2f2f2", fontWeight: "bold", textAlign: "center" }}>
                  <th style={{ border: "1px solid #000000", padding: "3px", width: "40%" }}>Kontrol Kriteri / Control Criteria</th>
                  <th style={{ border: "1px solid #000000", padding: "3px", width: "10%" }}>Durum / Status</th>
                  <th style={{ border: "1px solid #000000", padding: "3px", width: "40%" }}>Kontrol Kriteri / Control Criteria</th>
                  <th style={{ border: "1px solid #000000", padding: "3px", width: "10%" }}>Durum / Status</th>
                </tr>
              </thead>
              <tbody>
                {(() => {
                  // Group checklist into pairs (2 columns)
                  const pairs = [];
                  for (let i = 0; i < checklist.length; i += 2) {
                    pairs.push([checklist[i], checklist[i + 1]]);
                  }
                  return pairs.map((pair, idx) => (
                    <tr key={idx}>
                      <td style={{ border: "1px solid #000000", padding: "3px", fontWeight: "bold" }}>{pair[0].name}</td>
                      <td style={{ border: "1px solid #000000", padding: "3px", textAlign: "center", fontWeight: "bold", fontSize: "10px", color: pair[0].status === "OK" ? "green" : "red" }}>{pair[0].status === "OK" ? "√" : "X"}</td>
                      {pair[1] ? (
                        <>
                          <td style={{ border: "1px solid #000000", padding: "3px", fontWeight: "bold" }}>{pair[1].name}</td>
                          <td style={{ border: "1px solid #000000", padding: "3px", textAlign: "center", fontWeight: "bold", fontSize: "10px", color: pair[1].status === "OK" ? "green" : "red" }}>{pair[1].status === "OK" ? "√" : "X"}</td>
                        </>
                      ) : (
                        <>
                          <td style={{ border: "1px solid #000000", padding: "3px", backgroundColor: "#f9f9f9" }}>-</td>
                          <td style={{ border: "1px solid #000000", padding: "3px", backgroundColor: "#f9f9f9", textAlign: "center" }}>-</td>
                        </>
                      )}
                    </tr>
                  ));
                })()}
                {checklist.length === 0 && (
                  <tr>
                    <td colSpan={4} style={{ border: "1px solid #000000", padding: "4px", textAlign: "center", color: "#666" }}>Kriter bulunmuyor.</td>
                  </tr>
                )}
              </tbody>
            </table>

            {/* Boyutsal Ölçümler ve Tolerans Tablosu */}
            <div style={{ fontWeight: "bold", fontSize: "8px", marginBottom: "3px" }}>ÖLÇÜM SONUÇLARI (MEASUREMENTS)</div>
            <table style={{ width: "100%", borderCollapse: "collapse", border: "1px solid #000000", marginBottom: "12px", textAlign: "center", fontSize: "8px" }}>
              <thead>
                <tr style={{ backgroundColor: "#f2f2f2" }}>
                  <th style={{ border: "1px solid #000000", padding: "3px", width: "45px" }}>Numune No</th>
                  {criteriaList.map((c, idx) => (
                    <th key={idx} style={{ border: "1px solid #000000", padding: "3px", fontSize: "7px" }}>
                      {c.name} {c.unit && c.type !== "boolean" ? `(${c.unit})` : ""}<br/>
                      {c.type === "boolean" ? (
                        <span style={{ fontSize: "6px", fontWeight: "normal" }}>Tik/Onay</span>
                      ) : (
                        <span style={{ fontSize: "6px", fontWeight: "normal" }}>Limit: {c.min}-{c.max}</span>
                      )}
                    </th>
                  ))}
                  <th style={{ border: "1px solid #000000", padding: "3px" }}>Notlar</th>
                </tr>
              </thead>
              <tbody>
                {measurements.map((row) => (
                  <tr key={row.id}>
                    <td style={{ border: "1px solid #000000", padding: "3px", fontWeight: "bold" }}>{row.numuneNo}</td>
                    {criteriaList.map((c, idx) => {
                      const val = row[c.name];
                      const isOut = checkTolerance(val, c.min, c.max, c.type) === "out-of-tolerance";
                      let displayText = val || "-";
                      if (c.type === "boolean") {
                        displayText = val === "RET" ? "X" : "√";
                      }
                      return (
                        <td 
                          key={idx} 
                          style={{ 
                            border: "1px solid #000000", 
                            padding: "3px", 
                            fontWeight: c.type === "boolean" ? "bold" : "normal",
                            color: c.type === "boolean" 
                              ? (val === "RET" ? "red" : "green") 
                              : (isOut ? "red" : "black") 
                          }}
                        >
                          {displayText}
                        </td>
                      );
                    })}
                    <td style={{ border: "1px solid #000000", padding: "3px", textAlign: "left" }}>{row.notlar || "-"}</td>
                  </tr>
                ))}
              </tbody>
            </table>

             {/* Kalite Kontrol Sonucu Tablosu */}
             <table style={{ width: "100%", borderCollapse: "collapse", border: "1px solid #000000", marginBottom: "8px", fontSize: "8px" }}>
               <tbody>
                 <tr style={{ backgroundColor: "#ffc000", fontWeight: "bold" }}>
                   <td colSpan={3} style={{ border: "1px solid #000000", padding: "4px" }}>Kalite Kontrol Sonucu:</td>
                 </tr>
                 <tr>
                   <td style={{ border: "1px solid #000000", padding: "6px", width: "35%" }}>
                     <strong>Malzeme Kabul Edilmiştir:</strong> <span style={{ float: "right", marginRight: "10px", fontWeight: "bold", color: karar === "Onaylandı" || karar === "Şartlı Kabul" ? "green" : "#ccc" }}>{karar === "Onaylandı" || karar === "Şartlı Kabul" ? "[ X ]" : "[   ]"}</span>
                   </td>
                   <td style={{ border: "1px solid #000000", padding: "6px", width: "35%" }}>
                     <strong>Malzeme Red Edilmiştir:</strong> <span style={{ float: "right", marginRight: "10px", fontWeight: "bold", color: karar === "Reddedildi" ? "red" : "#ccc" }}>{karar === "Reddedildi" ? "[ X ]" : "[   ]"}</span>
                   </td>
                   <td style={{ border: "1px solid #000000", padding: "6px", width: "30%" }}>
                     <strong>Nedenleri/Açıklama:</strong> <span style={{ fontSize: "7px" }}>{karar === "Reddedildi" ? redDegerlendirme : "N/A"}</span>
                   </td>
                 </tr>
               </tbody>
             </table>

             {/* Açıklama Tablosu */}
             <table style={{ width: "100%", borderCollapse: "collapse", border: "1px solid #000000", marginBottom: "12px", fontSize: "8px" }}>
               <tbody>
                 <tr>
                   <td style={{ border: "1px solid #000000", padding: "6px", fontWeight: "bold", backgroundColor: "#f2f2f2", width: "80px" }}>Açıklama:</td>
                   <td style={{ border: "1px solid #000000", padding: "6px", height: "30px", verticalAlign: "top" }}>{item?.description || "-"}</td>
                 </tr>
               </tbody>
             </table>

             {/* Kontrol Eden / Onaylayan İmza Bölümü */}
             <table style={{ width: "100%", borderCollapse: "collapse", border: "1px solid #000000", marginBottom: "12px", fontSize: "8px" }}>
               <thead>
                 <tr style={{ backgroundColor: "#f2f2f2", fontWeight: "bold", textAlign: "center" }}>
                   <th style={{ border: "1px solid #000000", padding: "4px", width: "50%" }}>KONTROLÜ YAPAN</th>
                   <th style={{ border: "1px solid #000000", padding: "4px", width: "50%" }}>KONTROLÜ ONAYLAYAN</th>
                 </tr>
               </thead>
               <tbody>
                 <tr style={{ height: "45px", textAlign: "center" }}>
                   <td style={{ border: "1px solid #000000", padding: "4px", verticalAlign: "top" }}>
                     <div style={{ fontWeight: "bold" }}>{kontrolEdenGorev}</div>
                     <div style={{ fontSize: "7.5px", marginTop: "3px" }}>Adı Soyadı: {kontrolEden}</div>
                     <div style={{ fontSize: "7px", color: "#999", marginTop: "10px" }}>imza</div>
                   </td>
                   <td style={{ border: "1px solid #000000", padding: "4px", verticalAlign: "top" }}>
                     <div style={{ fontWeight: "bold" }}>{onaylayanGorev}</div>
                     <div style={{ fontSize: "7.5px", marginTop: "3px" }}>Adı Soyadı: {onaylayan}</div>
                     <div style={{ fontSize: "7px", color: "#999", marginTop: "10px" }}>imza</div>
                   </td>
                 </tr>
               </tbody>
             </table>

             {/* Red Kararı Onayı Bölümü */}
             <div style={{ fontWeight: "bold", fontSize: "8px", marginBottom: "3px", backgroundColor: "#d8d8d8", padding: "3px", border: "1px solid #000000" }}>*Kalite Kontrol Red Kararı Onayı:</div>
             <table style={{ width: "100%", borderCollapse: "collapse", border: "1px solid #000000", marginBottom: "12px", fontSize: "7.5px" }}>
               <tbody>
                 <tr style={{ height: "42px" }}>
                   <td style={{ border: "1px solid #000000", padding: "4px", width: "22%", fontWeight: "bold" }}>
                     *Üretim Direktörü Kararı:<br/>
                     <span style={{ color: "#888", fontWeight: "normal" }}>…./..../….....</span>
                   </td>
                   <td style={{ border: "1px solid #000000", padding: "4px", width: "35%" }}>
                     Malzeme Şartlı Kabul Edilmiştir [  ]<br/>
                     Malzeme Red Edilmiştir** [  ]
                   </td>
                   <td style={{ border: "1px solid #000000", padding: "4px", width: "43%", verticalAlign: "top" }}>
                     <strong style={{ fontSize: "4.5px", lineHeight: "1", display: "block", marginBottom: "2px" }}>Red/Şartlı Kabul Açıklaması:</strong>
                   </td>
                 </tr>
                 <tr style={{ height: "42px" }}>
                   <td style={{ border: "1px solid #000000", padding: "4px", fontWeight: "bold" }}>
                     **Genel Müdür Kararı:<br/>
                     <span style={{ color: "#888", fontWeight: "normal" }}>…./..../….....</span>
                   </td>
                   <td style={{ border: "1px solid #000000", padding: "4px" }}>
                     Malzeme Şartlı Kabul Edilmiştir [  ]<br/>
                     Malzeme Red Edilmiştir [  ]
                   </td>
                   <td style={{ border: "1px solid #000000", padding: "4px", verticalAlign: "top" }}>
                     <strong style={{ fontSize: "4.5px", lineHeight: "1", display: "block", marginBottom: "2px" }}>Red/Şartlı Kabul Açıklaması:</strong>
                   </td>
                 </tr>
               </tbody>
             </table>

             {/* Red Ürün Değerlendirme Sonucu Alt Başlık */}
             <div style={{ fontWeight: "bold", fontSize: "8px", marginBottom: "3px", backgroundColor: "#ffc000", padding: "3px", border: "1px solid #000000" }}>Red Ürün Değerlendirme Sonucu</div>
             <table style={{ width: "100%", borderCollapse: "collapse", border: "1px solid #000000", marginBottom: "10px", fontSize: "8px" }}>
               <tbody>
                 <tr>
                   <td style={{ border: "1px solid #000000", padding: "5px", width: "50%" }}>
                     Malzeme Şartlı Kabul Edilmiştir <span style={{ float: "right", marginRight: "10px", fontWeight: "bold", color: "#ccc" }}>[   ]</span>
                   </td>
                   <td style={{ border: "1px solid #000000", padding: "5px", width: "50%" }}>
                     Malzeme Red Edilmiştir <span style={{ float: "right", marginRight: "10px", fontWeight: "bold", color: "#ccc" }}>[   ]</span>
                   </td>
                 </tr>
               </tbody>
             </table>

            <div style={{ fontSize: "6.5px", color: "#666", marginTop: "10px", textAlign: "center", borderTop: "1px dashed #ccc", paddingTop: "5px" }}>
              Bu rapor MEDERP tarafından oluşturulmuştur.
            </div>
          </div>
        </div>

  );

  if (downloadOnly) return printArea;

  return (
    <Dialog open={isOpen} onOpenChange={open => { if (open) setOpen(true); else void handleClose(); }}>
      <DialogContent className="w-[calc(100%-1rem)] max-w-5xl max-h-[94dvh] overflow-y-auto rounded-xl p-3 sm:p-6 [&>div]:min-w-0 max-md:[&_input]:h-11 max-md:[&_input]:text-base max-md:[&_textarea]:text-base" onOpenAutoFocus={event => event.preventDefault()}>
        <DialogHeader>
          <DialogTitle className="pr-5 text-base sm:text-lg">Giriş Kalite Raporu Düzenleme: {item?.product}</DialogTitle>
          <DialogDescription>
            {item?.product} ({item?.rawMaterialLot}) · Buradaki ölçüm parametreleri bu rapora özeldir.
          </DialogDescription>
          <div role="status" aria-live="polite" className="text-left text-xs text-muted-foreground">
            {uploadingPhotos ? 'Görseller yükleniyor…' : autosave.error ? 'Kaydedilemedi' : autosave.saving || autosave.dirty ? 'Kaydediliyor…' : autosave.savedAt ? 'Kaydedildi' : 'Değişiklikler otomatik kaydedilir'}
          </div>
          {autosave.error && <div role="alert" className="text-left text-sm text-destructive">{autosave.error}<Button type="button" variant="outline" size="sm" disabled={uploadingPhotos || autosave.saving} className="ml-2" onClick={() => { void autosave.flush().catch(() => {}); }}>Tekrar Dene</Button></div>}
        </DialogHeader>

        {/* 1. ÜST RAPOR BİLGİLERİ (İki Satır Halinde) */}
        <div className="space-y-3 mb-4">
          <div className="grid grid-cols-2 md:grid-cols-6 gap-3 text-xs">
            <div className="md:col-span-1">
              <Label>Kontrol Eden Adı</Label>
              <Input value={kontrolEden} onChange={(e) => setKontrolEden(e.target.value)} className="h-8 mt-1 text-xs" />
            </div>
            <div className="md:col-span-1">
              <Label>Kontrol Eden Görevi</Label>
              <Input value={kontrolEdenGorev} onChange={(e) => setKontrolEdenGorev(e.target.value)} className="h-8 mt-1 text-xs" />
            </div>
            <div className="md:col-span-1">
              <Label>Onaylayan Adı</Label>
              <Input value={onaylayan} onChange={(e) => setOnaylayan(e.target.value)} className="h-8 mt-1 text-xs" />
            </div>
            <div className="md:col-span-1">
              <Label>Onaylayan Görevi</Label>
              <Input value={onaylayanGorev} onChange={(e) => setOnaylayanGorev(e.target.value)} className="h-8 mt-1 text-xs" />
            </div>
            <div className="md:col-span-1">
              <Label>Kontrol Tarihi</Label>
              <Input type="date" value={kontrolTarihi} onChange={(e) => setKontrolTarihi(e.target.value)} className="h-8 mt-1 text-xs" />
            </div>
            <div className="md:col-span-1">
              <Label>Karar (Status)</Label>
              <Select value={karar} onValueChange={(val: any) => setKarar(val)}>
                <SelectTrigger className="h-8 mt-1 text-xs">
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

          <div className="grid grid-cols-2 md:grid-cols-4 gap-3 text-xs p-3 bg-slate-50 border rounded-md">
            <div>
              <Label>Dök. No / Doc No</Label>
              <Input value={docNo} onChange={(e) => setDocNo(e.target.value)} className="h-8 mt-1 text-xs bg-white" />
            </div>
            <div>
              <Label>Yayın Tar. / Rel Date</Label>
              <Input value={relDate} onChange={(e) => setRelDate(e.target.value)} className="h-8 mt-1 text-xs bg-white" />
            </div>
            <div>
              <Label>Rev. No / Rev No</Label>
              <Input value={revNo} onChange={(e) => setRevNo(e.target.value)} className="h-8 mt-1 text-xs bg-white" />
            </div>
            <div>
              <Label>Rev. Tar. / Rev Date</Label>
              <Input value={revDate} onChange={(e) => setRevDate(e.target.value)} className="h-8 mt-1 text-xs bg-white" />
            </div>
          </div>
        </div>

        {/* 2. GİRİŞ SEVK / AMBALAJ KRİTERLERİ (DİNAMİK LİSTE) */}
        <div className="mb-4 p-3 bg-indigo-50/50 border border-indigo-100 rounded-md text-xs space-y-3">
          <div className="flex flex-wrap justify-between items-center gap-2 border-b pb-1">
            <span className="font-bold text-indigo-900">Sevk ve Ambalaj Giriş Kontrol Kriterleri</span>
            <Button type="button" variant="ghost" size="sm" onClick={handleAddChecklistItem} className="h-11 text-xs text-indigo-700 hover:text-indigo-850 hover:bg-indigo-100/50 sm:h-6 sm:text-[10px]">
              <Plus className="h-3 w-3 mr-1" /> Kriter Ekle
            </Button>
          </div>
          {checklist.length === 0 ? (
            <div className="text-center py-2 text-slate-400">Kriter bulunmuyor.</div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
              {checklist.map((c) => (
                <div key={c.id} className="flex items-center justify-between p-2 bg-white rounded border border-indigo-100/80">
                  <span className="min-w-0 break-words font-semibold text-slate-700 pr-2" title={c.name}>{c.name}</span>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <Select value={c.status} onValueChange={(v: "OK" | "RET") => handleChecklistStatusChange(c.id, v)}>
                      <SelectTrigger className="h-11 text-xs w-20 bg-white sm:h-7 sm:text-[10px]"><SelectValue /></SelectTrigger>
                      <SelectContent>
                        <SelectItem value="OK">√ OK</SelectItem>
                        <SelectItem value="RET">X RET</SelectItem>
                      </SelectContent>
                    </Select>
                    <Button type="button" variant="ghost" size="icon" aria-label={`${c.name} kriterini kaldır`} onClick={() => handleRemoveChecklistItem(c.id)} className="h-11 w-9 text-rose-500 hover:bg-rose-50 sm:h-7 sm:w-7">
                      <Trash2 className="h-3.5 w-3.5" />
                    </Button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* 3. RED DEĞERLENDİRME SONUCU (KOŞULLU TEXTAREA) */}
        {karar === "Reddedildi" && (
          <div className="mb-4 p-3 bg-rose-50 border border-rose-100 rounded-md text-xs space-y-1">
            <Label className="font-bold text-rose-950">Red Ürün Değerlendirme Sonucu</Label>
            <textarea
              value={redDegerlendirme}
              onChange={(e) => setRedDegerlendirme(e.target.value)}
              className="flex min-h-[60px] w-full rounded-md border border-rose-200 bg-white px-3 py-2 text-xs focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-rose-500"
              placeholder="Reddedilen ürünün değerlendirme sonucunu ve aksiyon planını buraya detaylıca yazınız..."
            />
          </div>
        )}

        <section className="space-y-3 rounded-xl border bg-muted/10 p-3" aria-label="Rapor ölçüm parametreleri">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-sm font-semibold">Ölçüm Parametreleri</h3>
            {!criteriaDraft && <Button type="button" size="sm" variant="outline" onClick={() => {
              setCriteriaError(""); setCriteriaDraft(criteriaList.map(row => ({ ...row, originalName: row.name })));
            }}><Settings2 className="mr-1.5 size-4" />Parametreleri Düzenle</Button>}
          </div>
          {criteriaDraft && <>
            <p className="text-xs text-muted-foreground">Değişiklikler yalnızca bu rapora uygulanır. Adı değişen parametrelerin ölçümleri taşınır; kaldırılan parametrelerin ölçümleri saklanır.</p>
            {criteriaDraft.map((row, index) => <div key={index} className="grid grid-cols-2 items-end gap-2 rounded-md border bg-background p-2 lg:grid-cols-[minmax(8rem,2fr)_minmax(6rem,1fr)_repeat(3,minmax(3rem,1fr))_auto]">
              <label className="min-w-0 text-xs">Parametre<Input value={row.name} maxLength={120} onChange={event => updateCriteriaDraft(index, { name: event.target.value })} aria-label={`Parametre ${index + 1} adı`} /></label>
              <label className="min-w-0 text-xs">Tür<select value={row.type || "numeric"} onChange={event => updateCriteriaDraft(index, { type: event.target.value === "boolean" ? "boolean" : "numeric" })} className="flex h-10 w-full rounded-md border bg-background px-2 text-sm" aria-label={`Parametre ${index + 1} türü`}><option value="numeric">Sayısal</option><option value="boolean">OK / RET</option></select></label>
              {(["min", "max", "unit"] as const).map(field => <label key={field} className="min-w-0 text-xs">{{ min: "Min", max: "Maks", unit: "Birim" }[field]}<Input value={row[field]} maxLength={40} disabled={row.type === "boolean"} onChange={event => updateCriteriaDraft(index, { [field]: field === "unit" ? event.target.value : normalizeQCDecimalText(event.target.value) })} /></label>)}
              <div className="flex items-center gap-1">
                <Button type="button" size="icon" variant="ghost" className="size-9" disabled={index === 0} aria-label={`Parametre ${index + 1} yukarı`} onClick={() => moveCriteriaDraft(index, -1)}><ArrowUp className="size-4" /></Button>
                <Button type="button" size="icon" variant="ghost" className="size-9" disabled={index === criteriaDraft.length - 1} aria-label={`Parametre ${index + 1} aşağı`} onClick={() => moveCriteriaDraft(index, 1)}><ArrowDown className="size-4" /></Button>
                <Button type="button" size="icon" variant="ghost" className="size-9 text-destructive" aria-label={`Parametre ${index + 1} kaldır`} onClick={() => setCriteriaDraft(previous => previous?.filter((_, position) => index !== position) ?? null)}><Trash2 className="size-4" /></Button>
              </div>
            </div>)}
            {criteriaError && <p role="alert" className="text-sm text-destructive">{criteriaError}</p>}
            <div className="flex flex-wrap gap-2">
              <Button type="button" size="sm" variant="outline" onClick={() => setCriteriaDraft(previous => [...(previous ?? []), { name: "", type: "numeric", min: "", max: "", unit: "" }])}><Plus className="mr-1 size-4" />Parametre Ekle</Button>
              <Button type="button" size="sm" variant="ghost" onClick={() => { setCriteriaDraft(null); setCriteriaError(""); }}>Vazgeç</Button>
              <Button type="button" size="sm" onClick={applyCriteriaDraft}>Bu Rapora Uygula</Button>
            </div>
          </>}
        </section>
        {/* Tablo Girişi */}
        <GkkMobileMeasurements criteria={criteriaList} samples={measurements} onChange={handleValueChange} onRemove={handleRemoveNumune} isInvalid={checkTolerance} />
        <div className="hidden min-w-0 border rounded-md overflow-x-auto mb-4 md:block">
          <Table>
            <TableHeader className="bg-slate-50 text-[10px]">
              <TableRow>
                <TableHead className="w-12 text-center">Numune No</TableHead>
                {criteriaList.map((c, idx) => (
                  <TableHead key={idx} className="text-center min-w-[100px]">
                    {c.name} {c.unit && c.type !== "boolean" ? `(${c.unit})` : ""}<br/>
                    {c.type === "boolean" ? (
                      <span className="text-muted-foreground text-[8px]">Tik/Onay</span>
                    ) : (
                      <span className="text-muted-foreground text-[8px]">Limit: {c.min} - {c.max}</span>
                    )}
                  </TableHead>
                ))}
                <TableHead className="min-w-[120px]">Açıklama / Notlar</TableHead>
                <TableHead className="w-12"></TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {measurements.map((row) => (
                <TableRow key={row.id}>
                  <TableCell className="text-center font-bold text-xs">{row.numuneNo}</TableCell>
                  {criteriaList.map((c, idx) => (
                    <TableCell key={idx} className="text-center">
                      {c.type === "boolean" ? (
                        <Select
                          value={row[c.name] || "OK"}
                          onValueChange={(val) => handleValueChange(row.id, c.name, val)}
                        >
                          <SelectTrigger className="h-8 text-xs bg-white w-20 mx-auto">
                            <SelectValue />
                          </SelectTrigger>
                          <SelectContent>
                            <SelectItem value="OK">√ OK</SelectItem>
                            <SelectItem value="RET">X RET</SelectItem>
                          </SelectContent>
                        </Select>
                      ) : (
                        <Input
                          id={`input-${row.numuneNo}-${c.name}`}
                          value={row[c.name] || ""}
                          onChange={(e) => handleValueChange(row.id, c.name, e.target.value)}
                          onKeyDown={(e) => handleKeyDown(e, row.numuneNo, c.name, idx)}
                          className={`h-8 text-center text-xs ${checkTolerance(row[c.name], c.min, c.max, c.type) === "out-of-tolerance" ? "border-rose-500 bg-rose-50 text-rose-700" : ""}`}
                        />
                      )}
                    </TableCell>
                  ))}
                  <TableCell>
                    <Input
                      value={row.notlar || ""}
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

        <section className="space-y-3 rounded-xl border p-4">
          <Label className="text-base font-semibold">Ürün / Uygunsuzluk Görselleri</Label>
          <Input type="file" multiple accept="image/jpeg,image/png,image/webp" disabled={uploadingPhotos} onChange={event => { void uploadPhotos(event.target.files); event.target.value = ''; }} />
          <p className="text-xs text-muted-foreground">Görsel başına 10 MB · Görseller rapora 6'şarlı sayfalar halinde eklenir.</p>
          {uploadingPhotos && <p className="text-sm">Görseller yükleniyor…</p>}
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">{photos.map(photo => <div key={photo.id} className="space-y-2 rounded-lg border p-2"><img src={photo.url} alt={photo.note || photo.name} className="h-32 w-full object-contain" /><Label htmlFor={`gkk-photo-note-${photo.id}`}>Görsel açıklaması</Label><Textarea id={`gkk-photo-note-${photo.id}`} rows={3} className="min-h-20 resize-y text-base" placeholder="Görsele ilişkin açıklama yazın" maxLength={150} value={photo.note || ''} onChange={event => setPhotos(previous => previous.map(item => item.id === photo.id ? { ...item, note: event.target.value } : item))} /><Button variant="outline" size="sm" disabled={uploadingPhotos} onClick={() => setPhotos(previous => previous.filter(item => item.id !== photo.id))}><Trash2 className="mr-1 h-3 w-3" />Kaldır</Button></div>)}</div>
        </section>

        <div className="grid grid-cols-1 gap-2 mb-6 sm:flex sm:justify-between sm:items-center [&>button]:min-h-11">
          <Button variant="outline" size="sm" onClick={handleAddNumune} disabled={criteriaList.length === 0} className="text-indigo-600 border-indigo-200 hover:bg-indigo-50">
            <Plus className="h-4 w-4 mr-1" /> Numune Satırı Ekle
          </Button>

          <Button variant="outline" size="sm" onClick={handleDownloadPDF} disabled={uploadingPhotos || !item || loadedItemId !== item.id} className="text-emerald-600 border-emerald-200 hover:bg-emerald-50">
            <FileDown className="h-4 w-4 mr-1" /> Resmi Rapor PDF İndir
          </Button>
        </div>

        {printArea}
        <DialogFooter className="sticky -bottom-3 gap-2 border-t bg-background py-3 sm:static sm:gap-0 sm:border-0 sm:py-0 [&>button]:min-h-11">
          <Button type="button" variant="outline" disabled={uploadingPhotos || closing} onClick={() => { void handleClose(); }}>{closing ? 'Kaydediliyor…' : 'Kapat'}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
};
