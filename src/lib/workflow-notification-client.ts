import { collection, doc, runTransaction, type DocumentReference } from 'firebase/firestore';
import { db } from './firebase/config';
import { enqueueTaskPush, taskPushCapability } from './push-client';
import { workflowCollections, workflowEvent, type WorkflowEvent, type WorkflowModule, type WorkflowRecord } from './workflow-notifications';

export async function prepareWorkflowNotification(actor: { id: string; name: string }, module: WorkflowModule, sourceId: string) {
  const capability = await taskPushCapability().catch(() => null);
  const eventRef = doc(collection(db, 'workflowNotificationEvents'));
  let written = false;
  return {
    eventId: eventRef.id,
    write(transaction: { set(reference: DocumentReference, event: WorkflowEvent): unknown }, before: WorkflowRecord | null, after: WorkflowRecord) {
      written = false;
      if (!capability) return;
      const event = workflowEvent(module, sourceId, before, after, actor, capability.hash);
      if (event) { transaction.set(eventRef, event); written = true; }
    },
    dispatch() {
      if (written && capability) void enqueueTaskPush({ ownerId: actor.id, taskId: `workflow-${eventRef.id}`, workflowEventId: eventRef.id, secret: capability.secret });
    },
  };
}
export async function updateWorkflowRecord(actor: { id: string; name: string }, module: WorkflowModule, sourceId: string, updates: WorkflowRecord) {
  const notice = await prepareWorkflowNotification(actor, module, sourceId);
  const target = doc(db, workflowCollections[module], sourceId);
  await runTransaction(db, async tx => {
    const snapshot = await tx.get(target);
    if (!snapshot.exists()) throw new Error('Kayıt bulunamadı.');
    const before = snapshot.data();
    tx.update(target, updates);
    notice.write(tx, before, { ...before, ...updates });
  });
  notice.dispatch();
}
