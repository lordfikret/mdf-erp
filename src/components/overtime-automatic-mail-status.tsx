"use client";
import * as React from 'react';
import { Mail, RefreshCw, Loader2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { automaticOvertimeMailRequest } from '@/lib/overtime-mail-client';
import { overtimeAutomaticMailLabel, type OvertimeAutomaticMailStatus } from '@/lib/overtime-mail';

export function OvertimeAutomaticMailStatusPanel({ sourceId, revision, status, canRetry, onStatus, onRetry }: {
  sourceId: string; revision: number; status?: OvertimeAutomaticMailStatus; canRetry: boolean;
  onStatus: (id: string, value: OvertimeAutomaticMailStatus) => void; onRetry: () => void;
}) {
  const [refreshing, setRefreshing] = React.useState(false);
  const generation = React.useRef(0), statusRef = React.useRef(status);
  statusRef.current = status;
  const change = React.useRef(onStatus); change.current = onStatus;
  const refresh = React.useCallback(async () => {
    const seq = ++generation.current; setRefreshing(true);
    try {
      const value = await automaticOvertimeMailRequest(sourceId);
      if (seq === generation.current) change.current(sourceId, value);
    } catch (error) {
      if (seq === generation.current) change.current(sourceId, { state: 'unknown', error: (error as Error).message });
    } finally { if (seq === generation.current) setRefreshing(false); }
  }, [sourceId]);
  React.useEffect(() => {
    if (!statusRef.current || !['sending', 'preparing', 'busy'].includes(statusRef.current.state)) void refresh();
    return () => { generation.current++; };
  }, [sourceId, revision, refresh]);
  const inProgress = !!status && ['sending', 'preparing', 'busy'].includes(status.state);
  React.useEffect(() => {
    if (!inProgress) return;
    // Bounded checks only for this open request; no list-wide realtime reads.
    let cancelled = false, timer: ReturnType<typeof setTimeout>;
    let checks = 0;
    const check = () => { timer = setTimeout(async () => { if (cancelled) return; await refresh(); if (!cancelled && ++checks < 5) check(); }, 4000); };
    check(); return () => { cancelled = true; clearTimeout(timer); };
  }, [sourceId, inProgress, refresh]);
  const state = status?.state || 'loading';
  const warning = ['failed', 'unconfirmed', 'unknown', 'not_started', 'skipped_local', 'no_recipients'].includes(state);
  const retry = canRetry && ['failed', 'not_started'].includes(state);
  return <section aria-label="Otomatik mesai e-postası" className={`rounded-xl border p-3 ${state === 'sent' ? 'border-emerald-300 bg-emerald-50/60' : warning ? 'border-amber-300 bg-amber-50/60' : 'bg-muted/20'}`}>
    <div className="flex flex-wrap items-center gap-2 text-sm" role="status">
      {inProgress || refreshing ? <Loader2 className="size-4 animate-spin" /> : <Mail className="size-4" />}
      <strong className="min-w-0 flex-1">{overtimeAutomaticMailLabel(state)}</strong>
      <Button type="button" size="sm" variant="ghost" disabled={refreshing} onClick={() => void refresh()} aria-label="Mail durumunu yenile"><RefreshCw className="mr-1 size-3.5" />Yenile</Button>
      {retry && <Button type="button" size="sm" variant="outline" disabled={refreshing} onClick={onRetry}>Gönderimi tekrar dene</Button>}
    </div>
    {status?.updatedAt && <p className="mt-1 text-xs text-muted-foreground">{new Date(status.updatedAt).toLocaleString('tr-TR', { timeZone: 'Asia/Famagusta' })}</p>}
    {state === 'sent' && <p className="mt-1 text-xs text-muted-foreground">Posta sunucusuna iletildi; gelen kutusuna ulaşma süresi değişebilir.</p>}
    {status?.localTest && <p className="mt-1 text-xs text-amber-800">Yerel test: gerçek teslimat yalnız izinli test adresine yapılır. CC başlıkta görünür; CC adresine gönderilmez.</p>}
    {state === 'unconfirmed' && <p className="mt-1 text-xs">Çift mail riskine karşı yeniden gönderilmedi. Posta kutusunu kontrol edin.</p>}
    {status?.error && <p className="mt-1 break-words text-xs">{status.error}</p>}
  </section>;
}
