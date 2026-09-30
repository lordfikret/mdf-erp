import { NextResponse } from 'next/server';
import ExcelJS from 'exceljs';
import path from 'path';
import fs from 'fs';
import { collection, addDoc, getDocs, query, deleteDoc, doc } from 'firebase/firestore';
import { db } from '@/lib/firebase/config';

const EXCEL_FILE_PATH = path.join(process.cwd(), 'Quality Control Form.xlsx');

function getCellStr(cell: any): string {
  let v = cell.value;
  if (v && typeof v === 'object' && (v as any).richText) {
    v = (v as any).richText.map((rt: any) => rt.text).join('');
  }
  return String(v || '').replace(/\r?\n|\r/g, ' ').trim();
}

function shouldSkipRow(name: string): boolean {
  const lower = name.toLowerCase();
  return (
    lower.includes('visual control') ||
    lower.includes('görsel kontrol') ||
    lower.includes('kontrol eden') ||
    lower.includes('kontrol noktaları') ||
    lower.includes('açıklama') ||
    lower.includes('değerlendirme') ||
    lower.includes('not-') ||
    lower.includes('sr.n.') ||
    lower === ''
  );
}

function isGrainHeader(row: any, worksheetName: string): string | null {
  // Tüm hücrelerin metnini birleştir
  const texts: string[] = [];
  row.eachCell((cell: any) => {
    const v = getCellStr(cell);
    if (v) texts.push(v);
  });
  const fullText = texts.join(' ');

  // Grain / Dimensional başlığı mı kontrol et
  if (fullText.toLowerCase().includes('grain') && fullText.toLowerCase().includes('dimensional')) {
    // "124 GRAIN Dimensional Controls..." → "124 GRAIN"
    const match = fullText.match(/(\d+[\s\w-]*GRAIN)/i);
    if (match) return match[1].trim();
  }
  return null;
}

function isSectionHeaderRow(row: any): boolean {
  const c1 = getCellStr(row.getCell(1)).toLowerCase();
  return c1 === 'kontrol noktaları';
}

export async function GET() {
  return NextResponse.json(
    { error: 'Şablon sıfırlama işlemi tarayıcıdan çalıştırılamaz.' },
    { status: 405, headers: { Allow: 'POST' } },
  );
}

