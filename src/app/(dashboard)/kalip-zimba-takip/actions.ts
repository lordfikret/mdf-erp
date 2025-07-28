'use server';

import { analyzeMoldUsage, type MoldAnalysisInput, type MoldAnalysisOutput } from "@/ai/flows/analyze-mold-usage-flow";

export async function runMoldUsageAnalysis(input: MoldAnalysisInput): Promise<MoldAnalysisOutput> {
  try {
    const result = await analyzeMoldUsage(input);
    return result;
  } catch (error) {
    console.error("Error running mold usage analysis:", error);
    throw new Error("Yapay zeka analizi sırasında bir hata oluştu.");
  }
}
