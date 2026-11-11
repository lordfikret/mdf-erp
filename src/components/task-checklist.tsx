"use client"

import * as React from 'react'
import { Check, ListChecks, Loader2, Pencil, Plus, Trash2, X } from 'lucide-react'
import { useStore, type Task } from '@/lib/store'
import { taskChecklistProgress, type TaskChecklistChange } from '@/lib/task-checklist'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { useToast } from '@/hooks/use-toast'
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogHeader, AlertDialogTitle, AlertDialogDescription, AlertDialogFooter } from '@/components/ui/alert-dialog'

export function TaskChecklist({ task }: { task: Task }) {
  const { updateTaskChecklist, currentUser, hasPermission } = useStore()
  const canManage = hasPermission('manage_task_checklist') && task.creatorId === currentUser?.id
  const canCheck = hasPermission('check_task_checklist') && !!currentUser && (task.creatorId === currentUser.id || task.assigneeIds?.includes(currentUser.id))
  const { toast } = useToast()
  const [text, setText] = React.useState('')
  const [editingId, setEditingId] = React.useState<string | null>(null)
  const [editText, setEditText] = React.useState('')
  const [removing, setRemoving] = React.useState<NonNullable<Task['checklist']>[number] | null>(null)
  const [pending, setPending] = React.useState<string[]>([])
  const locks = React.useRef(new Set<string>())
  const newId = React.useRef('')
  const progress = taskChecklistProgress(task)
  const perform = async (change: TaskChecklistChange) => {
    if (locks.current.has(change.id)) return false
    locks.current.add(change.id); setPending(previous => [...previous, change.id])
    try { await updateTaskChecklist(task.id, change); return true }
    catch (error) { toast({ title: 'Liste güncellenemedi', description: error instanceof Error ? error.message : 'Tekrar deneyin.', variant: 'destructive' }); return false }
    finally { locks.current.delete(change.id); setPending(previous => previous.filter(id => id !== change.id)) }
  }
  const add = async (event: React.FormEvent) => {
    event.preventDefault()
    if (!canManage || !text.trim()) return
    if (!newId.current) newId.current = `TODO-${Array.from(crypto.getRandomValues(new Uint8Array(12)), byte => byte.toString(16).padStart(2, '0')).join('')}`
    if (await perform({ action: 'add', id: newId.current, text })) { setText(''); newId.current = '' }
  }
  return <section className="space-y-3 rounded-xl border bg-muted/15 p-3 sm:p-4" aria-label="Yapılacaklar listesi">
    <div className="flex items-center justify-between gap-3"><h3 className="flex items-center gap-2 text-sm font-semibold"><ListChecks className="h-4 w-4 text-primary" />Yapılacaklar</h3><span className="text-xs font-medium tabular-nums text-muted-foreground">{progress.completed} / {progress.total}</span></div>
    {!!progress.total && <div role="progressbar" aria-label="Yapılacaklar ilerlemesi" aria-valuenow={progress.completed} aria-valuemin={0} aria-valuemax={progress.total} className="h-1.5 overflow-hidden rounded-full bg-muted"><div className="h-full bg-emerald-500 transition-[width]" style={{ width: `${progress.percent}%` }} /></div>}
    <ul className="space-y-1">{(task.checklist || []).map(item => <li key={item.id} className="flex items-start gap-2 rounded-lg bg-background p-2">
      {editingId === item.id ? <form className="flex min-w-0 flex-1 gap-1" onSubmit={async event => { event.preventDefault(); if (await perform({ action: 'rename', id: item.id, text: editText, expectedText: item.text })) setEditingId(null) }}><Input autoFocus aria-label="Madde metni" maxLength={300} value={editText} onChange={event => setEditText(event.target.value)} disabled={pending.includes(item.id)} /><Button size="icon" variant="ghost" disabled={!editText.trim() || pending.includes(item.id)} aria-label="Maddeyi kaydet"><Check className="h-4 w-4" /></Button><Button type="button" size="icon" variant="ghost" disabled={pending.includes(item.id)} onClick={() => setEditingId(null)} aria-label="Düzenlemeden vazgeç"><X className="h-4 w-4" /></Button></form>
      : <><label className="flex min-w-0 flex-1 cursor-pointer items-start gap-3 py-1 text-sm"><input type="checkbox" className="mt-0.5 h-5 w-5 shrink-0 accent-primary" checked={item.completed} disabled={!canCheck || pending.includes(item.id)} onChange={event => void perform({ action: 'set', id: item.id, completed: event.target.checked })} /><span className={item.completed ? 'min-w-0 whitespace-pre-wrap break-words text-muted-foreground line-through' : 'min-w-0 whitespace-pre-wrap break-words'}>{item.text}</span></label>{pending.includes(item.id) && <Loader2 aria-label="Kaydediliyor" className="mt-2 h-4 w-4 animate-spin" />}{canManage && <div className="flex shrink-0"><Button size="icon" variant="ghost" className="h-8 w-8" disabled={pending.includes(item.id)} onClick={() => { setEditingId(item.id); setEditText(item.text) }} aria-label={`${item.text} maddesini düzenle`}><Pencil className="h-3.5 w-3.5" /></Button><Button size="icon" variant="ghost" className="h-8 w-8 text-muted-foreground hover:text-destructive" disabled={pending.includes(item.id)} onClick={() => setRemoving(item)} aria-label={`${item.text} maddesini sil`}><Trash2 className="h-3.5 w-3.5" /></Button></div>}</>}
    </li>)}</ul>
    {!progress.total && <p className="text-sm text-muted-foreground">Henüz madde eklenmemiş.</p>}
    {canManage && <form onSubmit={add} className="flex gap-2"><Input aria-label="Yeni yapılacak madde" placeholder="Yeni madde ekle…" maxLength={300} value={text} disabled={pending.includes(newId.current)} onChange={event => setText(event.target.value)} /><Button disabled={!text.trim() || pending.includes(newId.current)} aria-label="Madde ekle"><Plus className="h-4 w-4" /><span className="ml-1 hidden sm:inline">Ekle</span></Button></form>}
    <AlertDialog open={!!removing} onOpenChange={open => { if (!open && !pending.includes(removing?.id || '')) setRemoving(null) }}><AlertDialogContent><AlertDialogHeader><AlertDialogTitle>Madde silinsin mi?</AlertDialogTitle><AlertDialogDescription>{removing?.text}</AlertDialogDescription></AlertDialogHeader><AlertDialogFooter><AlertDialogCancel disabled={pending.includes(removing?.id || '')}>Vazgeç</AlertDialogCancel><AlertDialogAction disabled={pending.includes(removing?.id || '')} onClick={async event => { event.preventDefault(); if (removing && await perform({ action: 'remove', id: removing.id, expectedText: removing.text })) setRemoving(null) }}>Sil</AlertDialogAction></AlertDialogFooter></AlertDialogContent></AlertDialog>
  </section>
}
