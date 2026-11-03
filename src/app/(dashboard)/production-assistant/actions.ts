'use server';
import { AssistantError, planAssistant, queryAssistant, commentAssistant, askAssistant } from '@/lib/production-assistant-server';
import type { AssistantScope, AssistantMessage } from '@/lib/production-assistant';
async function safe<T>(work: () => Promise<T>): Promise<{ data: T | null; error: string | null }> {
  try { return { data: await work(), error: null }; }
  catch (error) { return { data: null, error: error instanceof AssistantError ? error.message : 'Rapor servisine ulaşılamadı. Tekrar deneyin.' }; }
}
export async function prepareAssistant(token: string, question: string) { return safe(() => planAssistant(token, question)); }
export async function fetchAssistant(token: string, scope: AssistantScope, refresh = false) { return safe(() => queryAssistant(token, scope, refresh)); }
export async function explainAssistant(token: string, reportId: string, question = '') { return safe(() => commentAssistant(token, reportId, question)); }
export async function askProductionAssistant(token: string, question: string, history: AssistantMessage[], previousReportId?: string) { return safe(() => askAssistant(token, question, history, previousReportId)); }
