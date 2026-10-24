"use client";

import * as React from 'react';
import { createLatestSaveQueue, type SaveState } from '@/lib/latest-save-queue';

export function useReportAutosave<T>({ sessionKey, ready, paused, value, persist }: {
  sessionKey: string | null; ready: boolean; paused: boolean; value: T;
  persist: (id: string, value: T) => Promise<void>;
}) {
  const [state, setState] = React.useState<SaveState>({ dirty: false, saving: false, error: null, savedAt: null });
  const persistRef = React.useRef(persist);
  persistRef.current = persist;
  const sessionRef = React.useRef(sessionKey);
  sessionRef.current = sessionKey;
  const mounted = React.useRef(true);
  const generation = React.useRef(0);
  const timer = React.useRef<ReturnType<typeof setTimeout> | null>(null);
  const queue = React.useRef<{ id: string; writer: ReturnType<typeof createLatestSaveQueue<T>> } | null>(null);
  const serialized = JSON.stringify(value);
  const currentValue = React.useRef(value);
  currentValue.current = value;
  const clearTimer = () => { if (timer.current) clearTimeout(timer.current); timer.current = null; };
  const flush = React.useCallback(async () => {
    clearTimer();
    if (queue.current?.id === sessionRef.current) await queue.current.writer.flush();
  }, []);

  React.useEffect(() => {
    if (!sessionKey || !ready) return;
    if (queue.current?.id !== sessionKey) {
      void queue.current?.writer.flush().catch(() => {});
      const id = sessionKey;
      const version = ++generation.current;
      queue.current = { id, writer: createLatestSaveQueue(currentValue.current, payload => persistRef.current(id, payload), next => {
        if (mounted.current && sessionRef.current === id && generation.current === version) setState(next);
      }) };
      setState(queue.current.writer.state());
    } else queue.current.writer.set(currentValue.current);
    clearTimer();
    if (!paused && queue.current.writer.state().dirty) timer.current = setTimeout(() => { void flush().catch(() => {}); }, 900);
    return clearTimer;
  }, [sessionKey, ready, paused, serialized, flush]);

  React.useEffect(() => {
    mounted.current = true;
    return () => { mounted.current = false; clearTimer(); void queue.current?.writer.flush().catch(() => {}); };
  }, []);

  React.useEffect(() => {
    const leaving = (event: BeforeUnloadEvent) => {
      if (sessionKey && (paused || queue.current?.writer.state().dirty || queue.current?.writer.state().saving)) {
        event.preventDefault(); event.returnValue = '';
      }
    };
    const retry = () => { if (sessionKey && !paused) void flush().catch(() => {}); };
    const visibility = () => { if (document.visibilityState === 'hidden') retry(); };
    window.addEventListener('beforeunload', leaving);
    window.addEventListener('online', retry);
    document.addEventListener('visibilitychange', visibility);
    return () => { window.removeEventListener('beforeunload', leaving); window.removeEventListener('online', retry); document.removeEventListener('visibilitychange', visibility); };
  }, [sessionKey, paused, flush]);

  // A closed dialog must start with a fresh baseline when reopened, even for the same item.
  React.useEffect(() => {
    if (!sessionKey && queue.current) {
      const previous = queue.current;
      generation.current++;
      queue.current = null;
      void previous.writer.flush().catch(() => {});
    }
  }, [sessionKey]);
  return { ...state, flush };
}
