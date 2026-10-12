import type { User } from './data';

const searchKey = (value: string) => value.toLocaleLowerCase('tr').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/ı/g, 'i').trim();

export function filterTaskUsers(users: User[], search: string) {
  const words = searchKey(search).split(/\s+/).filter(Boolean);
  return users.filter(user => {
    const text = searchKey([user.name, user.email].filter(Boolean).join(' '));
    return words.every(word => text.includes(word));
  });
}
