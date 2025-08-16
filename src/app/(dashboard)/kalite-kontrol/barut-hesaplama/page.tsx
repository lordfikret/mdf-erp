
"use client"

import * as React from "react"
import { useForm } from "react-hook-form"

import { Button } from "@/components/ui/button"
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { Textarea } from "@/components/ui/textarea"
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from "@/components/ui/form"
import { useToast } from "@/hooks/use-toast"
import { BrainCircuit, Loader2, Sparkles } from "lucide-react"
import { runPowderChargeAnalysis } from "./actions"
import type { PowderChargeAnalysisOutput, PowderChargeAnalysisInput } from "@/ai/flows/analyze-powder-charge-flow"
import { Label } from "@/components/ui/label"

export default function BarutHesaplamaPage() {
    const { toast } = useToast()
    const [isLoading, setIsLoading] = React.useState(false)
    const [analysisResult, setAnalysisResult] = React.useState<PowderChargeAnalysisOutput | null>(null)

    const form = useForm<PowderChargeAnalysisInput>({
        defaultValues: {
            targetPressure: '' as any,
            targetVelocity: '' as any,
            ballisticReport: "",
        },
    })

    async function onSubmit(values: PowderChargeAnalysisInput) {
        setIsLoading(true)
        setAnalysisResult(null)
        try {
            const result = await runPowderChargeAnalysis(values)
            setAnalysisResult(result)
        } catch (error: any) {
            console.error(error)
            toast({
                title: "Analiz Başarısız",
                description: error.message || "Yapay zeka analizi sırasında bir hata oluştu.",
                variant: "destructive",
            })
        } finally {
            setIsLoading(false)
        }
    }

  return (
    <div className="space-y-8">
        <Card>
            <Form {...form}>
            <form onSubmit={form.handleSubmit(onSubmit)}>
            <CardHeader>
                <CardTitle>Yapay Zeka Destekli Barut Hakkı Hesaplayıcı</CardTitle>
                <CardDescription>
                Hedef basınç, hız ve mevcut balistik raporunu girerek önerilen barut gramajını hesaplayın.
                </CardDescription>
            </CardHeader>
            <CardContent className="space-y-6">
                 <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                    <FormField
                        control={form.control}
                        name="targetPressure"
                        render={({ field }) => (
                            <FormItem>
                            <FormLabel>İstenilen Basınç (bar)</FormLabel>
                            <FormControl>
                                <Input type="number" placeholder="örn: 3000" {...field} onChange={e => field.onChange(parseFloat(e.target.value) || 0)} />
                            </FormControl>
                            <FormMessage />
                            </FormItem>
                        )}
                        />
                    <FormField
                        control={form.control}
                        name="targetVelocity"
                        render={({ field }) => (
                            <FormItem>
                            <FormLabel>İstenilen Hız (m/s)</FormLabel>
                            <FormControl>
                                <Input type="number" placeholder="örn: 550" {...field} onChange={e => field.onChange(parseFloat(e.target.value) || 0)} />
                            </FormControl>
                            <FormMessage />
                            </FormItem>
                        )}
                        />
                </div>
                <FormField
                    control={form.control}
                    name="ballisticReport"
                    render={({ field }) => (
                        <FormItem>
                        <FormLabel>Test Yapılan Balistik Raporu</FormLabel>
                        <FormControl>
                            <Textarea
                            placeholder="Balistik raporunun tüm metnini buraya yapıştırın. Rapor, kullanılan barut gramajı, ortalama basınç ve ortalama hız verilerini içermelidir."
                            className="min-h-[250px]"
                            {...field}
                            />
                        </FormControl>
                        <FormMessage />
                        </FormItem>
                    )}
                    />
            </CardContent>
            <CardFooter>
                 <Button type="submit" disabled={isLoading}>
                    {isLoading ? (
                        <>
                            <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                            Analiz Ediliyor...
                        </>
                    ) : (
                        <>
                            <BrainCircuit className="mr-2 h-4 w-4" />
                            Hesapla
                        </>
                    )}
                </Button>
            </CardFooter>
            </form>
            </Form>
        </Card>

        {analysisResult && (
             <Card>
                <CardHeader>
                    <CardTitle className="flex items-center gap-2">
                        <Sparkles className="text-primary h-6 w-6" />
                        Analiz Sonuçları
                    </CardTitle>
                    <CardDescription>
                        Yapay zeka tarafından yapılan analiz ve öneriler.
                    </CardDescription>
                </CardHeader>
                <CardContent className="space-y-6">
                     <div className="space-y-2 text-center">
                        <Label>Önerilen Barut Hakkı</Label>
                        <p className="text-4xl font-bold text-primary tracking-wider bg-primary/10 py-4 rounded-lg">
                           {analysisResult.recommendedPowderWeight}
                        </p>
                    </div>
                     <div className="space-y-2">
                        <Label>Önemli Tespitler</Label>
                        <ul className="space-y-2 list-disc list-inside bg-muted/50 p-4 rounded-md text-sm text-muted-foreground">
                            {analysisResult.keyFindings.map((finding, index) => (
                                <li key={index}>{finding}</li>
                            ))}
                        </ul>
                    </div>
                </CardContent>
            </Card>
        )}
    </div>
  )
}
