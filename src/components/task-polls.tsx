"use client";
import * as React from 'react';
import { collection, doc, getDoc, limit, onSnapshot, orderBy, query } from 'firebase/firestore';
import { BarChart3, Plus, Trash2 } from 'lucide-react';
import { db } from '@/lib/firebase/config';
import { useStore, type Task } from '@/lib/store';
import { changeTaskPoll } from '@/lib/task-poll-client';
import type { TaskPoll } from '@/lib/task-polls';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { useToast } from '@/hooks/use-toast';
export function TaskPolls({ task, editing = false }: { task: Task; editing?: boolean }) {
  const { currentUser, hasPermission } = useStore(), { toast } = useToast();
  const [polls, setPolls] = React.useState<TaskPoll[]>([]), [question, setQuestion] = React.useState(''), [options, setOptions] = React.useState(['', '']);
  const [votes, setVotes] = React.useState<Record<string, string>>({}), [adding, setAdding] = React.useState(false), [busy, setBusy] = React.useState(false), [error, setError] = React.useState('');
  const [createdCount, setCreatedCount] = React.useState(0);
  const lock = React.useRef(false), createId = React.useRef('');
  const manage = currentUser?.id === task.creatorId && hasPermission('manage_task_polls');
  React.useEffect(() => {
    let active = true; setPolls([]); setVotes({});
    const loaded = new Set<string>();
    if (!currentUser) return;
    const unsubscribe = onSnapshot(query(collection(db, 'tasks', task.id, 'polls'), orderBy('createdAt', 'desc'), limit(10)), snap => {
      setPolls(snap.docs.filter(d => !d.data().removedAt).map(d => ({ ...d.data(), id: d.id } as TaskPoll))); setCreatedCount(snap.size); setError('');
      // Only the current user's vote, never download other participants' votes.
      void Promise.all(snap.docs.filter(d => !d.data().removedAt && !loaded.has(d.id)).map(async d => { loaded.add(d.id); try { const vote = await getDoc(doc(d.ref, 'votes', currentUser.id)); return [d.id, vote.data()?.option || '']; } catch (error) { loaded.delete(d.id); throw error; } })).then(entries => { if (active && entries.length) setVotes(old => ({ ...old, ...Object.fromEntries(entries) })); }).catch(() => {});
    }, () => setError('Anketler alınamadı.'));
    return () => { active = false; unsubscribe(); };
  }, [task.id, currentUser?.id]);
  const perform = async (change: Parameters<typeof changeTaskPoll>[2]) => {
    if (!currentUser || lock.current) return false; lock.current = true; setBusy(true);
    try { await changeTaskPoll(task.id, currentUser.id, change); if (change.kind === 'vote') setVotes(old => ({ ...old, [change.id]: change.option })); window.dispatchEvent(new CustomEvent('medef:task-activity', { detail: task.id })); return true; }
    catch (e) { toast({ title: 'Anket kaydedilemedi', description: (e as Error).message, variant: 'destructive' }); return false; }
    finally { lock.current = false; setBusy(false); }
  };
  if (!manage && !polls.length && !error) return null;
  return <section className="space-y-3 rounded-xl border p-3" aria-label="Görev anketleri"><header className="flex items-center justify-between"><h3 className="flex items-center gap-2 text-sm font-semibold"><BarChart3 className="size-4" />Anketler</h3>{manage && createdCount < 10 && <Button size="sm" variant="outline" onClick={() => setAdding(v => !v)}><Plus className="mr-1 size-4" />Anket ekle</Button>}</header>
    {error && <p role="alert" className="text-xs text-destructive">{error}</p>}
    {editing && manage && polls.length > 0 && <div className="space-y-1 rounded-lg border border-dashed p-2">{polls.map(poll => <div key={poll.id} className="flex items-center justify-between gap-2"><span className="min-w-0 truncate text-xs" title={poll.question}>{poll.question}</span><Button size="sm" variant="ghost" className="shrink-0 text-destructive" disabled={busy} onClick={() => { if (window.confirm('Anket listeden kaldırılsın mı? Oylar ve işlem geçmişi korunacak.')) void perform({ kind: 'remove', id: poll.id, revision: poll.revision }); }}><Trash2 className="mr-1 size-3" />Anketi kaldır</Button></div>)}</div>}
    {adding && <form className="space-y-2 rounded-lg bg-muted/30 p-3" onSubmit={async e => { e.preventDefault(); createId.current ||= doc(collection(db, 'tasks', task.id, 'polls')).id; if (await perform({ kind: 'create', id: createId.current, question, options })) { setQuestion(''); setOptions(['', '']); setAdding(false); createId.current = ''; } }}><Input placeholder="Anket sorusu" aria-label="Anket sorusu" maxLength={300} value={question} onChange={e => setQuestion(e.target.value)} />{options.map((value, index) => <Input key={index} aria-label={`Seçenek ${index + 1}`} placeholder={`Seçenek ${index + 1}`} maxLength={150} value={value} onChange={e => setOptions(old => old.map((v, i) => i === index ? e.target.value : v))} />)}<div className="flex flex-wrap gap-2">{options.length < 10 && <Button type="button" size="sm" variant="outline" onClick={() => setOptions(old => [...old, ''])}>Seçenek ekle</Button>}<Button size="sm" disabled={busy}>Anketi oluştur</Button><Button type="button" size="sm" variant="ghost" disabled={busy} onClick={() => setAdding(false)}>Vazgeç</Button></div></form>}
    {polls.map(poll => { const total = poll.options.reduce((sum, o) => sum + o.count, 0); return <article key={poll.id} className="space-y-2 rounded-lg border bg-muted/10 p-3"><div className="flex items-start justify-between gap-2"><h4 className="break-words text-sm font-semibold">{poll.question}</h4>{manage && <Button size="sm" variant="ghost" disabled={busy} onClick={() => void perform({ kind: 'close', id: poll.id, closed: !poll.closed, revision: poll.revision })}>{poll.closed ? 'Aç' : 'Kapat'}</Button>}</div>{poll.options.map(option => <button key={option.id} type="button" disabled={busy || poll.closed || !hasPermission('vote_task_polls')} aria-pressed={votes[poll.id] === option.id} onClick={() => void perform({ kind: 'vote', id: poll.id, option: option.id })} className={`relative block min-h-10 w-full overflow-hidden rounded-lg border px-3 py-2 text-left text-sm ${votes[poll.id] === option.id ? 'border-primary' : ''}`}><span className="absolute inset-y-0 left-0 bg-primary/10" style={{ width: `${total ? option.count / total * 100 : 0}%` }} /><span className="relative flex justify-between gap-3"><span className="break-words">{option.text}</span><span className="shrink-0 tabular-nums">{option.count} · %{total ? (option.count / total * 100).toFixed(0) : '0'}</span></span></button>)}<p className="text-xs text-muted-foreground">{total} oy · {poll.closed ? 'Oylama kapalı' : 'Tek seçim · Oyunuzu değiştirebilirsiniz'}</p></article>; })}
  </section>;
}
