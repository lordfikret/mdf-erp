import { createHmac, timingSafeEqual } from 'node:crypto';
export type TaskMailScope = { taskId: string; kind: 'assignment' | 'comment' | 'update'; sourceId: string; actorId: string; recipientIds: string[]; assignmentId: string };
export type TaskMailPermit = { issuedAt: number; environment: 'development' | 'production'; recipients: { id: string; email: string }[]; signature: string };
function payload(scope: TaskMailScope, permit: Pick<TaskMailPermit,'issuedAt'|'recipients'|'environment'>) {
  return JSON.stringify(['task-mail-v1',permit.environment,scope.taskId,scope.kind,scope.sourceId,scope.actorId,scope.assignmentId,[...scope.recipientIds].sort(),permit.issuedAt,[...permit.recipients].sort((a,b)=>a.id<b.id?-1:a.id>b.id?1:0).map(value=>[value.id,value.email])]);
}
export function signTaskMail(scope: TaskMailScope, recipients: TaskMailPermit['recipients'], key: string, now=Date.now()): TaskMailPermit {
  if (!key || key.length < 32) throw new Error('TASK_DELIVERY_KEY_MISSING');
  const permit={issuedAt:now,recipients,environment:process.env.NODE_ENV==='development'?'development' as const:'production' as const};return {...permit,signature:createHmac('sha256',key).update(payload(scope,permit)).digest('hex')};
}
export function verifyTaskMail(scope: TaskMailScope, permit: unknown, key: string, now=Date.now()): permit is TaskMailPermit {
  try {
    const value=permit as TaskMailPermit;
    if (!value || value.environment!==(process.env.NODE_ENV==='development'?'development':'production') || !key || key.length<32 || !Number.isFinite(value.issuedAt) || now-value.issuedAt>7*86400000 || value.issuedAt>now+60000 || !/^[a-f0-9]{64}$/.test(value.signature) || !Array.isArray(value.recipients) || value.recipients.length!==scope.recipientIds.length || value.recipients.some(item=>!item || typeof item.id!=='string' || typeof item.email!=='string' || item.email.length>254) || JSON.stringify(value.recipients.map(item=>item.id).sort())!==JSON.stringify([...scope.recipientIds].sort())) return false;
    const expected=createHmac('sha256',key).update(payload(scope,value)).digest('hex');return timingSafeEqual(Buffer.from(expected,'hex'),Buffer.from(value.signature,'hex'));
  } catch { return false; }
}
