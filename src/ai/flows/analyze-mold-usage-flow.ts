'use server';
import 'server-only';
/**
 * @fileOverview An AI agent for analyzing mold and punch usage logs.
 *
 * - analyzeMoldUsage - A function that handles the mold/punch usage analysis process.
 * - MoldAnalysisInput - The input type for the analyzeMoldUsage function.
 * - MoldAnalysisOutput - The return type for the analyzeMoldUsage function.
 */

import { ai } from '@/ai/genkit';
import { z } from 'zod';
import { type MoldLog } from '@/lib/data';

const MoldAnalysisInputSchema = z.object({
  logs: z.array(z.any()).describe('An array of all mold/punch log records to be analyzed.'),
});
export type MoldAnalysisInput = z.infer<typeof MoldAnalysisInputSchema>;

const MoldAnalysisOutputSchema = z.object({
  overallAssessment: z.string().describe("A brief, 2-3 sentence summary of the overall situation based on the logs. Mention the most critical finding."),
  keyFindings: z.array(z.string()).describe("A list of 3-4 interesting and actionable findings. Examples: 'The average lifespan of a 9mm punch is X cycles, but machine Y breaks them at an average of Z cycles.', 'The most common reason for removal is 'wear and tear', accounting for X% of cases.'"),
  areasForImprovement: z.array(z.string()).describe("A list of 2-3 areas that require attention. Focus on machines with high scrap rates, parts with unusually short lifespans, or recurring removal reasons that might indicate a deeper problem."),
});
export type MoldAnalysisOutput = z.infer<typeof MoldAnalysisOutputSchema>;

export async function analyzeMoldUsage(input: MoldAnalysisInput): Promise<MoldAnalysisOutput> {
  // We pass the raw data to the flow, Genkit handles the serialization.
  return analyzeMoldUsageFlow(input);
}

const prompt = ai.definePrompt({
  name: 'moldUsageAnalysisPrompt',
  input: { schema: MoldAnalysisInputSchema },
  output: { schema: MoldAnalysisOutputSchema },
  prompt: `Sen, bir üretim tesisinde kalıp ve zımba gibi sarf malzemelerinin ömrünü ve performansını analiz eden deneyimli bir süreç mühendisisin. Görevin, sana verilen tüm kalıp/zımba takip kayıtlarını analiz ederek bir durum raporu hazırlamaktır.

Analiz edilecek kayıtlar:
{{#each logs}}
- Makine: {{this.machineName}} | Parça: {{this.partName}} ({{this.partNumber}})
  - Takma Döngüsü: {{this.installCycle}}
  - Sökme Döngüsü: {{this.removalCycle}}
  - Üretim Adedi: {{this.totalProductionCount}}
  - Sökme Nedeni: {{this.removalReason}}
  - Durum: {{this.status}}
---
{{/each}}

Lütfen bu verilere dayanarak aşağıdaki analizi yap ve çıktıyı belirtilen JSON formatında ver:

1.  **Genel Değerlendirme:** Kayıtlara bakarak genel durumu 2-3 cümleyle özetle. En kritik bulguyu vurgula. Örneğin, ortalama parça ömürleri, en çok sorun çıkaran makine veya en sık karşılaşılan sökme nedeni gibi.
2.  **Önemli Tespitler:** Verilerden elde ettiğin 3-4 adet dikkat çekici ve eyleme geçirilebilir bulguyu madde madde listele.
    *   Parça bazında ortalama ömürleri (hem koç döngüsü hem de üretim adedi olarak) hesapla.
    *   En çok arızaya neden olan makineleri veya istasyonları belirle.
    *   En sık karşılaşılan sökme nedenlerini ve bunların oranlarını belirt.
    *   En uzun ömürlü parçaları veya en iyi performans gösteren makineleri vurgula.
3.  **Geliştirilecek Alanlar:** Analizine dayanarak dikkat gerektiren 2-3 alanı belirt.
    *   Ortalamanın altında performans gösteren (kısa ömürlü) parçalar var mı? Hangi makinede?
    *   Belirli bir makinede tekrar eden bir "sökme nedeni" var mı? Bu, makineyle ilgili bir soruna işaret ediyor olabilir.
    *   Veri girişinde eksiklikler var mı? (örn: sökme nedeni girilmemiş kayıtların oranı yüksek mi?)

Analizini somut verilere dayandır ve profesyonel bir dille ifade et.`,
});

const analyzeMoldUsageFlow = ai.defineFlow(
  {
    name: 'analyzeMoldUsageFlow',
    inputSchema: MoldAnalysisInputSchema,
    outputSchema: MoldAnalysisOutputSchema,
  },
  async (input) => {
    const { output } = await prompt(input);
    return output!;
  }
);
