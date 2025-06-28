"use client"

import * as React from "react"
import { format } from "date-fns"
import { tr } from "date-fns/locale"
import { Calendar as CalendarIcon, Download } from "lucide-react"
import { DateRange } from "react-day-picker"

import { cn } from "@/lib/utils"
import { Button } from "@/components/ui/button"
import { Calendar } from "@/components/ui/calendar"
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover"
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card"
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table"

export default function ReportsPage() {
  const [date, setDate] = React.useState<DateRange | undefined>({
    from: new Date(2024, 0, 20),
    to: new Date(),
  })

  return (
    <div className="flex flex-col gap-8">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-3xl font-bold">Raporlar</h1>
          <p className="text-muted-foreground">
            Üretim verilerini analiz edin ve dışa aktarın.
          </p>
        </div>
        <div className="flex gap-2">
          <Popover>
            <PopoverTrigger asChild>
              <Button
                id="date"
                variant={"outline"}
                className={cn(
                  "w-[300px] justify-start text-left font-normal",
                  !date && "text-muted-foreground"
                )}
              >
                <CalendarIcon className="mr-2 h-4 w-4" />
                {date?.from ? (
                  date.to ? (
                    <>
                      {format(date.from, "LLL dd, y", { locale: tr })} -{" "}
                      {format(date.to, "LLL dd, y", { locale: tr })}
                    </>
                  ) : (
                    format(date.from, "LLL dd, y", { locale: tr })
                  )
                ) : (
                  <span>Tarih aralığı seçin</span>
                )}
              </Button>
            </PopoverTrigger>
            <PopoverContent className="w-auto p-0" align="end">
              <Calendar
                initialFocus
                mode="range"
                defaultMonth={date?.from}
                selected={date}
                onSelect={setDate}
                numberOfMonths={2}
                locale={tr}
              />
            </PopoverContent>
          </Popover>
          <Button>
            <Download className="mr-2 h-4 w-4" />
            Excel'e Aktar
          </Button>
        </div>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Aylık Üretim Raporu</CardTitle>
          <CardDescription>
            Seçilen tarih aralığındaki üretim verileri.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Makine</TableHead>
                <TableHead className="text-right">Üretilen Adet</TableHead>
                <TableHead className="text-right">Fire Oranı</TableHead>
                <TableHead className="text-right">Verimlilik</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {[
                { name: "CNC Torna 1", quantity: "22,450", scrap: "1.2%", efficiency: "95%" },
                { name: "Pres Makinesi 3", quantity: "15,120", scrap: "0.8%", efficiency: "98%" },
                { name: "Lazer Kesim", quantity: "8,900", scrap: "0.5%", efficiency: "99%" },
                { name: "Abkant Pres", quantity: "31,800", scrap: "2.1%", efficiency: "92%" },
                { name: "Enjeksiyon Makinesi", quantity: "55,600", scrap: "3.5%", efficiency: "90%" },
              ].map((item) => (
                <TableRow key={item.name}>
                  <TableCell className="font-medium">{item.name}</TableCell>
                  <TableCell className="text-right">{item.quantity}</TableCell>
                  <TableCell className="text-right">{item.scrap}</TableCell>
                  <TableCell className="text-right text-primary font-semibold">{item.efficiency}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </CardContent>
      </Card>
    </div>
  )
}
