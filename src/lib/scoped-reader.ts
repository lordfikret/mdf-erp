// One current scope per reader. No result limit, persistence or stale-data cache.
export function dateReadBounds(range?: { from?: Date; to?: Date }) {
  if (!range?.from) return null;
  const from = new Date(range.from), to = new Date(range.to || range.from);
  from.setHours(0, 0, 0, 0); to.setHours(23, 59, 59, 999);
  if (!Number.isFinite(+from) || !Number.isFinite(+to) || from > to) throw new Error('Geçerli bir tarih aralığı seçin.');
  return { from: from.toISOString(), to: to.toISOString() };
}

export function createScopedReader<S, R>(subscribe: (scope: S, receive: (value: R) => void, fail: (error: unknown) => void) => () => void, receive: (value: R) => void, fail: (error: unknown) => void) {
  type Session = { key: string; owners: number; failed?: boolean; stop?: () => void };
  let current: Session | undefined;
  const stop = () => { const old = current; current = undefined; old?.stop?.(); };
  const acquire = (key: string, scope: S) => {
    if (!current || current.key !== key || current.failed) {
      stop();
      const session: Session = { key, owners: 0 }; current = session;
      try { session.stop = subscribe(scope, value => { if (current === session) receive(value); }, error => { if (current === session) { session.failed = true; fail(error); } }); }
      catch (error) { if (current === session) { session.failed = true; fail(error); } }
    }
    const session = current!; session.owners++;
    let released = false;
    return () => { if (released) return; released = true; if (current === session && --session.owners === 0) stop(); };
  };
  return {
    acquire,
    ensure(key: string, scope: S) { if (!current || current.key !== key || current.failed) acquire(key, scope); },
    dispose: stop,
  };
}

// Share only simultaneous identical reads. Never serve old production results.
export function createReadCoalescer<T>() {
  const pending = new Map<string, Promise<T>>();
  return (key: string, read: () => Promise<T>) => {
    const existing = pending.get(key); if (existing) return existing;
    const task = Promise.resolve().then(read); pending.set(key, task);
    const clear = () => { if (pending.get(key) === task) pending.delete(key); };
    void task.then(clear, clear);
    return task;
  };
}
