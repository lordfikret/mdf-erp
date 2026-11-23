import { useEffect, useState } from 'react';
import { collection, onSnapshot, orderBy, query, where } from 'firebase/firestore';
import { db } from '@/lib/firebase/config';
import { dateReadBounds } from '@/lib/scoped-reader';
import type { GkkItem } from '@/lib/data';

const emptyItems: GkkItem[] = [];

export function useGkkTrackingRecords(userId: string | undefined, range: { from: Date; to?: Date }) {
  const { from, to } = dateReadBounds(range)!;
  const [attempt, setAttempt] = useState(0);
  const key = userId ? JSON.stringify([userId, from, to, attempt]) : null;
  const [result, setResult] = useState<{ key: string; items: GkkItem[]; failed: boolean }>();

  useEffect(() => {
    if (!key) return;
    let active = true;
    const records = query(
      collection(db, 'gkkItems'),
      where('acceptanceDate', '>=', from),
      where('acceptanceDate', '<=', to),
      orderBy('acceptanceDate', 'desc'),
    );
    const unsubscribe = onSnapshot(records, snapshot => {
      if (active) setResult({ key, items: snapshot.docs.map(doc => ({ ...doc.data(), id: doc.id } as GkkItem)), failed: false });
    }, () => {
      if (active) setResult({ key, items: emptyItems, failed: true });
    });
    return () => {
      active = false;
      unsubscribe();
    };
  }, [from, to, key]);

  const current = result?.key === key ? result : undefined;
  return {
    items: current?.items ?? emptyItems,
    loading: !!key && !current,
    failed: current?.failed ?? false,
    retry: () => setAttempt(previous => previous + 1),
  };
}
