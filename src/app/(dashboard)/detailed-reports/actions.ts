'use server';

import { analyzeProduction, type ProductionAnalysisInput, type ProductionAnalysisOutput } from "@/ai/flows/analyze-production-flow";

export async function runProductionAnalysis(input: ProductionAnalysisInput): Promise<ProductionAnalysisOutput> {
  try {
    const result = await analyzeProduction(input);
    return result;
  } catch (error) {
    console.error("Error running production analysis:", error);
    throw new Error("Yapay zeka analizi sırasında bir hata oluştu.");
  }
}
