import type { CupShipment } from './data';

export type CupShipmentBadgeCounts = { qcCount: number; kkConditionalCount: number; kfCount: number; kfConditionalCount: number };

// Match the existing 45-day badge policy. Status decisions and record writes
// are deliberately outside this read-only module.
export function cupShipmentBadgeCounts(rows: CupShipment[], now = new Date()): CupShipmentBadgeCounts {
  const cutoff = new Date(now); cutoff.setDate(cutoff.getDate() - 45);
  const counts = { qcCount: 0, kkConditionalCount: 0, kfCount: 0, kfConditionalCount: 0 };
  for (const row of rows) {
    const time = Date.parse(row.submissionTimestamp);
    if (!Number.isFinite(time) || time < cutoff.getTime()) continue;
    if (row.status === 'Onay Bekliyor' || row.status === 'Beklemede') counts.qcCount++;
    if (row.status === 'Şartlı Kabul Bekliyor (KK)') counts.kkConditionalCount++;
    if (row.status === 'Kapsül Fabrikası Onayı Bekliyor') counts.kfCount++;
    if (row.status === 'Şartlı Kabul Bekliyor (KF)') counts.kfConditionalCount++;
  }
  return counts;
}

export function cupShipmentBadgeStart(now = new Date()) {
  const cutoff = new Date(now); cutoff.setDate(cutoff.getDate() - 45);
  // Stable start for this subscription. Exact rolling cutoff is applied above;
  // no compound index is required and nothing is silently dropped by a limit.
  cutoff.setHours(0, 0, 0, 0);
  return cutoff.toISOString();
}

export function cupShipmentDateBounds(range?: { from?: Date; to?: Date }) {
  if (!range?.from) return null;
  const from = new Date(range.from), to = new Date(range.to || range.from);
  from.setHours(0, 0, 0, 0); to.setHours(23, 59, 59, 999);
  if (!Number.isFinite(from.getTime()) || !Number.isFinite(to.getTime()) || from > to) throw new Error('Geçerli bir sevkiyat tarih aralığı seçin.');
  return { from: from.toISOString(), to: to.toISOString() };
}

type Subscribe = (from: string, receive: (rows: CupShipment[]) => void, fail: (error: unknown) => void) => () => void;
// Shared, reference-counted badge stream. An in-flight snapshot does not allow
// another caller to create a second stream; late events after release are ignored.
export function createCupShipmentBadgeReader(subscribe: Subscribe, receive: (counts: CupShipmentBadgeCounts) => void, fail: (error: unknown) => void, now = () => new Date()) {
  let owners = 0, generation = 0, unsubscribe: (() => void) | undefined;
  let timer: ReturnType<typeof setInterval> | undefined;
  const stop = () => { generation++; unsubscribe?.(); unsubscribe = undefined; if (timer !== undefined) clearInterval(timer); timer = undefined; };
  return {
    acquire() {
      owners++;
      if (owners === 1) {
        const current = ++generation;
        let rows: CupShipment[] | undefined;
        let from = cupShipmentBadgeStart(now()), streamVersion = 0;
        const publish = () => { if (generation === current && rows) receive(cupShipmentBadgeCounts(rows, now())); };
        const connect = () => {
          unsubscribe?.(); unsubscribe = undefined;
          const version = ++streamVersion;
          try {
            unsubscribe = subscribe(from, value => { if (generation !== current || version !== streamVersion) return; rows = value; publish(); }, error => { if (generation === current && version === streamVersion) fail(error); });
          } catch (error) { fail(error); }
        };
        connect();
        timer = setInterval(() => {
          if (generation !== current) return;
          // Long-running tabs must not accumulate all future history. Advance
          // the single-field range at most once per calendar day, not per tick.
          const nextFrom = cupShipmentBadgeStart(now());
          if (nextFrom !== from) { from = nextFrom; connect(); }
          publish();
        }, 60000);
      }
      const acquiredGeneration = generation;
      let released = false;
      return () => { if (released) return; released = true; if (generation !== acquiredGeneration) return; if (owners > 0 && --owners === 0) stop(); };
    },
    dispose() { owners = 0; stop(); },
  };
}
