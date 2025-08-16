
'use server';
/**
 * @fileOverview An AI agent for calculating projectile powder charge based on ballistic reports.
 *
 * - analyzePowderCharge - A function that handles the powder charge analysis process.
 * - PowderChargeAnalysisInput - The input type for the analyzePowderCharge function.
 * - PowderChargeAnalysisOutput - The return type for the analyzePowderCharge function.
 */

import { ai } from '@/ai/genkit';
import { z } from 'zod';

const PowderChargeAnalysisInputSchema = z.object({
  ballisticReport: z.string().describe('The full text of the ballistic test report. This report contains data from previous tests, including powder weights used, and the resulting average velocity and pressure. It may contain multiple sections for different machines or test setups.'),
  targetPressure: z.number().describe('The desired target pressure in bars.'),
  targetVelocity: z.number().describe('The desired target velocity in m/s.'),
});
export type PowderChargeAnalysisInput = z.infer<typeof PowderChargeAnalysisInputSchema>;

const PowderChargeAnalysisOutputSchema = z.object({
  recommendedPowderWeight: z.string().describe("The recommended powder weight in grams to achieve the target velocity and pressure. Should be a string with 3 decimal places, e.g., '4.520 gr' or a range like '0.368 - 0.370 gr'."),
  keyFindings: z.array(z.string()).describe("A list of 2-4 important and actionable findings from the ballistic report analysis. It should include a step-by-step reasoning for the recommendation. Examples: 'Mevcut genel ortalama hızınız 368,4 m/s.', 'Hedef hızınız 380 m/s → Yani +11,6 m/s artış istiyorsunuz.', 'Rapordaki verilere göre, 0.004 gr barut farkı hızda yaklaşık 1–3 m/s değişiklik yaratıyor.', 'Gerekli 11,6 m/s artış için tahmini olarak 0,018–0,020 gr barut artışı gerekmektedir.'"),
});
export type PowderChargeAnalysisOutput = z.infer<typeof PowderChargeAnalysisOutputSchema>;


export async function analyzePowderCharge(input: PowderChargeAnalysisInput): Promise<PowderChargeAnalysisOutput> {
  return analyzePowderChargeFlow(input);
}

const prompt = ai.definePrompt({
  name: 'powderChargeAnalysisPrompt',
  input: { schema: PowderChargeAnalysisInputSchema },
  output: { schema: PowderChargeAnalysisOutputSchema },
  prompt: `Sen, balistik ve mühimmat uzmanı bir mühendissin. Görevin, sana verilen balistik test raporunu analiz ederek, hedeflenen basınç ve hız değerlerine ulaşmak için gereken barut hakkını (gram cinsinden) hesaplamaktır.

**Analiz Adımları:**

1.  **Raporu İncele:** Aşağıdaki balistik raporunu dikkatlice oku. Rapor birden fazla makine veya istasyon içerebilir. "Overall statistics" (Genel İstatistikler) bölümündeki ortalama basınç (Pchamber) ve ortalama hız (v16) değerlerini tespit et.
2.  **Hedeflerle Karşılaştır:** Tespit ettiğin genel ortalama değerleri, kullanıcının belirttiği hedeflerle karşılaştır.
    -   Hedef Basınç: {{targetPressure}} bar
    -   Hedef Hız: {{targetVelocity}} m/s
3.  **Etki Analizi Yap:** Rapordaki her bir test bölümünü (örn: OTO-1-SOL, OTO-1-SAĞ) incele. Her bölümdeki barut gramajı (GR) ile o bölümün ortalama hızı (Avg Velocity) arasındaki ilişkiyi analiz et. Barut miktarındaki küçük değişikliklerin hızı ne kadar etkilediğini gözlemle.
4.  **Hesaplama ve Mantık Yürütme:**
    *   Hedeflenen hıza ulaşmak için kaç m/s'lik bir artış veya azalış gerektiğini belirt.
    *   Etki analizinden yola çıkarak, 1 m/s'lik hız değişimi için yaklaşık ne kadar barut gerektiğini hesapla.
    *   Toplam gereken hız değişimi için ne kadar toplam barut hakkı değişikliği gerektiğini hesapla.
5.  **Sonuçları Formatla:** Hesapladığın sonucu ve analizinden elde ettiğin önemli bulguları aşağıdaki JSON formatında çıktı olarak ver.

**Analiz Edilecek Balistik Raporu:**
\`\`\`
{{ballisticReport}}
\`\`\`

**Önemli Notlar:**
*   Çıktıdaki barut hakkı gram cinsinden ve 3 ondalık basamaklı bir metin olmalıdır. Eğer bir aralık mantıklıysa, "0.368 - 0.370 gr" gibi bir aralık ver.
*   "Önemli Tespitler" (keyFindings) bölümüne, analizinin mantık adımlarını madde madde ekle. Örneğin:
    *   "Mevcut genel ortalama hızınız rapordaki 'Overall statistics' bölümüne göre XXX m/s'dir."
    *   "Hedef hızınız YYY m/s → Bu, ZZZ m/s'lik bir artış/azalış gerektiriyor."
    *   "Rapordaki testlere göre, AA gr barut değişikliği hızda ortalama BB m/s'lik bir etki yaratıyor."
    *   "Bu verilere göre, hedeflenen hıza ulaşmak için yaklaşık olarak CC gr'lık bir barut artışı/azalışı denenmelidir."
`,
});

const analyzePowderChargeFlow = ai.defineFlow(
  {
    name: 'analyzePowderChargeFlow',
    inputSchema: PowderChargeAnalysisInputSchema,
    outputSchema: PowderChargeAnalysisOutputSchema,
  },
  async (input) => {
    const { output } = await prompt(input);
    return output!;
  }
);
