import { collection, doc, runTransaction } from 'firebase/firestore';
import { db } from './firebase/config';
import { normalizeTaskPermissions } from './task-permissions';
import { canParticipateInTask } from './task-access';
import { pollInput, pollVote, type TaskPoll } from './task-polls';
import { taskActivity } from './task-activity';
import type { Permission } from './permissions';
export type PollChange = { kind: 'create'; id: string; question: string; options: string[] } | { kind: 'vote'; id: string; option: string } | { kind: 'close'; id: string; closed: boolean; revision: number } | { kind: 'remove'; id: string; revision: number };
export async function changeTaskPoll(taskId: string, actorId: string, change: PollChange) {
  if (![taskId, actorId, change.id].every(id => /^[\w-]{1,128}$/.test(id))) throw new Error('Anket kimliği geçersiz.');
  const taskRef = doc(db, 'tasks', taskId), pollRef = doc(taskRef, 'polls', change.id);
  await runTransaction(db, async tx => {
    const [taskSnap, actorSnap, pollSnap] = await Promise.all([tx.get(taskRef), tx.get(doc(db, 'users', actorId)), tx.get(pollRef)]);
    if (!taskSnap.exists() || !actorSnap.exists()) throw new Error('Görev veya kullanıcı bulunamadı.');
    const task = taskSnap.data() as any, actor = { ...actorSnap.data(), id: actorId } as any;
    const role = actor.role === 'Admin' ? null : await tx.get(doc(db, 'roles', actor.role));
    const permissions = normalizeTaskPermissions({ ...role?.data()?.permissions, ...actor.customPermissions });
    const has = (p: Permission) => actor.role === 'Admin' || permissions[p] === true;
    if (!has('view_tasks') || !canParticipateInTask(task, actorId)) throw new Error('Bu görevin anketine erişim yetkiniz yok.');
    if (change.kind === 'create') {
      if (task.creatorId !== actorId || !has('manage_task_polls')) throw new Error('Yalnızca yetkili görev sahibi anket ekleyebilir.');
      const input = pollInput(change.question, change.options);
      if (pollSnap.exists()) {
        const old = pollSnap.data();
        if (old.removedAt) throw new Error('Bu anket kaldırılmış; aynı kimlikle yeniden oluşturulamaz.');
        if (old.question === input.question && JSON.stringify(old.options.map((option: any) => option.text)) === JSON.stringify(input.options.map(option => option.text))) return;
        throw new Error('Bu anket zaten kayıtlı.');
      }
      if ((task.pollCount || 0) >= 10) throw new Error('Bir görevde en fazla 10 anket olabilir.');
      tx.set(pollRef, { ...input, closed: false, revision: 1, createdBy: actorId, createdAt: new Date().toISOString() });
      tx.update(taskRef, { pollCount: (task.pollCount || 0) + 1 });
      tx.set(doc(collection(taskRef, 'activity')), { ...taskActivity(actor, 'Anket eklendi', input.question), details: [input.question, ...input.options.map((option, index) => `${index + 1}. ${option.text}`)].join('\n') });
      return;
    }
    if (!pollSnap.exists()) throw new Error('Anket bulunamadı.');
    const poll = { ...pollSnap.data(), id: pollSnap.id } as TaskPoll;
    if (change.kind === 'remove') {
      if (task.creatorId !== actorId || !has('manage_task_polls')) throw new Error('Anket kaldırma yetkiniz yok.');
      if (poll.removedAt) return;
      if (poll.revision !== change.revision) throw new Error('Anket değişti. Güncel halini kontrol edin.');
      tx.update(pollRef, { closed: true, removedAt: new Date().toISOString(), removedBy: actorId, revision: poll.revision + 1 });
      tx.set(doc(collection(taskRef, 'activity')), { ...taskActivity(actor, 'Anket kaldırıldı', poll.question), details: [poll.question, ...poll.options.map(option => `${option.text}: ${option.count} oy`)].join('\n') });
      return;
    }
    if (poll.removedAt) throw new Error('Bu anket kaldırılmış.');
    if (change.kind === 'close') {
      if (task.creatorId !== actorId || !has('manage_task_polls')) throw new Error('Anket yönetimi yetkiniz yok.');
      if (poll.revision !== change.revision) throw new Error('Anket değişti. Güncel halini kontrol edin.');
      if (poll.closed === change.closed) return;
      tx.update(pollRef, { closed: change.closed, revision: poll.revision + 1 });
      tx.set(doc(collection(taskRef, 'activity')), taskActivity(actor, change.closed ? 'Anket kapatıldı' : 'Anket açıldı', poll.question));
    } else {
      if (!has('vote_task_polls')) throw new Error('Ankette oy kullanma yetkiniz yok.');
      const voteRef = doc(pollRef, 'votes', actorId), vote = await tx.get(voteRef);
      const previous = vote.exists() ? vote.data().option : null;
      const options = pollVote(poll, previous, change.option);
      if (previous === change.option) return;
      tx.update(pollRef, { options, revision: poll.revision + 1 });
      tx.set(voteRef, { option: change.option, updatedAt: new Date().toISOString() });
      const selected = poll.options.find(option => option.id === change.option)!.text;
      const previousText = poll.options.find(option => option.id === previous)?.text;
      tx.set(doc(collection(taskRef, 'activity')), taskActivity(actor, previous ? 'Anket oyu değiştirildi' : 'Ankette oy kullanıldı', `${poll.question}\n${previousText ? `${previousText} → ` : ''}${selected}`));
    }
  });
}