export async function POST() {
  if (process.env.ALLOW_QC_TEMPLATE_SEED !== 'true') {
    return NextResponse.json(
      { error: 'Şablon sıfırlama işlemi kapalı. Yalnızca kontrollü bakım sırasında etkinleştirilebilir.' },
      { status: 403 },
    );
  }

  try {
    if (!fs.existsSync(EXCEL_FILE_PATH)) {
      return NextResponse.json({ error: 'Quality Control Form.xlsx bulunamadı.' }, { status: 404 });
    }

    const workbook = new ExcelJS.Workbook();
    await workbook.xlsx.readFile(EXCEL_FILE_PATH);

    const targetSheets = [
      'FMJ PRES', 'Lead Core', 'KOVAN PRES', 'TIRNAK AÇMA', 'KAPSÜL ÇAKMA',
      'OTO DOLUM', 'MEK DOLUM', '5.56mm KÇ', '5.56mm DOLUM',
      'ÖRS 9 mm', 'CUP 9 mm', 'ÖRS 5,56 mm', 'CUP 5,56 mm',
      'CUP 7,62 mm', 'ÖRS 7,62 mm', 'Paketleme'
    ];

    const allTemplates: any[] = [];

    for (const sheetName of targetSheets) {
      const ws = workbook.getWorksheet(sheetName);
      if (!ws) continue;

      // 1. Başlık satır yapısını bul
      let hasHatCol = false;
      let tolColIdx = 4;
      let eqColIdx = 5;
      let hourStartCol = 6;

      // Başlık satırlarını tespit et (Kontrol Noktaları yazanı bul)
      let firstHeaderRow = -1;
      for (let r = 1; r <= 10; r++) {
        const c1 = getCellStr(ws.getRow(r).getCell(1)).toLowerCase();
        if (c1.includes('kontrol noktaları') || c1.includes('kontrol nokta')) {
          firstHeaderRow = r;
          break;
        }
      }

      if (firstHeaderRow === -1) {
        // Bazı sayfalarda (Paketleme gibi) farklı yapı olabilir
        firstHeaderRow = 6; // varsayılan
      }

      // Hat kolonu var mı?
      const hRow = ws.getRow(firstHeaderRow);
      hRow.eachCell((cell: any, colNumber: number) => {
        const val = getCellStr(cell).toLowerCase();
        if (val === 'hat') hasHatCol = true;
        if (val.includes('tolerans')) tolColIdx = colNumber;
        if (val.includes('ekipman') || val.includes('ölçüm ekipman')) eqColIdx = colNumber;
        if (val.includes('saat') && colNumber < hourStartCol) hourStartCol = colNumber;
      });

      // 2. Kontrol saatlerini bul (ilk başlık satırının bir altından)
      const hourRow = ws.getRow(firstHeaderRow + 1);
      const controlHours: string[] = [];
      const seenHours = new Set<string>();
      
      hourRow.eachCell((cell: any, colNumber: number) => {
        if (colNumber >= hourStartCol) {
          let val = cell.value;
          if (val instanceof Date) {
            const h = String(val.getUTCHours()).padStart(2, '0');
            const m = String(val.getUTCMinutes()).padStart(2, '0');
            const timeStr = `${h}:${m}`;
            if (!seenHours.has(timeStr)) {
              seenHours.add(timeStr);
              controlHours.push(timeStr);
            }
          }
        }
      });

      if (controlHours.length === 0) {
        controlHours.push('09:30', '11:30', '14:00', '15:30');
      }

      // 3. Satır satır tarayarak bölümleri ve parametreleri bul
      let currentGrain = sheetName;
      let currentParams: any[] = [];
      let paramOrder = 0;

      // Grain başlığı ilk header satırından ÖNCE olabilir (örn: satır 6'da "124 GRAIN...")
      // Bu yüzden taramayı header'dan 2 satır önce başlatıyoruz
      const scanStartRow = Math.max(1, firstHeaderRow - 2);

      for (let r = scanStartRow; r <= ws.rowCount; r++) {
        const row = ws.getRow(r);
        const c1Raw = getCellStr(row.getCell(1));
        const c2Raw = getCellStr(row.getCell(2));

        // Grain başlığı kontrolü
        const grainHeader = isGrainHeader(row, sheetName);
        if (grainHeader) {
          // Önceki bloğu kaydet
          if (currentParams.length > 0) {
            allTemplates.push({
              name: `${sheetName} - ${currentGrain}`,
              process: sheetName,
              controlHours: [...controlHours],
              parameters: [...currentParams]
            });
            currentParams = [];
            paramOrder = 0;
          }
          currentGrain = grainHeader;
          continue;
        }

        // Bölüm başlığı satırı (Kontrol Noktaları) ise yeni bölüm olabilir
        if (isSectionHeaderRow(row)) {
          // Kontrol Noktaları satırının yanındaki hücrelerde grain adı olabilir
          const allCells: string[] = [];
          row.eachCell((cell: any) => allCells.push(getCellStr(cell)));
          const fullRow = allCells.join(' ');
          const grainMatch = fullRow.match(/(\d+[\s\w-]*GRAIN)/i);
          if (grainMatch) {
            if (currentParams.length > 0) {
              allTemplates.push({
                name: `${sheetName} - ${currentGrain}`,
                process: sheetName,
                controlHours: [...controlHours],
                parameters: [...currentParams]
              });
              currentParams = [];
              paramOrder = 0;
            }
            currentGrain = grainMatch[1].trim();
          }
          continue;
        }

        // Boş parametre adı → atla
        if (!c1Raw) continue;

        // Filtrelenmesi gereken satır mı?
        if (shouldSkipRow(c1Raw)) continue;

        // Parametre ekle
        const machineNo = c2Raw || '1';
        let hatNo = '';
        let tolerance = '';
        let equipment = '';

        if (hasHatCol) {
          hatNo = getCellStr(row.getCell(3));
          tolerance = getCellStr(row.getCell(tolColIdx));
          equipment = getCellStr(row.getCell(eqColIdx));
        } else {
          tolerance = getCellStr(row.getCell(tolColIdx));
          equipment = getCellStr(row.getCell(eqColIdx));
        }

        paramOrder++;
        currentParams.push({
          id: `p_${paramOrder}`,
          name: c1Raw,
          machineNo,
          hatNo: hatNo || '',
          tolerance,
          equipment: equipment || ''
        });
      }

      // Son bloğu kaydet
      if (currentParams.length > 0) {
        allTemplates.push({
          name: `${sheetName} - ${currentGrain}`,
          process: sheetName,
          controlHours: [...controlHours],
          parameters: [...currentParams]
        });
      }
    }

    // Şablon isimlerini temizle ve 2'den az parametreli olanları filtrele
    const cleanTemplates = allTemplates
      .filter(t => t.parameters.length >= 2)
      .map(t => {
        if (t.name === `${t.process} - ${t.process}`) {
          t.name = t.process;
        }
        return t;
      });

    // Firestore'a yaz
    const oldSnap = await getDocs(query(collection(db, 'qualityControlTemplates')));
    for (const d of oldSnap.docs) {
      await deleteDoc(doc(db, 'qualityControlTemplates', d.id));
    }

    const insertedNames: string[] = [];
    for (const tpl of cleanTemplates) {
      await addDoc(collection(db, 'qualityControlTemplates'), {
        ...tpl,
        createdAt: new Date().toISOString()
      });
      insertedNames.push(`${tpl.name} (${tpl.parameters.length} parametre)`);
    }

    return NextResponse.json({
      success: true,
      count: allTemplates.length,
      templates: insertedNames
    });

  } catch (error: any) {
    console.error('Seed API Hatası:', error);
    return NextResponse.json({ error: error.message, stack: error.stack }, { status: 500 });
  }
}
