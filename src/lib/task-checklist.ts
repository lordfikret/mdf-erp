import type { Task, TaskChecklistItem } from './data'

export type TaskChecklistChange =
  | { action: 'add'; id: string; text: string }
  | { action: 'set'; id: string; completed: boolean }
  | { action: 'rename'; id: string; text: string; expectedText: string }
  | { action: 'remove'; id: string; expectedText: string }

export function initialTaskChecklist(value: unknown, actor: { name: string }, now: string): TaskChecklistItem[] {
  if (value === undefined) return [];
  if (!Array.isArray(value) || value.length > 100) throw new Error('En fazla 100 yapılacak madde eklenebilir.');
  const ids = new Set<string>();
  return value.map(item => {
    if (!item || typeof item.id !== 'string' || !/^[\w-]{1,100}$/.test(item.id) || ids.has(item.id) || typeof item.text !== 'string' || !item.text.trim() || item.text.trim().length > 300) throw new Error('Yapılacak madde geçersiz.');
    ids.add(item.id);
    return { id: item.id, text: item.text.trim(), completed: false, createdAt: now, createdBy: actor.name };
  });
}

export function taskChecklistProgress(task: Pick<Task, 'checklist'>) {
  const total = task.checklist?.length || 0
  const completed = (task.checklist || []).filter(item => item.completed).length
  return { total, completed, percent: total ? Math.round(completed / total * 100) : 0 }
}

export function changeTaskChecklist(task: Task, change: TaskChecklistChange, actor: { id: string; name: string; canManage: boolean }, now: string): TaskChecklistItem[] {
  const items = task.checklist || []
  const assigned = task.creatorId === actor.id || task.assigneeIds?.includes(actor.id)
  if (!actor.id || (change.action === 'set' ? !assigned : !actor.canManage || task.creatorId !== actor.id)) throw new Error('Yapılacaklar listesi için yetkiniz bulunmuyor.')
  if (!/^[A-Za-z0-9_-]{1,100}$/.test(change.id)) throw new Error('Madde kimliği geçersiz.')
  const item = items.find(entry => entry.id === change.id)
  if (change.action === 'add') {
    const text = change.text.trim()
    if (!text || text.length > 300) throw new Error('Madde 1–300 karakter olmalıdır.')
    if (item) { if (item.text === text) return items; throw new Error('Bu madde kimliği zaten kullanılıyor.') }
    if (items.length >= 100) throw new Error('Bir görevde en fazla 100 madde olabilir.')
    return [...items, { id: change.id, text, completed: false, createdAt: now, createdBy: actor.name }]
  }
  if (!item) { if (change.action === 'remove') return items; throw new Error('Madde bulunamadı. Görevi yeniden açın.') }
  if (change.action === 'set') {
    if (typeof change.completed !== 'boolean') throw new Error('İşaretleme bilgisi geçersiz.')
    if (item.completed === change.completed) return items
    return items.map(entry => entry.id === item.id ? { ...entry, completed: change.completed, completedAt: change.completed ? now : null, completedBy: change.completed ? actor.name : null } : entry)
  }
  if (item.text !== change.expectedText) throw new Error('Madde başka bir işlemde değişti. Güncel metni kontrol edin.')
  if (change.action === 'remove') return items.filter(entry => entry.id !== item.id)
  const text = change.text.trim()
  if (!text || text.length > 300) throw new Error('Madde 1–300 karakter olmalıdır.')
  return items.map(entry => entry.id === item.id ? { ...entry, text } : entry)
}
