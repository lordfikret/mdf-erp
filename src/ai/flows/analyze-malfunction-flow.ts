'use server';
/**
 * @fileOverview An AI agent for analyzing machine malfunctions.
 *
 * - analyzeMalfunction - A function that handles the malfunction analysis process.
 * - MalfunctionAnalysisInput - The input type for the analyzeMalfunction function.
 * - MalfunctionAnalysisOutput - The return type for the analyzeMalfunction function.
 */

import { ai } from '@/ai/genkit';
import { z } from 'zod';

const HistoricalMalfunctionSchema = z.object({
  description: z.string(),
  priority: z.string(),
  status: z.string(),
  openDate: z.string(),
  closeDate: z.string().nullable(),
});

export const MalfunctionAnalysisInputSchema = z.object({
  machineName: z.string().describe('The name of the machine with the new malfunction.'),
  currentDescription: z.string().describe('The description of the new malfunction to be analyzed.'),
  historicalMalfunctions: z.array(HistoricalMalfunctionSchema).describe('A list of past malfunctions for the same machine.'),
});
export type MalfunctionAnalysisInput = z.infer<typeof MalfunctionAnalysisInputSchema>;

export const MalfunctionAnalysisOutputSchema = z.object({
  isRecurring: z.boolean().describe('Whether the current malfunction seems to be a recurring issue based on historical data.'),
  recurringCount: z.number().describe('How many times a similar issue has occurred in the past.'),
  summary: z.string().describe("A brief, one-sentence summary of the situation. Example: 'Bu, son 2 ayda 3. kez tekrar eden bir baskı hatasıdır.'"),
  analysis: z.string().describe('A detailed analysis of the problem, comparing it to past issues and suggesting potential root causes.'),
  suggestedActions: z.array(z.string()).describe('A list of concrete, actionable steps for the maintenance team to take.'),
});
export type MalfunctionAnalysisOutput = z.infer<typeof MalfunctionAnalysisOutputSchema>;

export async function analyzeMalfunction(input: MalfunctionAnalysisInput): Promise<MalfunctionAnalysisOutput> {
  return analyzeMalfunctionFlow(input);
}

const prompt = ai.definePrompt({
  name: 'malfunctionAnalysisPrompt',
  input: { schema: MalfunctionAnalysisInputSchema },
  output: { schema: MalfunctionAnalysisOutputSchema },
  prompt: `Sen, bir üretim tesisinde çalışan uzman bir bakım teknisyenisin. Görevin, yeni bir makine arızasını, o makinede daha önce yaşanmış arızaları inceleyerek analiz etmektir.

Analiz edeceğin yeni arıza:
- Makine Adı: {{{machineName}}}
- Arıza Açıklaması: {{{currentDescription}}}

Bu makinenin geçmiş arıza kayıtları:
{{#each historicalMalfunctions}}
- Açıklama: {{this.description}}
- Öncelik: {{this.priority}}
- Durum: {{this.status}}
- Açılış: {{this.openDate}}
- Kapanış: {{this.closeDate}}
---
{{/each}}

Görevin:
1.  **Tekrarlama Tespiti:** Mevcut arızanın, geçmiş kayıtlara dayanarak tekrar eden bir sorun olup olmadığını belirle. 'isRecurring' alanını buna göre ayarla. Benzer sorunların sayısını 'recurringCount' alanına yaz.
2.  **Özet:** Durumu tek bir Türkçe cümle ile özetle. Örneğin: "Bu, son 2 ayda 3. kez tekrar eden bir baskı hatasıdır." veya "Bu sorunla ilk defa karşılaşılıyor."
3.  **Detaylı Analiz:** Arızanın olası kök nedenleri hakkında bir analiz yap. Geçmişteki benzer arızalardan ve çözümlerinden (eğer varsa) bahset.
4.  **Eylem Önerileri:** Bakım ekibinin atması gereken somut, eyleme geçirilebilir adımların bir listesini oluştur. Örneğin: "1. Basınç sensörünü kontrol edin.", "2. Hidrolik yağı seviyesini doğrulayın."

Çıktıyı, belirtilen JSON formatında ver.`,
});

const analyzeMalfunctionFlow = ai.defineFlow(
  {
    name: 'analyzeMalfunctionFlow',
    inputSchema: MalfunctionAnalysisInputSchema,
    outputSchema: MalfunctionAnalysisOutputSchema,
  },
  async (input) => {
    const { output } = await prompt(input);
    return output!;
  }
);
