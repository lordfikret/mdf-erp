import type { Task, User } from './data';
export const canEditTask = (task: Pick<Task, 'creatorId'>, userId: string | undefined, manage: boolean) => !!userId && manage && task.creatorId === userId;
export const canParticipateInTask = (task: Pick<Task, 'creatorId' | 'assigneeIds'>, userId: string | undefined) => !!userId && (task.creatorId === userId || task.assigneeIds?.includes(userId));
export const isTaskCcOnly = (task: Pick<Task, 'creatorId' | 'assigneeIds' | 'ccIds'>, userId: string | undefined) => !!userId && !canParticipateInTask(task, userId) && !!task.ccIds?.includes(userId);
export function canDiscussTask(task: { creatorId?: unknown; assigneeIds?: unknown; ccIds?: unknown } | null | undefined, userId: string | undefined) {
  return !!userId && !!task && (
    task.creatorId === userId ||
    (Array.isArray(task.assigneeIds) && task.assigneeIds.includes(userId)) ||
    (Array.isArray(task.ccIds) && task.ccIds.includes(userId))
  );
}
export function taskCcNames(task: Pick<Task, 'ccIds'>, users: Pick<User, 'id' | 'name'>[], currentUser: Pick<User, 'id' | 'name'>) {
  return task.ccIds?.map(id => id === currentUser.id ? currentUser.name : users.find(user => user.id === id)?.name || 'Kullanıcı bulunamadı') ?? [];
}
