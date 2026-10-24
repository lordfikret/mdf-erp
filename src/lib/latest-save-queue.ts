export type SaveState = { dirty: boolean; saving: boolean; error: string | null; savedAt: number | null };

/** Coalesce edits and serialize writes so an older request cannot finish last. */
export function createLatestSaveQueue<T>(initial: T, persist: (value: T) => Promise<void>, onState: (state: SaveState) => void) {
  let latest = initial;
  let latestKey = JSON.stringify(initial);
  let savedKey = latestKey;
  let running: Promise<void> | null = null;
  let error: string | null = null;
  let savedAt: number | null = null;
  const state = (): SaveState => ({ dirty: latestKey !== savedKey, saving: running !== null, error, savedAt });
  const emit = () => onState(state());
  return {
    state,
    set(value: T) {
      latest = value;
      latestKey = JSON.stringify(value);
      emit();
    },
    flush(): Promise<void> {
      if (running) return running;
      if (latestKey === savedKey) return Promise.resolve();
      error = null;
      running = Promise.resolve().then(async () => {
        while (latestKey !== savedKey) {
          const value = latest;
          const key = latestKey;
          await persist(value);
          savedKey = key;
          savedAt = Date.now();
        }
      }).catch(cause => {
        error = cause instanceof Error ? cause.message : 'Kayıt tamamlanamadı.';
        throw cause;
      }).finally(() => { running = null; emit(); });
      emit();
      return running;
    },
  };
}
