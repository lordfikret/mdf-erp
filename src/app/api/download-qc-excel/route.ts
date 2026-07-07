import { NextResponse } from 'next/server';
import { db } from "@/lib/firebase/config";
import { doc, getDoc } from "firebase/firestore";
import path from 'path';
import fs from 'fs';
import ExcelJS from 'exceljs';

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
    
    // Resolve the path relative to the process root
    const workspaceRoot = process.cwd();
    
    const resolveTemplatePath = (wsRoot: string, filename: string): string | null => {
      const dirPath = path.join(wsRoot, "Kalite Kontrol Formları");
      if (!fs.existsSync(dirPath)) return null;

      const directPath = path.join(dirPath, filename);
      if (fs.existsSync(directPath)) return directPath;

      const files = fs.readdirSync(dirPath);
      const matchedFile = files.find(f => f.startsWith(filename) && !f.startsWith('~$'));
      if (matchedFile) return path.join(dirPath, matchedFile);

      const normalizedSearch = filename.trim().toLowerCase();
      const matchedFileNormalized = files.find(f => 
        f.toLowerCase().startsWith(normalizedSearch) && !f.startsWith('~$')
      );
      if (matchedFileNormalized) return path.join(dirPath, matchedFileNormalized);

      return null;
    };

    const templatePath = resolveTemplatePath(workspaceRoot, data.formType);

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
      const val = values[cellRef];
      let cellValue = val;
      
      // Eğer değer sayısal bir metin ise sayıya çevirerek yazalım (Excel formüllerinin çalışması için)
      if (typeof val === 'string' && val.trim() !== '') {
        // Eğer sayı formatındaysa (örn "0,12" veya "5")
        const normalizedVal = val.replace(',', '.');
        const num = Number(normalizedVal);
        if (!isNaN(num)) {
          cellValue = num;
        }
      }
      
      worksheet.getCell(cellRef).value = cellValue === undefined ? null : cellValue;
    });

    // Workbook'u buffer olarak yazalım
    const buffer = await workbook.xlsx.writeBuffer();

    // Dosya ismini temizleyelim
    const sanitizedFilename = data.formType.replace(/\s+/g, '_');
    return new NextResponse(buffer, {
      status: 200,
      headers: {
        'Content-Type': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
        'Content-Disposition': `attachment; filename="Dolu_${data.date}_${data.shift}_${sanitizedFilename}"`,
      },
    });

  } catch (error: any) {
    console.error("Excel oluşturulurken hata:", error);
    return new NextResponse(`Excel oluşturma hatası: ${error.message}`, { status: 500 });
  }
}
