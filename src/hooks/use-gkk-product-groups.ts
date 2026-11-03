"use client";

import * as React from 'react';
import { doc, onSnapshot, runTransaction } from 'firebase/firestore';
import { db } from '@/lib/firebase/config';
import { useStore } from '@/lib/store';
import { changeGkkProductGroup, readGkkProductGroups, type GkkProductGroup } from '@/lib/gkk-product-groups';

export function useGkkProductGroups(enabled = true) {
  const { hasPermission } = useStore();
  const [groups, setGroups] = React.useState<GkkProductGroup[]>([]);
  const [loaded, setLoaded] = React.useState(false);
  const [error, setError] = React.useState('');
  const [retry, setRetry] = React.useState(0);
  React.useEffect(() => {
    if (!enabled) return;
    setLoaded(false);
    setError('');
    return onSnapshot(doc(db, 'settings', 'gkkProductGroups'), snapshot => {
      setGroups(readGkkProductGroups(snapshot.data()?.groups));
      setLoaded(true);
    }, () => { setError('Ürün grupları yüklenemedi.'); setLoaded(true); });
  }, [enabled, retry]);
  const saveGroup = async (id: string | null, name: string) => {
    if (!hasPermission('manage_gkk_definitions')) throw new Error('GKK tanımlamalarını düzenleme yetkiniz yok.');
    const groupId = id || crypto.randomUUID();
    const reference = doc(db, 'settings', 'gkkProductGroups');
    await runTransaction(db, async transaction => {
      const snapshot = await transaction.get(reference);
      const next = changeGkkProductGroup(readGkkProductGroups(snapshot.data()?.groups), groupId, name, !id);
      transaction.set(reference, { groups: next }, { merge: true });
    });
  };
  return { groups, loaded, error, saveGroup, reload: () => setRetry(value => value + 1) };
}
