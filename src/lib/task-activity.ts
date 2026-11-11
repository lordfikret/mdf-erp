import { TASK_STATUS_LABELS } from './task-presentation';
export type TaskActivity = { id: string; actorId: string; actorName: string; action: string; details: string; timestamp: string };
export function taskActivityDetails(activity: Pick<TaskActivity, 'action' | 'details'>) {
  const details = typeof activity.details === 'string' ? activity.details : '';
  const status = (value: string) => TASK_STATUS_LABELS[value as keyof typeof TASK_STATUS_LABELS] || value;
  if (activity.action === 'Durum değiştirildi') {
    const match = details.trim().match(/^(To-do|In Progress|In Review|Done)\s*→\s*(To-do|In Progress|In Review|Done)$/);
    return match ? `${status(match[1])} → ${status(match[2])}` : details;
  }
  if (activity.action === 'Görev düzenlendi') return details.replace(/^Durum: (To-do|In Progress|In Review|Done)\s*→\s*(To-do|In Progress|In Review|Done)$/gm, (_, from, to) => `Durum: ${status(from)} → ${status(to)}`);
  return details;
}
export function taskActivity(actor: { id: string; name: string }, action: string, details: string) {
  return { actorId: actor.id, actorName: actor.name, action, details: taskActivityDetails({ action, details }).slice(0, 1500), timestamp: new Date().toISOString() };
}
