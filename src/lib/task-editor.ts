import type { User } from './data';

const searchKey = (value: string) => value.toLocaleLowerCase('tr').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/ı/g, 'i').trim();

export function filterTaskUsers(users: User[], search: string) {
  const words = searchKey(search).split(/\s+/).filter(Boolean);
  return users.filter(user => {
    const text = searchKey([user.name, user.email].filter(Boolean).join(' '));
    return words.every(word => text.includes(word));
  });
}

export function saveTaskGroup(groups: NonNullable<User['taskAssigneeGroups']>, name: string, memberIds: string[], id: string) {
  const trimmed = name.trim();
  const members = [...new Set(memberIds)];
  if (!trimmed || trimmed.length > 60) throw new Error('Grup adı 1–60 karakter olmalıdır.');
  if (!members.length) throw new Error('Gruba en az bir kişi seçin.');
  if (groups.some(group => group.id !== id && searchKey(group.name) === searchKey(trimmed))) throw new Error('Bu isimde bir grup zaten var.');
  if (!groups.some(group => group.id === id) && groups.length >= 30) throw new Error('En fazla 30 grup kaydedilebilir.');
  const next = groups.filter(group => group.id !== id);
  return [...next, { id, name: trimmed, memberIds: members }].sort((a, b) => a.name.localeCompare(b.name, 'tr'));
}

export function applyTaskGroup(selected: string[], memberIds: string[], availableIds: string[]) {
  const available = new Set(availableIds);
  return [...new Set([...selected, ...memberIds.filter(id => available.has(id))])];
}
