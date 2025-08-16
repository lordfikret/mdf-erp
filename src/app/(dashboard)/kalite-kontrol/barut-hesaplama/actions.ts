'use server';

import { z } from 'zod';
import { analyzePowderCharge, type PowderChargeAnalysisInput, type PowderChargeAnalysisOutput } from "@/ai/flows/analyze-powder-charge-flow";

const formSchema = z.object({
  targetPressure: z.coerce.number().min(1, "Lütfen geçerli bir basınç girin."),
  targetVelocity: z.coerce.number().min(1, "Lütfen geçerli bir hız girin."),
  ballisticReport: z.string().min(50, "Balistik raporu en az 50 karakter olmalıdır."),
});

export async function runPowderChargeAnalysis(input: PowderChargeAnalysisInput): Promise<PowderChargeAnalysisOutput> {
  try {
    const validatedInput = formSchema.parse(input);
    const result = await analyzePowderCharge(validatedInput);
    return result;
  } catch (error: any) {
    if (error instanceof z.ZodError) {
        throw new Error(`Veri doğrulama hatası: ${error.errors.map(e => e.message).join(', ')}`);
    }
    console.error("Error running powder charge analysis:", error);
    throw new Error(error.message || "Yapay zeka analizi sırasında bir hata oluştu.");
  }
}
