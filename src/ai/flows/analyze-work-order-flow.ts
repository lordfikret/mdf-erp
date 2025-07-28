
'use server';
import 'server-only';
/**
 * @fileOverview An AI agent for analyzing a single work order.
 *
 * - analyzeWorkOrder - A function that handles the work order analysis process.
 * - WorkOrderAnalysisInput - The input type for the analyzeWorkOrder function.
 * - WorkOrderAnalysisOutput - The return type for the analyzeWorkOrder function.
 */

import { ai } from '@/ai/genkit';
import { z } from 'zod';

const DepartmentMetricsSchema = z.record(z.number().optional());

const WorkOrderSchema = z.object({
  id_custom: z.string().describe('İş emri numarası.'),
  hat: z.string().describe('Üretim hattı.'),
  status: z.string().describe('İş emrinin durumu (Devam Ediyor, Tamamlandı, vb.).'),
  target: z.number().describe('Hedeflenen üretim miktarı.'),
  produced: z.number().describe('Toplam üretilen miktar.'),
  scrap: z.number().describe('Toplam hurda miktarı.'),
  producedByDepartment: DepartmentMetricsSchema.optional().describe('Her bölüm tarafından üretilen miktarlar.'),
  scrapByDepartment: DepartmentMetricsSchema.optional().describe('Her bölümdeki hurda miktarları.'),
  salvagedByDepartment: DepartmentMetricsSchema.optional().describe('Her bölümden kurtarılan (2. seçim) miktarlar.'),
  tertiarySalvagedByDepartment: DepartmentMetricsSchema.optional().describe('Her bölümden kurtarılan (3. seçim) miktarlar.'),
  description: z.string().optional().describe('İş emri açıklaması.'),
  closeNotes: z.string().optional().describe('İş emri kapanış notları.'),
  estimatedRemainingTime: z.string().optional().describe('Tahmini kalan süre.'),
});


const WorkOrderAnalysisInputSchema = z.object({
  workOrder: WorkOrderSchema.describe('Analiz edilecek iş emri verileri.'),
});
export type WorkOrderAnalysisInput = z.infer<typeof WorkOrderAnalysisInputSchema>;

const WorkOrderAnalysisOutputSchema = z.object({
  overallAssessment: z.string().describe("İş emrinin genel durumunu 2-3 cümleyle özetleyen bir değerlendirme. Hedefe ne kadar yakın olunduğu, genel verimlilik ve en dikkat çekici nokta belirtilmelidir."),
  positives: z.array(z.string()).describe("İş emriyle ilgili 2-3 olumlu gözlem. Düşük hurda oranları, yüksek bölüm verimliliği veya hedefe yaklaşma gibi noktalar vurgulanabilir."),
  risks: z.array(z.string()).describe("İş emriyle ilgili 2-3 potansiyel risk veya geliştirilecek alan. Yüksek kayıp oranları, belirli bölümlerdeki yavaşlama veya yüksek hurda gibi sorunlar belirtilmelidir."),
  suggestions: z.array(z.string()).describe("Analize dayanarak sunulan 1-2 somut öneri. Örneğin, 'Kovan Pres bölümündeki %15'lik kayıp oranının nedenleri araştırılmalı.' gibi."),
});
export type WorkOrderAnalysisOutput = z.infer<typeof WorkOrderAnalysisOutputSchema>;

export async function analyzeWorkOrder(input: WorkOrderAnalysisInput): Promise<WorkOrderAnalysisOutput> {
  return analyzeWorkOrderFlow(input);
}

const prompt = ai.definePrompt({
  name: 'workOrderAnalysisPrompt',
  input: { schema: WorkOrderAnalysisInputSchema },
  output: { schema: WorkOrderAnalysisOutputSchema },
  prompt: `Sen, bir üretim tesisinin tecrübeli bir üretim planlama ve analiz uzmanısın. Görevin, sana verilen tek bir iş emrinin verilerini analiz ederek kısa ve öz bir durum raporu hazırlamaktır.

Analiz edilecek iş emri:
- İş Emri No: {{workOrder.id_custom}}
- Hat: {{workOrder.hat}}
- Durum: {{workOrder.status}}
- Hedef Üretim: {{workOrder.target}}
- Toplam Gerçekleşen Üretim (tüm bölümler): {{workOrder.produced}}
- Toplam Hurda (tüm bölümler): {{workOrder.scrap}}
- Tahmini Kalan Süre: {{workOrder.estimatedRemainingTime}}
- Açıklamalar: {{workOrder.description}}
- Kapanış Notları: {{workOrder.closeNotes}}

Bölüm Bazında Detaylar:
{{#each workOrder.producedByDepartment}}
- Bölüm: {{@key}}
  - Üretilen: {{this}}
  - Hurda: {{lookup ../workOrder.scrapByDepartment @key}}
  - 2. Seçim Kurtarılan: {{lookup ../workOrder.salvagedByDepartment @key}}
  - 3. Seçim Kurtarılan: {{lookup ../workOrder.tertiarySalvagedByDepartment @key}}
{{/each}}

Lütfen bu verilere dayanarak aşağıdaki Türkçe çıktı formatını doldur. Analizini yaparken bölümler arasındaki üretim kayıplarını, hurda oranlarını ve genel verimliliği dikkate al.

1.  **Genel Değerlendirme:** İş emrinin genel durumunu 2-3 cümleyle özetle. Hedefe ulaşma durumu, genel verimlilik ve en kritik gözlemini belirt.
2.  **Olumlu Yönler:** İş emrindeki 2-3 başarılı noktayı madde madde yaz. (Örn: "Kovan Tavlama bölümünde hurda oranı %1'in altında.", "İş emri hedefin %95'ini tamamlamış durumda.")
3.  **Geliştirilecek Alanlar ve Riskler:** En çok dikkat çeken 2-3 sorunu veya riski madde madde belirt. Verilere dayalı konuş. (Örn: "Kovan Pres ile Kovan Tavlama arasında %5'lik bir üretim kaybı gözlemleniyor.", "Optik bölümündeki yüksek '2. seçime girecek' adedi, sonraki süreçlerde darboğaz yaratabilir.")
4.  **Önerilen Aksiyonlar:** Tespit ettiğin sorunlara yönelik 1-2 somut ve kısa aksiyon önerisi sun. (Örn: "Kayıp nedeninin tespiti için Kovan Pres ve Tavlama arasındaki süreç incelenmeli.")

Analizini profesyonel, kısa ve net bir dille yap. Çıktıyı, belirtilen JSON formatında ver.`,
});

const analyzeWorkOrderFlow = ai.defineFlow(
  {
    name: 'analyzeWorkOrderFlow',
    inputSchema: WorkOrderAnalysisInputSchema,
    outputSchema: WorkOrderAnalysisOutputSchema,
  },
  async (input) => {
    const { output } = await prompt(input);
    return output!;
  }
);
