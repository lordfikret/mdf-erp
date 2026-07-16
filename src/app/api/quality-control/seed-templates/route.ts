import { NextResponse } from 'next/server';
import ExcelJS from 'exceljs';
import path from 'path';
import fs from 'fs';
import { collection, addDoc, getDocs, query, deleteDoc, doc } from 'firebase/firestore';
import { db } from '@/lib/firebase/config';

const EXCEL_FILE_PATH = path.join(process.cwd(), 'Quality Control Form.xlsx');

export async function GET(request: Request) {
  try {
    if (!fs.existsSync(EXCEL_FILE_PATH)) {
      return NextResponse.json({ error: 'Quality Control Form.xlsx bulunamadı.' }, { status: 404 });
    }

    const workbook = new ExcelJS.Workbook();
    await workbook.xlsx.readFile(EXCEL_FILE_PATH);

    // Kalite kontrol sayfaları
    const targetSheets = [
      'FMJ PRES', 'Lead Core', 'KOVAN PRES', 'TIRNAK AÇMA', 'KAPSÜL ÇAKMA', 
      'OTO DOLUM', 'MEK DOLUM', '5.56mm KÇ', '5.56mm DOLUM', 
      'ÖRS 9 mm', 'CUP 9 mm', 'ÖRS 5,56 mm', 'CUP 5,56 mm', 
      'CUP 7,62 mm', 'ÖRS 7,62 mm', 'Paketleme'
    ];

    const templatesToInsert: any[] = [];

    for (const sheetName of targetSheets) {
      const worksheet = workbook.getWorksheet(sheetName);
      if (!worksheet) continue;

      // 1. Dinamik olarak başlık sütun indekslerini bulalım
      const headerRow = worksheet.getRow(7);
      let hatColumnExists = false;
      let tolerancesColIndex = 4;
      let equipmentColIndex = 5;
      let hourColIndex = 6;

      headerRow.eachCell((cell, colNumber) => {
        const val = String(cell.value || '').toLowerCase();
        if (val.includes('hat')) {
          hatColumnExists = true;
        }
        if (val.includes('tolerans')) {
          tolerancesColIndex = colNumber;
        }
        if (val.includes('ekipman')) {
          equipmentColIndex = colNumber;
        }
        if (val.includes('saat')) {
          if (colNumber < hourColIndex) hourColIndex = colNumber;
        }
      });

      // 2. Kontrol saatlerini topla
      const hourRow = worksheet.getRow(8);
      const controlHours: string[] = [];
      const seenHours = new Set<string>();
      
      hourRow.eachCell((cell, colNumber) => {
        if (colNumber >= hourColIndex) {
          let val = cell.value;
          if (val) {
            let timeStr = '';
            if (val instanceof Date) {
              const hours = String(val.getUTCHours()).padStart(2, '0');
              const minutes = String(val.getUTCMinutes()).padStart(2, '0');
              timeStr = `${hours}:${minutes}`;
            } else {
              timeStr = String(val).trim();
            }
            if (timeStr && !seenHours.has(timeStr)) {
              seenHours.add(timeStr);
              controlHours.push(timeStr);
            }
          }
        }
      });

      // Eğer saat bulunamadıysa varsayılan saatleri ekle
      if (controlHours.length === 0) {
        controlHours.push("09:30", "11:30", "14:00", "15:30", "17:30");
      }

      // 3. Satır satır tarayarak şablon bloklarını ayıralım
      let currentTemplateName = `${sheetName} Formu`;
      let currentParameters: any[] = [];

      for (let rowNumber = 6; rowNumber <= worksheet.rowCount; rowNumber++) {
        const row = worksheet.getRow(rowNumber);
        
        // Hücre değerlerini birleştir
        const cellsValues: string[] = [];
        row.eachCell({ includeEmpty: true }, (c) => {
          let v = c.value;
          if (v && typeof v === 'object' && (v as any).richText) {
            v = (v as any).richText.map((rt: any) => rt.text).join('');
          }
          if (v) cellsValues.push(String(v).trim());
        });

        const rowText = cellsValues.join(' | ');

        // Eğer bu satır yeni bir Grain/Ürün başlığı ise, önceki şablonu kaydet ve yenisini başlat
        const isNewSection = rowText.toLowerCase().includes('grain') || 
                            rowText.toLowerCase().includes('kalibre') || 
                            rowText.toLowerCase().includes('dimension');
                            
        if (isNewSection && rowNumber >= 6) {
          // Önceki birikmiş parametreler varsa şablonu ekle
          if (currentParameters.length > 0) {
            templatesToInsert.push({
              name: currentTemplateName,
              process: sheetName,
              controlHours,
              parameters: [...currentParameters]
            });
            currentParameters = [];
          }

          // Yeni başlığı temizle
          const rawHeader = cellsValues[0] || cellsValues[4] || cellsValues[5] || "";
          // "124 GRAIN Dimensional Controls..." -> "124 GRAIN"
          const cleanHeader = rawHeader.split('Dimensional')[0].trim() || rawHeader;
          currentTemplateName = `${sheetName} - ${cleanHeader}`;
          continue;
        }

        // Eğer başlık satırları ise atla
        if (rowNumber < 10) continue;

        const paramName = String(row.getCell(1).value || '').trim();
        if (!paramName) continue;

        // Filtre kuralı: Visual/Görsel ve Açıklama/Yapay Zeka satırlarını atla
        const lowerParam = paramName.toLowerCase();
        if (
          lowerParam.includes('visual') ||
          lowerParam.includes('görsel') ||
          lowerParam.includes('kontrol eden') ||
          lowerParam.includes('kontrol noktaları') ||
          lowerParam.includes('açıklama') ||
          lowerParam.includes('değerlendirme')
        ) {
          continue;
        }

        // Parametre sütunlarını al
        const machineNo = String(row.getCell(2).value || '').trim();
        let hatNo = '';
        let tolerance = '';
        let equipment = '';

        if (hatColumnExists) {
          hatNo = String(row.getCell(3).value || '').trim();
          tolerance = String(row.getCell(tolerancesColIndex).value || '').trim();
          equipment = String(row.getCell(equipmentColIndex).value || '').trim();
        } else {
          tolerance = String(row.getCell(tolerancesColIndex).value || '').trim();
          equipment = String(row.getCell(equipmentColIndex).value || '').trim();
        }

        // Toleranstaki gereksiz alt satırları temizle
        tolerance = tolerance.replace(/\r?\n|\r/g, " ").trim();

        currentParameters.push({
          id: `param_${rowNumber}_${Math.random().toString(36).substr(2, 5)}`,
          name: paramName.replace(/\r?\n|\r/g, " ").trim(),
          machineNo: machineNo || "1",
          hatNo: hatNo || "",
          tolerance: tolerance,
          equipment: equipment || "Kumpas"
        });
      }

      // Döngü bittiğinde son şablonu da ekle
      if (currentParameters.length > 0) {
        templatesToInsert.push({
          name: currentTemplateName,
          process: sheetName,
          controlHours,
          parameters: currentParameters
        });
      }
    }

    // --- FIRESTORE'A YAZMA İŞLEMİ ---
    // Önce eski şablonları silelim (temiz bir seed olması için)
    const oldTemplatesSnap = await getDocs(query(collection(db, "qualityControlTemplates")));
    for (const oldDoc of oldTemplatesSnap.docs) {
      await deleteDoc(doc(db, "qualityControlTemplates", oldDoc.id));
    }

    // Yeni şablonları ekleyelim
    const insertedNames: string[] = [];
    for (const tpl of templatesToInsert) {
      await addDoc(collection(db, "qualityControlTemplates"), {
        ...tpl,
        createdAt: new Date().toISOString()
      });
      insertedNames.push(tpl.name);
    }

    return NextResponse.json({
      success: true,
      message: `${insertedNames.length} adet kalite kontrol şablonu başarıyla Firestore'a kaydedildi.`,
      templates: insertedNames
    });

  } catch (error: any) {
    console.error("Seed API Hatası:", error);
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}
