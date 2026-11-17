import type { OwnOvertimeRecord } from "./overtime-own";
import {
  overtimeMonthRange,
  ownOvertimeMonthlyView,
  overtimeDayName,
} from "./overtime-monthly-view";
import { overtimeMinutes } from "./overtime";

/** Export only the account-scoped records already returned by the personal API. */
export async function buildPersonalOvertimeWorkbook(
  records: OwnOvertimeRecord[],
  month: string,
) {
  overtimeMonthRange(month);
  const view = ownOvertimeMonthlyView(records, month);
  if (view.invalidCount)
    throw new Error(
      "Saatleri hatalı kayıtlar kontrol edilmeden Excel oluşturulamaz.",
    );
  if (!view.entries.length)
    throw new Error("Bu ay için indirilecek mesai yok.");
  const ExcelJS = await import("exceljs"),
    workbook = new ExcelJS.Workbook();
  workbook.creator = "MEDEF";
  for (const [kind, title] of [
    ["weekday", "Hafta İçi"],
    ["weekend", "Hafta Sonu"],
  ] as const) {
    const entries = view.entries.filter((entry) => entry.dayType === kind);
    const sheet = workbook.addWorksheet(title, {
      views: [{ state: "frozen", ySplit: 7, showGridLines: false }],
    });
    sheet.columns = [
      24, 13, 13, 11, 13, 11, 12, 13, 18, 22, 22, 22, 22, 50, 40, 40,
    ].map((width) => ({ width }));
    sheet.getCell("A2").value = `Mesailerim · ${month} · ${title}`;
    sheet.getCell("A2").font = { name: "Arial", size: 14, bold: true };
    sheet.getCell("A3").value =
      kind === "weekend" ? "Cumartesi ve Pazar" : "Pazartesi–Cuma";
    for (const [index, [status, label]] of (
      [
        ["approved", "Onaylı Süre"],
        ["pending", "Bekleyen Süre"],
        ["rejected", "Reddedilen Süre"],
      ] as const
    ).entries()) {
      const row = sheet.getRow(index + 4);
      row.getCell(1).value = label;
      row.getCell(2).value = view.byDay[kind][status] / 1440;
      row.getCell(2).numFmt = "[h]:mm";
    }
    const headers = [
      "Personel",
      "Tarih",
      "Gün",
      "Başlangıç",
      "Bitiş Tarihi",
      "Bitiş",
      "Mola (dk)",
      "Fazla Mesai",
      "Durum",
      "Hat/Departman",
      "Kısım",
      "Görev",
      "Talep No",
      "Açıklama",
      "Personel Notu",
      "Onaycı Notu",
    ];
    sheet.getRow(7).values = headers;
    sheet.getRow(7).eachCell((cell) => {
      cell.font = {
        name: "Arial",
        size: 10,
        bold: true,
        color: { argb: "FFFFFFFF" },
      };
      cell.fill = {
        type: "pattern",
        pattern: "solid",
        fgColor: { argb: "FF1E293B" },
      };
      cell.alignment = { horizontal: "center", vertical: "middle" };
    });
    const time = (value: string) => {
      const [h, m] = value.split(":").map(Number);
      return (h * 60 + m) / 1440;
    };
    for (const { number, department, reason, row } of entries) {
      const line = sheet.addRow([
        row.name,
        new Date(`${row.date}T00:00:00Z`),
        overtimeDayName(row.date),
        time(row.start),
        new Date(`${row.endDate}T00:00:00Z`),
        time(row.end),
        row.breakMinutes,
        overtimeMinutes(row) / 1440,
        row.decision === "approved"
          ? "Onaylandı"
          : row.decision === "rejected"
            ? "Reddedildi"
            : "Onay Bekliyor",
        department,
        row.section || '',
        row.job || '',
        number,
        reason || "",
        row.note || "",
        row.decisionNote || "",
      ]);
      line.height = 20;
      line.eachCell((cell) => {
        cell.font = { name: "Arial", size: 10 };
        cell.alignment = { vertical: "middle", wrapText: false };
      });
      for (const column of [2, 5]) line.getCell(column).numFmt = "dd.mm.yyyy";
      for (const column of [4, 6]) line.getCell(column).numFmt = "hh:mm";
      line.getCell(8).numFmt = "[h]:mm";
      line.getCell(7).numFmt = "0";
    }
    sheet.autoFilter = {
      from: { row: 7, column: 1 },
      to: { row: Math.max(7, sheet.rowCount), column: headers.length },
    };
    sheet.getRow(7).height = 24;
  }
  return workbook;
}
