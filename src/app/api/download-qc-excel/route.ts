import { NextResponse } from 'next/server';
import { db } from "@/lib/firebase/config";
import { doc, getDoc } from "firebase/firestore";
import ExcelJS from 'exceljs';
import { resolveQcTemplatePath } from "@/lib/qc-template-files";

function asExcelValue(value: unknown): string | number | boolean | null {
  if (value === undefined || value === null || value === "") return null;
  if (typeof value !== "string") return value as string | number | boolean;
  const normalized = value.trim().replace(',', '.');
  const numeric = Number(normalized);
  return normalized !== "" && Number.isFinite(numeric) ? numeric : value;
}

function flattenReadings(readings: Record<string, any> | undefined): string[][] {
  return Object.entries(readings || {})
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([hour, row]) => [
      hour,
      ...Object.entries(row || {}).flatMap(([key, value]) => {
        if (Array.isArray(value)) return [`${key}: ${value.join(" | ")}`];
        return [`${key}: ${value === true ? "Evet" : value === false ? "Hayır" : value ?? ""}`];
      })
    ]);
}

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const id = searchParams.get('id'); // format: date_machine_shift

  if (!id) {
    return new NextResponse("ID parametresi zorunludur", { status: 400 });
  }

  try {
    const docRef = doc(db, "qcFormSubmissions", id);
    const docSnap = await getDoc(docRef);

    if (!docSnap.exists()) {
      return new NextResponse("Form kaydı bulunamadı", { status: 404 });
    }

    const data = docSnap.data();
    
    const workspaceRoot = process.cwd();
    const templatePath = resolveQcTemplatePath(workspaceRoot, data.formType);

    if (!templatePath) {
       console.error("Şablon dosyası bulunamadı:", data.formType);
       return new NextResponse("Excel şablon dosyası bulunamadı", { status: 500 });
    }

    const workbook = new ExcelJS.Workbook();
    await workbook.xlsx.readFile(templatePath);

    // Vardiyaya göre uygun sayfayı seçelim (Gündüz -> Sayfa 0, Gece -> Sayfa 1 veya default Sayfa 0)
    let sheetIndex = data.shift === 'Gece' ? 1 : 0;
    if (sheetIndex >= workbook.worksheets.length) {
      sheetIndex = 0; // Eğer tek sayfa varsa
    }
    const worksheet = workbook.worksheets[sheetIndex];

    if (!worksheet) {
      return new NextResponse("Çalışma sayfası bulunamadı", { status: 500 });
    }

    // Firestore'da saklanan tüm hücre değerlerini Excel'e yazalım
    const values = data.values || {};
    Object.keys(values).forEach(cellRef => {
      worksheet.getCell(cellRef).value = asExcelValue(values[cellRef]);
    });

    // Generic digital forms keep their measurements in `readings`. Preserve
    // the original template as the first sheet and add a complete, auditable
    // data sheet so no on-screen value is lost during export.
    const readingRows = flattenReadings(data.readings);
    if (readingRows.length > 0) {
      const dataSheet = workbook.addWorksheet("Dijital Veriler");
      dataSheet.columns = [
        { header: "Saat / Alan", key: "hour", width: 18 },
        { header: "Değerler", key: "values", width: 100 },
      ];
      dataSheet.addRows(readingRows.map(([hour, ...values]) => ({ hour, values: values.join(" • ") })));
      dataSheet.getRow(1).font = { bold: true, color: { argb: "FFFFFFFF" } };
      dataSheet.getRow(1).fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF334155" } };
      dataSheet.views = [{ state: "frozen", ySplit: 1 }];
      dataSheet.pageSetup = { orientation: "landscape", fitToPage: true, fitToWidth: 1, fitToHeight: 0 };
    }

    workbook.calcProperties.fullCalcOnLoad = true;

    // Workbook'u buffer olarak yazalım
    const buffer = await workbook.xlsx.writeBuffer();

    // Dosya ismini temizleyelim
    const sanitizedFilename = data.formType.replace(/\s+/g, '_');
    return new NextResponse(buffer, {
      status: 200,
      headers: {
        'Content-Type': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
        'Content-Disposition': `attachment; filename="Dolu_${data.date}_${data.shift}_${sanitizedFilename}.xlsx"`,
      },
    });

  } catch (error: any) {
    console.error("Excel oluşturulurken hata:", error);
    return new NextResponse(`Excel oluşturma hatası: ${error.message}`, { status: 500 });
  }
}
