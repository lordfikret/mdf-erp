import 'server-only';
import { randomUUID } from 'node:crypto';
import { pushActor, pushDatabase } from './push-server';
import { DEFAULT_PRODUCTION_ANALYSIS_PROMPT, PRODUCTION_ANALYSIS_PROMPT_LIMIT, type ProductionAnalysisSettings } from './production-analysis-config';
export class ReportAnalysisError extends Error {}
export async function reportAnalysisActor(token: string, edit = false) {
  if (!token || token.length > 10000) throw new ReportAnalysisError('Mevcut e-posta oturumunuz doğrulanamadı.');
  let actor;
  try { actor = await pushActor(new Request('https://erp.local/analysis', { headers: { Authorization: `Bearer ${token}` } })); }
  catch { throw new ReportAnalysisError('Mevcut e-posta oturumunuz doğrulanamadı. E-posta hesabınızla oturum açık olmalı.'); }
  if (actor.data.role !== 'Admin') {
    const role = await pushDatabase().collection('roles').doc(actor.data.role).get();
    const permissions = { ...role.data()?.permissions, ...actor.data.customPermissions };
    if (permissions.view_detailed_reports !== true || (edit && permissions.manage_report_ai_prompt !== true)) throw new ReportAnalysisError('Bu işlem için yetkiniz yok.');
  }
  return actor;
}
const settingsRef = () => pushDatabase().collection('appSettings').doc('productionReportAI');
export function parseAnalysisSettings(data?: Record<string, unknown>): ProductionAnalysisSettings {
  return {
    prompt: typeof data?.prompt === 'string' && data.prompt.trim() ? data.prompt : DEFAULT_PRODUCTION_ANALYSIS_PROMPT,
    revision: typeof data?.revision === 'string' ? data.revision : '',
    updatedAt: typeof data?.updatedAt === 'string' ? data.updatedAt : null,
    updatedBy: typeof data?.updatedBy === 'string' ? data.updatedBy : null,
    configured: !!(process.env.GEMINI_API_KEY || process.env.GOOGLE_API_KEY),
  };
}
export async function readAnalysisSettings() { return parseAnalysisSettings((await settingsRef().get()).data()); }
export async function writeAnalysisSettings(actor: Awaited<ReturnType<typeof reportAnalysisActor>>, prompt: string, revision: string) {
  if (typeof prompt !== 'string' || !prompt.trim() || prompt.length > PRODUCTION_ANALYSIS_PROMPT_LIMIT || typeof revision !== 'string' || revision.length > 100) throw new ReportAnalysisError('Prompt boş olamaz ve 12.000 karakteri geçemez.');
  return pushDatabase().runTransaction(async transaction => {
    const ref = settingsRef(), previous = await transaction.get(ref);
    if (parseAnalysisSettings(previous.data()).revision !== revision) throw new ReportAnalysisError('Prompt başka biri tarafından değiştirildi. Pencereyi yeniden açıp güncel metni alın.');
    const next = { prompt: prompt.trim(), revision: randomUUID(), updatedAt: new Date().toISOString(), updatedBy: String(actor.data.name || actor.data.email || actor.id), updatedById: actor.id };
    transaction.set(ref, next, { merge: true });
    return parseAnalysisSettings(next);
  });
}
