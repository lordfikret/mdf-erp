
'use server';
/**
 * @fileOverview An AI agent for analyzing production reports.
 *
 * - analyzeProduction - A function that handles the production analysis process.
 * - ProductionAnalysisInput - The input type for the analyzeProduction function.
 * - ProductionAnalysisOutput - The return type for the analyzeProduction function.
 */

import { ai } from '@/ai/genkit';
import { z } from 'zod';

const ReportRowSchema = z.object({
  machine: z.string(),
  department: z.string(),
  operator: z.string(),
  shift: z.string(),
  lotNumber: z.string(),
  workOrderCustomId: z.string().optional(),
  netProduction: z.number(),
  efficiency: z.string(), // e.g., "95.5%"
  metrics: z.record(z.union([z.string(), z.number()])).describe('A record of all metrics for the row. Keys are metric names, values can be numbers or strings.'),
});

const ProductionAnalysisInputSchema = z.object({
  reportData: z.array(ReportRowSchema).describe('The production report data to be analyzed.'),
  dateRange: z.object({
    from: z.string().describe("The start date of the report period in 'd MMM, yyyy' format."),
    to: z.string().describe("The end date of the report period in 'd MMM, yyyy' format."),
  }),
});
export type ProductionAnalysisInput = z.infer<typeof ProductionAnalysisInputSchema>;

const ProductionAnalysisOutputSchema = z.object({
  summary: z.string().describe("A brief, two-sentence summary of the overall performance during the period. Mention the key trend."),
  positiveObservations: z.array(z.string()).describe("A list of 2-3 positive observations or highlights. Focus on high efficiency, low scrap, or top performers."),
  areasForImprovement: z.array(z.string()).describe("A list of 2-3 key areas for improvement. Focus on low efficiency, high scrap rates, or underperforming machines/departments."),
});
export type ProductionAnalysisOutput = z.infer<typeof ProductionAnalysisOutputSchema>;

export async function analyzeProduction(input: ProductionAnalysisInput): Promise<ProductionAnalysisOutput> {
  return analyzeProductionFlow(input);
}

const prompt = ai.definePrompt({
  name: 'productionAnalysisPrompt',
  input: { schema: ProductionAnalysisInputSchema },
  output: { schema: ProductionAnalysisOutputSchema },
  prompt: `Sen, bir üretim tesisinin deneyimli bir operasyon yöneticisisin. Görevin, sana verilen üretim raporu verilerini analiz ederek yönetime sunulacak bir özet hazırlamaktır.

Analiz edeceğin dönem: {{dateRange.from}} - {{dateRange.to}}

Analiz edilecek üretim verileri:
{{#each reportData}}
- Makine: {{this.machine}}
  - Bölüm: {{this.department}}
  - Operatör: {{this.operator}}
  - Vardiya: {{this.shift}}
  - Lot No: {{this.lotNumber}}
  {{#if this.workOrderCustomId}}- İş Emri No: {{this.workOrderCustomId}}{{/if}}
  - Net Sağlam: {{this.netProduction}}
  - Verimlilik: {{this.efficiency}}
  - Metrikler:
{{#each this.metrics}}
    - {{@key}}: {{this}}
{{/each}}
---
{{/each}}


Görevin, bu verilere dayanarak aşağıdaki Türkçe çıktı formatını doldurmaktır:
1.  **Özet:** Rapor dönemindeki genel performansı 1-2 cümleyle özetle. En dikkat çekici trendi veya sonucu vurgula.
2.  **Olumlu Gözlemler:** En iyi performans gösteren 2-3 noktayı (yüksek verimlilik, düşük hurda oranı, en iyi makineler/departmanlar/vardiyalar/iş emirleri/lotlar) madde madde belirt.
3.  **Geliştirilecek Alanlar:** En çok dikkat gerektiren 2-3 konuyu (düşük verimlilik, yüksek hurda oranları, düşük performanslı makineler/vardiyalar/iş emirleri/lotlar) madde madde belirt. Önerilerini somut verilere dayandır.

Lütfen analizini profesyonel, kısa ve net bir dille yap. Çıktıyı, belirtilen JSON formatında ver.`,
});

const analyzeProductionFlow = ai.defineFlow(
  {
    name: 'analyzeProductionFlow',
    inputSchema: ProductionAnalysisInputSchema,
    outputSchema: ProductionAnalysisOutputSchema,
  },
  async (input) => {
    const { output } = await prompt(input);
    return output!;
  }
);
