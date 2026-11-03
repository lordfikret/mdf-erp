'use server';
import { analyzeProduction, ProductionAnalysisInputSchema, type ProductionAnalysisInput, type ProductionAnalysisOutput } from '@/ai/flows/analyze-production-flow';
import { ReportAnalysisError, reportAnalysisActor, readAnalysisSettings, writeAnalysisSettings } from '@/lib/production-analysis-server';
import { productionAnalysisFailure } from '@/lib/production-analysis-errors';
async function safe<T>(work: () => Promise<T>): Promise<{ data: T | null; error: string | null }> {
  try { return { data: await work(), error: null }; }
  catch (error) { return { data: null, error: error instanceof ReportAnalysisError ? error.message : 'Analiz ayarlarına ulaşılamadı. Lütfen tekrar deneyin.' }; }
}
export async function getProductionAnalysisSettings(token: string) {
  return safe(async () => {
  await reportAnalysisActor(token, true);
  return readAnalysisSettings();
  });
}
export async function saveProductionAnalysisSettings(token: string, prompt: string, revision: string) {
  return safe(async () => {
  const actor = await reportAnalysisActor(token, true);
  return writeAnalysisSettings(actor, prompt, revision);
  });
}
export async function runProductionAnalysis(input: ProductionAnalysisInput, token: string) {
  return safe<ProductionAnalysisOutput>(async () => {
  await reportAnalysisActor(token);
  const valid = ProductionAnalysisInputSchema.safeParse(input);
  if (!valid.success || JSON.stringify(input).length > 400000) throw new ReportAnalysisError('Analiz en fazla 2.000 kayıt ve 400.000 karakter içerebilir. Filtreleri daraltın; veriler kısaltılmadan analiz edilir.');
  const settings = await readAnalysisSettings();
  if (!settings.configured) throw new ReportAnalysisError('Yapay zekâ API anahtarı sunucuda tanımlı değil. Yönetici kurulumu gerekli.');
  try { return await analyzeProduction(valid.data, settings.prompt); }
  catch (error) {
    const failure = productionAnalysisFailure(error);
    console.warn('Üretim raporu analiz hatası', { code: failure.code, status: failure.status, rows: valid.data.reportData.length });
    throw new ReportAnalysisError(failure.message);
  }
  });
}
