"use client";

import * as React from 'react';
import { collection, doc, limit, onSnapshot, orderBy, query, startAfter, where, type QueryConstraint, type QueryDocumentSnapshot } from 'firebase/firestore';
import type { DateRange } from 'react-day-picker';
import { db } from '@/lib/firebase/config';
import type { ChemicalLog } from '@/lib/data';
import { assertChemicalStock, chemicalRange, type ChemicalStock } from '@/lib/chemical-stock';

export function useChemicalWarehouse(range?: DateRange) {
  const [stock, setStock] = React.useState<ChemicalStock | null>(null);
  const [logs, setLogs] = React.useState<ChemicalLog[]>([]);
  const [stockLoading, setStockLoading] = React.useState(true);
  const [historyLoading, setHistoryLoading] = React.useState(true);
  const [stockError, setStockError] = React.useState('');
  const [historyError, setHistoryError] = React.useState('');
  const [page, setPage] = React.useState(0);
  const [hasMore, setHasMore] = React.useState(false);
  const cursors = React.useRef<QueryDocumentSnapshot[]>([]);
  const from = range?.from?.getTime(), to = range?.to?.getTime();
  const [retry, setRetry] = React.useState(0);
  React.useEffect(() => {
    setStockLoading(true); setStockError('');
    return onSnapshot(doc(db, 'chemicalStock', 'current'), snap => {
      try {
        if (!snap.exists()) throw new Error('Depo stok başlangıç kurulumu henüz tamamlanmadı.');
        const value = snap.data() as ChemicalStock; assertChemicalStock(value);
        setStock(value); setStockError('');
      } catch (e) { setStock(null); setStockError((e as Error).message); }
      setStockLoading(false);
    }, () => { setStock(null); setStockLoading(false); setStockError('Depo stok bilgisi alınamadı.'); });
  }, [retry]);
  const rangeKey = `${from ?? ''}/${to ?? ''}`;
  const [activeRange, setActiveRange] = React.useState(rangeKey);
  React.useEffect(() => { cursors.current = []; setPage(0); setActiveRange(rangeKey); }, [rangeKey]);
  React.useEffect(() => {
    if (activeRange !== rangeKey) return;
    setHistoryLoading(true); setHistoryError(''); setLogs([]); setHasMore(false);
    const constraints: QueryConstraint[] = [];
    // Do not query old history while only the start of the range has been picked.
    if (from !== undefined && to === undefined) { setHistoryLoading(false); return; }
    try {
      if (from !== undefined && to !== undefined) {
        const bounds = chemicalRange(new Date(from), new Date(to));
        constraints.push(where('timestamp', '>=', bounds.from), where('timestamp', '<', bounds.until));
      }
      // Snapshot cursors include Firestore's implicit document-id tie breaker.
      constraints.push(orderBy('timestamp', 'desc'));
      if (page > 0) {
        const cursor = cursors.current[page - 1];
        if (!cursor) { setPage(0); return; }
        constraints.push(startAfter(cursor));
      }
      // Twenty rows plus one look-ahead; never download all of a large date range.
      constraints.push(limit(21));
      return onSnapshot(query(collection(db, 'chemicalLogs'), ...constraints), snap => {
        const rows = snap.docs.slice(0, 20);
        cursors.current[page] = rows[rows.length - 1];
        setLogs(rows.map(d => ({ ...d.data(), id: d.id } as ChemicalLog)));
        setHasMore(snap.size > 20); setHistoryLoading(false);
      }, () => { setHistoryError('Depo hareketleri alınamadı. Yenileyip tekrar deneyin.'); setHistoryLoading(false); });
    } catch (error) { setHistoryError((error as Error).message); setHistoryLoading(false); }
  }, [from, to, page, activeRange, rangeKey, retry]);
  return {
    stock, logs: activeRange === rangeKey ? logs : [], loading: stockLoading,
    historyLoading: activeRange !== rangeKey || historyLoading, error: stockError || historyError,
    page: activeRange === rangeKey ? page : 0, hasMore,
    next: () => { if (!historyLoading && hasMore) setPage(p => p + 1); },
    previous: () => { if (!historyLoading) setPage(p => Math.max(0, p - 1)); },
    refresh: () => { cursors.current = []; setPage(0); setRetry(n => n + 1); },
  };
}
