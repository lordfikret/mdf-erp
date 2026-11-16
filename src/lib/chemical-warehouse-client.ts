import { collection, doc, getDocs, limit, orderBy, query, runTransaction, startAfter, where, type QueryConstraint, type QueryDocumentSnapshot } from 'firebase/firestore';
import { db } from './firebase/config';
import type { ChemicalLog } from './data';
import { applyChemicalChange, chemicalFingerprint, chemicalRange, type ChemicalStock, validateChemicalLog } from './chemical-stock';

// Full date-range reads happen only after an explicit export/print request.
export async function chemicalHistoryForReport(from: Date, to: Date) {
  const bounds = chemicalRange(from, to), result: ChemicalLog[] = [];
  let cursor: QueryDocumentSnapshot | undefined;
  while (true) {
    const constraints: QueryConstraint[] = [where('timestamp', '>=', bounds.from), where('timestamp', '<', bounds.until), orderBy('timestamp', 'desc')];
    if (cursor) constraints.push(startAfter(cursor));
    const snap = await getDocs(query(collection(db, 'chemicalLogs'), ...constraints, limit(250)));
    result.push(...snap.docs.map(d => ({ ...d.data(), id: d.id } as ChemicalLog)));
    if (result.length > 10000) throw new Error('Rapor için tarih aralığını daraltın. Eksik rapor oluşturulmadı.');
    if (snap.size < 250) return result;
    cursor = snap.docs[snap.docs.length - 1];
  }
}

export type ChemicalMutation = {
  operationId: string;
  kind: 'create' | 'update' | 'delete';
  logId?: string;
  expected?: ChemicalLog;
  data?: Pick<ChemicalLog, 'warehouseId' | 'productName' | 'type' | 'quantity'>;
};
export async function mutateChemicalWarehouse(command: ChemicalMutation, actor: { id: string; name: string }) {
  if (!actor?.id || !actor.name || !/^[\w-]{16,80}$/.test(command.operationId)) throw new Error('Depo işlemi veya oturum geçersiz.');
  if (command.kind !== 'create' && (!command.expected || command.expected.id !== command.logId)) throw new Error('Düzenleme öncesi güncel depo hareketini seçin.');
  const logRef = command.kind === 'create' ? doc(collection(db, 'chemicalLogs'), command.operationId) : doc(db, 'chemicalLogs', command.logId!);
  const summaryRef = doc(db, 'chemicalStock', 'current');
  const receiptRef = doc(db, 'chemicalOperations', command.operationId);
  const requestKey = JSON.stringify([actor.id, command.kind, logRef.id, command.data || null, command.expected ? chemicalFingerprint(command.expected) : null]);
  await runTransaction(db, async tx => {
    const [summary, existing, receipt] = await Promise.all([tx.get(summaryRef), tx.get(logRef), tx.get(receiptRef)]);
    if (receipt.exists()) {
      if (receipt.data().requestKey !== requestKey) throw new Error('İşlem kimliği başka bir kayıt için kullanılmış.');
      return; // Retried after a successful commit: do not apply the delta twice.
    }
    if (!summary.exists()) throw new Error('Depo stok bakiyesi henüz kurulmadı. Yönetici başlangıç doğrulamasını tamamlamalı.');
    let before: ChemicalLog | null = null;
    if (command.kind === 'create') {
      if (existing.exists()) throw new Error('Bu depo hareketi zaten kayıtlı.');
    } else {
      if (!existing.exists()) throw new Error('Depo hareketi artık mevcut değil. Listeyi yenileyin.');
      before = { ...existing.data(), id: existing.id } as ChemicalLog;
      if (chemicalFingerprint(before) !== chemicalFingerprint(command.expected!)) throw new Error('Bu hareket başka bir kullanıcı tarafından değiştirildi. Listeyi yenileyip tekrar deneyin.');
    }
    const now = new Date();
    const after: ChemicalLog | null = command.kind === 'delete' ? null : {
      warehouseId: command.data!.warehouseId, productName: command.data!.productName,
      quantity: command.data!.quantity, type: command.data!.type, id: logRef.id,
      timestamp: before?.timestamp || now.toISOString(), userName: before?.userName || actor.name,
    };
    if (after) validateChemicalLog(after);
    const stock = applyChemicalChange(summary.data() as ChemicalStock, before, after, now);
    tx.set(summaryRef, stock);
    if (after) { const { id, ...data } = after; tx.set(logRef, data); }
    else tx.delete(logRef);
    tx.set(receiptRef, { requestKey, logId: logRef.id, kind: command.kind, actorId: actor.id, timestamp: now.toISOString() });
  });
}
