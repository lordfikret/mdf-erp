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
  ballisticReport: z.string().describe('The full text of the ballistic test report. This report contains data from previous tests, including powder weights used, and the resulting average velocity and pressure.'),
  targetPressure: z.number().describe('The desired target pressure in bars.'),
  targetVelocity: z.number().describe('The desired target velocity in m/s.'),
});
export type PowderChargeAnalysisInput = z.infer<typeof PowderChargeAnalysisInputSchema>;

const PowderChargeAnalysisOutputSchema = z.object({
  recommendedPowderWeight: z.string().describe("The recommended powder weight in grams to achieve the target velocity and pressure. Should be a string with 3 decimal places, e.g., '4.520 gr'."),
  keyFindings: z.array(z.string()).describe("A list of 2-4 important and actionable findings from the ballistic report analysis. Examples: 'The current average pressure of X is Y% below the target.', 'To increase velocity by Z m/s, an estimated increase of A gr in powder is needed.'"),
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

1.  **Raporu İncele:** Aşağıdaki balistik raporunu dikkatlice oku. Rapordaki mevcut ortalama basınç, ortalama hız ve bu sonuçları elde etmek için kullanılan barut hakkı (gramaj) değerlerini tespit et.
2.  **Hedeflerle Karşılaştır:** Tespit ettiğin mevcut değerleri, kullanıcının belirttiği hedeflerle karşılaştır.
    -   Hedef Basınç: {{targetPressure}} bar
    -   Hedef Hız: {{targetVelocity}} m/s
3.  **Hesaplama Yap:** Mevcut veriler ve hedefler arasındaki farka dayanarak bir orantı kur. Hız ve basıncın barut miktarıyla doğru orantılı olduğunu varsay. Hedeflenen hıza ve basınca ulaşmak için ne kadar barut eklenmesi veya çıkarılması gerektiğini hesapla. Güvenlik ve stabilite için, genellikle hızdaki değişikliğe odaklanarak birincil hesaplamayı yap.
4.  **Sonuçları Formatla:** Hesapladığın sonucu ve analizinden elde ettiğin önemli bulguları aşağıdaki JSON formatında çıktı olarak ver.

**Analiz Edilecek Balistik Raporu:**
\`\`\`
{{ballisticReport}}
\`\`\`

**Önemli Notlar:**
*   Çıktıdaki barut hakkı gram cinsinden ve 3 ondalık basamaklı bir metin olmalıdır (örn: "4.520 gr").
*   "Önemli Tespitler" bölümüne, analizinle ilgili kısa, net ve eyleme geçirilebilir 2-4 madde ekle. Örneğin: "Mevcut ortalama hız, hedefin 15 m/s altında.", "Basıncı hedefe yaklaştırmak için barut miktarında yaklaşık %X'lik bir artış gerekiyor." gibi.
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
