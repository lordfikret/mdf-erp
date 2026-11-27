import { collection, documentId, getDocsFromServer, limit, orderBy, query, startAfter, type QueryDocumentSnapshot } from 'firebase/firestore';
import { db } from './firebase/config';
import type { QuarantineHistoryEntry, QuarantineItem } from './data';
import { quarantineEntryDay } from './quarantine-entry-date';
import { quarantineHistory } from './quarantine-history';

export type QuarantineHistoryRange = { from: string; to: string };
export type ArchivedQuarantineItem = Pick<QuarantineItem, 'id' | 'quarantineCode' | 'productType' | 'lotNumber'> & { history: QuarantineHistoryEntry[] };

export function validQuarantineHistoryRange({ from, to }: QuarantineHistoryRange) {
  const validDay = (day: string) => /^\d{4}-\d{2}-\d{2}$/.test(day) &&
    Number.isFinite(Date.parse(day)) && new Date(day).toISOString().slice(0, 10) === day;
  return validDay(from) && validDay(to) && from <= to;
}

export function quarantineEventsInRange(history: QuarantineHistoryEntry[], { from, to }: QuarantineHistoryRange) {
  return history.filter(entry => {
    const day = quarantineEntryDay(entry.timestamp);
    return day >= from && day <= to;
  });
}

export async function loadQuarantineHistoryRange(range: QuarantineHistoryRange, signal: AbortSignal) {
  if (!validQuarantineHistoryRange(range)) throw new Error('Geçerli bir tarih aralığı seçin.');
  const items: ArchivedQuarantineItem[] = [];
  const parent = collection(db, 'quarantineItems');
  const pageSize = 150;
  let cursor: QueryDocumentSnapshot | undefined;
  // Operation dates are stored inside each product's history. The product's own
  // date can be edited, so it cannot be used as a cutoff for historical events.
  for (;;) {
    signal.throwIfAborted();
    const page = await getDocsFromServer(query(parent, orderBy(documentId()), ...(cursor ? [startAfter(cursor)] : []), limit(pageSize)));
    signal.throwIfAborted();
    for (const doc of page.docs) {
      const item = { ...doc.data(), id: doc.id } as QuarantineItem;
      const history = quarantineEventsInRange(quarantineHistory(item), range);
      if (history.length) items.push({ id: item.id, quarantineCode: item.quarantineCode, productType: item.productType, lotNumber: item.lotNumber, history });
    }
    if (page.size < pageSize) return items;
    cursor = page.docs.at(-1);
  }
}
