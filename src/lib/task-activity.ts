export type TaskActivity = { id: string; actorId: string; actorName: string; action: string; details: string; timestamp: string };
export function taskActivity(actor: { id: string; name: string }, action: string, details: string) {
  return { actorId: actor.id, actorName: actor.name, action, details: details.slice(0, 1500), timestamp: new Date().toISOString() };
}
