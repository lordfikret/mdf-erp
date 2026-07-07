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
    const templatePath = path.join(workspaceRoot, "Kalite Kontrol Formları", "FR-URT-FFD-02  0,223 REM Kapsül Çakma ve Perçinleme Kalite Kontrol Formu.xlsx");

    if (!fs.existsSync(templatePath)) {
       console.error("Şablon dosyası bulunamadı:", templatePath);
       return new NextResponse("Excel şablon dosyası bulunamadı", { status: 500 });
    }

    const workbook = new ExcelJS.Workbook();
    await workbook.xlsx.readFile(templatePath);

    // Vardiyaya göre uygun sayfayı seçelim
    const sheetName = data.shift === 'Gece' ? 'Kapsül Çakma 20.3-7.30' : 'Kapsül Çakma 8-20';
    const worksheet = workbook.getWorksheet(sheetName);

    if (!worksheet) {
      return new NextResponse(`Çalışma sayfası bulunamadı: ${sheetName}`, { status: 500 });
    }

    // Üst bilgileri (Metadata) yazalım
    // C5: İş Emri No, C6: Makine Hattı, C7: Ürün tanımı, C8: Markalama, X7: Date
    worksheet.getCell('C5').value = data.workOrderNo || '';
    worksheet.getCell('C6').value = data.machineName || '';
    worksheet.getCell('C7').value = data.productName || '';
    worksheet.getCell('C8').value = data.headStamp || '';
    worksheet.getCell('X7').value = data.date || '';

    // Ölçümleri yazalım
    const readings = data.readings || {};

    // A kolonundaki saatleri tarayarak verileri yerleştirelim
    for (let rowNum = 12; rowNum <= 50; rowNum++) {
      const timeCell = worksheet.getCell(`A${rowNum}`);
      if (!timeCell || timeCell.value === null || timeCell.value === undefined) continue;

      let cellTimeStr = '';
      if (typeof timeCell.value === 'object' && timeCell.value !== null) {
         if (timeCell.value instanceof Date) {
            cellTimeStr = timeCell.value.toTimeString().substring(0, 5);
         }
      } else {
         cellTimeStr = String(timeCell.value).trim();
      }

      // Eğer hücre değeri gün kesri ise (sayısal, örn 0.3333333333333333)
      if (typeof timeCell.value === 'number') {
         const totalMinutes = Math.round(timeCell.value * 24 * 60);
         const hrs = Math.floor(totalMinutes / 60) % 24;
         const mins = totalMinutes % 60;
         cellTimeStr = `${hrs.toString().padStart(2, '0')}:${mins.toString().padStart(2, '0')}`;
      }

      if (!cellTimeStr) continue;

      const normalizedCellTime = cellTimeStr.padStart(5, '0'); // örn "08:00"
      
      // Saat eşleşmesini bulalım
      const matchedKey = Object.keys(readings).find(k => k.padStart(5, '0') === normalizedCellTime);

      if (matchedKey) {
        const reading = readings[matchedKey];
        worksheet.getCell(`B${rowNum}`).value = reading.caseFollowNo || '';
        worksheet.getCell(`C${rowNum}`).value = reading.operator || '';
        
        // Go/NoGo kontrolleri
        if (reading.caseGaugeGo) worksheet.getCell(`D${rowNum}`).value = '✔';
        else worksheet.getCell(`D${rowNum}`).value = '';

        if (reading.caseGaugeNoGo) worksheet.getCell(`E${rowNum}`).value = '✔';
        else worksheet.getCell(`E${rowNum}`).value = '';

        if (reading.primerGaugeGo) worksheet.getCell(`F${rowNum}`).value = '✔';
        else worksheet.getCell(`F${rowNum}`).value = '';

        if (reading.primerGaugeNoGo) worksheet.getCell(`G${rowNum}`).value = '✔';
        else worksheet.getCell(`G${rowNum}`).value = '';

        // Kapsül Derinlikleri (12 adet)
        if (Array.isArray(reading.depths)) {
          for (let i = 0; i < 12; i++) {
            const colLetter = String.fromCharCode(72 + i); // H is 72
            const val = reading.depths[i];
            
            // Sayısal değer olarak yazalım
            if (val !== undefined && val !== null && val !== '') {
              // Virgülü noktaya çevirip float yapalım
              const parsedVal = typeof val === 'string' ? parseFloat(val.replace(',', '.')) : Number(val);
              worksheet.getCell(`${colLetter}${rowNum}`).value = isNaN(parsedVal) ? '' : parsedVal;
            } else {
              worksheet.getCell(`${colLetter}${rowNum}`).value = '';
            }
          }
        }

        // Kamera ve Göz kontrolleri
        if (reading.cameraControl) worksheet.getCell(`T${rowNum}`).value = '✔';
        else worksheet.getCell(`T${rowNum}`).value = '';

        if (reading.visualControl) worksheet.getCell(`U${rowNum}`).value = '✔';
        else worksheet.getCell(`U${rowNum}`).value = '';

        worksheet.getCell(`V${rowNum}`).value = reading.notes || '';
      }
    }

    // Workbook'u buffer olarak yazalım
    const buffer = await workbook.xlsx.writeBuffer();

    return new NextResponse(buffer, {
      status: 200,
      headers: {
        'Content-Type': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
        'Content-Disposition': `attachment; filename="FR-URT-FFD-02_${data.date}_${data.shift}.xlsx"`,
      },
    });

  } catch (error: any) {
    console.error("Excel oluşturulurken hata:", error);
    return new NextResponse(`Excel oluşturma hatası: ${error.message}`, { status: 500 });
  }
}
