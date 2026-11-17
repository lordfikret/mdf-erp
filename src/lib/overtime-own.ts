import { validOvertimeDate, type OvertimeRecord } from "./overtime";

export function ownOvertimeRecords(
  records: OvertimeRecord[],
  personIds: Set<string>,
  from: string,
  to: string,
) {
  return records
    .filter((record) => !record.deleted)
    .flatMap((record) => {
      const rows = record.rows.filter(
        (row) =>
          personIds.has(row.personId) && row.date >= from && row.date <= to,
      );
      if (!rows.length) return [];
      // Never include a mixed request's other personnel, audit trail or extra fields.
      return [
        {
          id: record.id,
          number: record.number,
          department: record.department,
          reason: record.reason,
          startDate: rows.map((r) => r.date).sort()[0],
          endDate: rows
            .map((r) => r.endDate)
            .sort()
            .at(-1)!,
          rows: rows.map((row) => ({
            id: row.id,
            personId: row.personId,
            name: row.name,
            department: row.department,
            section: row.section || '',
            ...(row.regularMinutes !== undefined ? { regularMinutes: row.regularMinutes } : {}),
            job: row.job || "",
            code: "",
            date: row.date,
            endDate: row.endDate,
            start: row.start,
            end: row.end,
            breakMinutes: row.breakMinutes,
            note: row.note,
            decision: row.decision,
            decisionNote: row.decisionNote,
            reviewedBy: row.reviewedBy,
            reviewedAt: row.reviewedAt,
            actualMinutes: row.actualMinutes,
          })),
        },
      ];
    });
}
export function validateOwnOvertimeRange(from: string, to: string) {
  if (
    !validOvertimeDate(from) ||
    !validOvertimeDate(to) ||
    from > to ||
    Date.parse(to) - Date.parse(from) > 92 * 86400000
  )
    throw new Error("En fazla 93 günlük geçerli bir tarih aralığı seçin.");
}
export type OwnOvertimeRecord = ReturnType<typeof ownOvertimeRecords>[number];
