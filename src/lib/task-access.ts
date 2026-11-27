import type { Task } from './data';
export const canEditTask = (task: Pick<Task, 'creatorId'>, userId: string | undefined, manage: boolean) => !!userId && manage && task.creatorId === userId;
export const canParticipateInTask = (task: Pick<Task, 'creatorId' | 'assigneeIds'>, userId: string | undefined) => !!userId && (task.creatorId === userId || task.assigneeIds?.includes(userId));
export const isTaskCcOnly = (task: Pick<Task, 'creatorId' | 'assigneeIds' | 'ccIds'>, userId: string | undefined) => !!userId && !canParticipateInTask(task, userId) && !!task.ccIds?.includes(userId);
