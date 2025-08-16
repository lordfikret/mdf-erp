'use server';

import { analyzePowderCharge, type PowderChargeAnalysisInput, type PowderChargeAnalysisOutput } from "@/ai/flows/analyze-powder-charge-flow";

export async function runPowderChargeAnalysis(input: PowderChargeAnalysisInput): Promise<PowderChargeAnalysisOutput> {
  try {
    const result = await analyzePowderCharge(input);
    return result;
  } catch (error) {
    console.error("Error running powder charge analysis:", error);
    throw new Error("Yapay zeka analizi sırasında bir hata oluştu.");
  }
}
