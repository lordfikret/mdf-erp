import type { Task } from './data';
import { taskDayKey, taskMatchesSearch } from './task-presentation';
export function taskArchiveMatches(task: Task, filter: { search: string; from: string; to: string; includeUndated: boolean; fileNames?: string[]; includeFiles?: boolean }) {
  if (task.status !== 'Done' || !taskMatchesSearch(task, filter.search, filter.fileNames, filter.includeFiles)) return false;
  if (filter.from && filter.to && filter.from > filter.to) return false;
  const day = task.completedAt ? taskDayKey(task.completedAt) : '';
  if (!day) return filter.includeUndated;
  return (!filter.from || day >= filter.from) && (!filter.to || day <= filter.to);
}
