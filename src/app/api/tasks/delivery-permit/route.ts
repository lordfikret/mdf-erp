import { NextResponse } from 'next/server';
import { pushActor,pushDatabase,pushSettings,readPushBody,PushError } from '@/lib/push-server';
import { normalizeTaskPermissions } from '@/lib/task-permissions';
import { signTaskMail, type TaskMailScope } from '@/lib/task-delivery-permit';
import { canDiscussTask } from '@/lib/task-access';
export const runtime='nodejs';
export const dynamic='force-dynamic';
export async function POST(request:Request) {
  try {
    const actor=await pushActor(request),body=await readPushBody(request,200000),db=pushDatabase();
    const id=(value:unknown)=>typeof value==='string'&&/^[\w-]{1,128}$/.test(value);
    const profileId=(value:unknown)=>typeof value==='string'&&!!value&&!/[\/\u0000-\u001f]/.test(value)&&Buffer.byteLength(value,'utf8')<=1500;
    if (!id(body.taskId)||!id(body.sourceId)||!id(body.assignmentId)||!['assignment','comment','update'].includes(body.kind)||!Array.isArray(body.recipientIds)||body.recipientIds.length>100||!body.recipientIds.every(profileId)||new Set(body.recipientIds).size!==body.recipientIds.length||body.recipientIds.includes(actor.id)) throw new PushError('Gönderim kapsamı geçersiz.');
    const role=actor.data.role==='Admin'?null:typeof actor.data.role==='string'&&!actor.data.role.includes('/')?await db.collection('roles').doc(actor.data.role).get():null;
    const allowed=normalizeTaskPermissions({...role?.data()?.permissions,...actor.data.customPermissions});
    if(actor.data.role!=='Admin'&&(!allowed.view_tasks||!(body.kind==='assignment'?allowed.create_tasks:body.kind==='comment'?allowed.comment_tasks:allowed.edit_own_tasks))) throw new PushError('Görev bildirimi yetkiniz yok.',403);
    if(body.kind!=='assignment') {
      const task=(await db.collection('tasks').doc(body.taskId).get()).data();
      if(!task||task.deleted||(body.kind==='update'?task.creatorId!==actor.id:!canDiscussTask(task, actor.id))) throw new PushError('Görev bildirimine erişilemiyor.',403);
      if(body.kind==='comment'&&body.recipientIds.some((id:string)=>id!==task.creatorId&&!task.assigneeIds?.includes(id)&&!task.ccIds?.includes(id))) throw new PushError('Görevin atanan kişileri değişti. Tekrar deneyin.',409);
    }
    const scope:TaskMailScope={taskId:body.taskId,kind:body.kind,sourceId:body.sourceId,actorId:actor.id,assignmentId:body.assignmentId,recipientIds:body.recipientIds};
    const profiles=scope.recipientIds.length?await db.getAll(...scope.recipientIds.map(id=>db.collection('users').doc(id))):[];
    const recipients=scope.recipientIds.map((id,index)=>({id,email:typeof profiles[index]?.data()?.email==='string'?String(profiles[index].data()!.email).trim().toLowerCase().slice(0,254):''}));
    const permit=signTaskMail(scope,recipients,pushSettings().privateKey);
    return NextResponse.json(permit,{headers:{'Cache-Control':'private, no-store'}});
  } catch(error) {return NextResponse.json({error:error instanceof PushError?error.message:'Görev gönderimi için sunucu onayı alınamadı. Görev henüz kaydedilmedi; tekrar deneyin.'},{status:error instanceof PushError?error.status:503,headers:{'Cache-Control':'private, no-store'}});}
}
