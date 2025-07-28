'use server';

import { analyzeWorkOrder, type WorkOrderAnalysisInput, type WorkOrderAnalysisOutput } from "@/ai/flows/analyze-work-order-flow";

export async function runWorkOrderAnalysis(input: WorkOrderAnalysisInput): Promise<WorkOrderAnalysisOutput> {
  try {
    const result = await analyzeWorkOrder(input);
    return result;
  } catch (error) {
    console.error("Error running work order analysis:", error);
    throw new Error("Yapay zeka analizi sırasında bir hata oluştu.");
  }
}
