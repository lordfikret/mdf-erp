"use client";

import * as React from "react";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";
import { Check, X } from "lucide-react";

// Local input component to prevent page-wide laggy renders
interface CellInputProps {
  value: string;
  onChange: (val: string) => void;
  className?: string;
  isOutOfTolerance?: boolean;
}

const CellInput: React.FC<CellInputProps> = ({
  value,
  onChange,
  className,
  isOutOfTolerance
}) => {
  const [localVal, setLocalVal] = React.useState(value);

  React.useEffect(() => {
    setLocalVal(value);
  }, [value]);

  const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    let v = e.target.value;
    // Shortcuts for quick checks
    if (v.toLowerCase() === "g" || v.toLowerCase() === "y") v = "✔";
    if (v.toLowerCase() === "n" || v.toLowerCase() === "x") v = "X";
    setLocalVal(v);
  };

  const handleBlur = () => {
    if (localVal !== value) {
      onChange(localVal);
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "Enter") {
      (e.target as HTMLInputElement).blur();
    }
  };

  return (
    <input
      type="text"
      value={localVal}
      onChange={handleChange}
      onBlur={handleBlur}
      onKeyDown={handleKeyDown}
      className={cn(
        "w-full h-full text-center border-0 bg-transparent text-[11px] outline-none font-mono focus:bg-indigo-50/60 focus:ring-1 focus:ring-indigo-400 py-0.5 px-1 print:placeholder-transparent",
        isOutOfTolerance && "bg-rose-100 text-rose-600 font-bold dark:bg-rose-950/40",
        className
      )}
      placeholder="-"
    />
  );
};

interface FrUrtFfd02Props {
  activeForm: any;
  onChange: (hour: string, paramKey: string, value: any, extra?: any) => void;
}

export const FrUrtFfd02: React.FC<FrUrtFfd02Props> = ({ activeForm, onChange }) => {
  const isNightShift = activeForm.shift === "Gece";
  
  // Day / Night shift hours
  const hoursList = isNightShift
    ? [
        "20:30", "21:00", "21:30", "22:00", "22:30", "23:00", "23:30", 
        "00:00", "00:30", "01:00", "01:30", "02:00", "02:30", "03:00", "03:30", 
        "04:00", "04:30", "05:00", "05:30", "06:00", "06:30", "07:00", "07:30"
      ]
    : [
        "08:00", "08:30", "09:00", "09:30", "10:00", "10:30", "11:00", "11:30", 
        "12:00", "12:30", "13:00", "13:30", "14:00", "14:30", "15:00", "15:30", 
        "16:00", "16:30", "17:00", "17:30", "18:00", "18:30", "19:00", "19:30", "20:00"
      ];

  return (
    <div className="bg-white text-black p-4 border border-slate-300 rounded shadow-md dark:bg-slate-950 dark:text-slate-100 dark:border-slate-800 print:border-none print:shadow-none print:p-0">
      
      {/* 1. ÜST ANTET TABLOSU */}
      <table className="w-full border-collapse mb-4 text-xs font-sans" style={{ border: "2px solid black" }}>
        <tbody>
          <tr>
            {/* LOGO */}
            <td className="p-2 border border-black text-center" style={{ width: "20%", border: "1px solid black", verticalAlign: "middle" }}>
              <img 
                src="/MEDEF_LOGO.png" 
                alt="Logo" 
                className="mx-auto max-h-[42px] object-contain" 
              />
            </td>
            
            {/* BAŞLIK */}
            <td className="p-2 border border-black text-center" style={{ width: "55%", border: "1px solid black", verticalAlign: "middle" }}>
              <div className="font-bold text-center tracking-wide text-[11px] md:text-[12px] leading-tight">
                <p>0,223 REM PRIMING AND RIVETING QUALITY CONTROL FORM</p>
                <p>0,223 REM KAPSÜL ÇAKMA ve PERÇİNLEME KALİTE KONTROL FORMU</p>
              </div>
            </td>
            
            {/* DOKÜMAN KONTROL BİLGİLERİ */}
            <td className="p-0 border border-black text-[10px]" style={{ width: "25%", border: "1px solid black" }}>
              <table className="w-full border-none">
                <tbody>
                  <tr className="border-b border-black"><td className="p-1 border-r border-black font-semibold" style={{ width: "50%" }}>Dokuman No:</td><td className="p-1 font-mono font-bold">FR-URT-FFD-02</td></tr>
                  <tr className="border-b border-black"><td className="p-1 border-r border-black font-semibold">Revizyon No:</td><td className="p-1">-</td></tr>
                  <tr className="border-b border-black"><td className="p-1 border-r border-black font-semibold">Revizyon Tarihi</td><td className="p-1">-</td></tr>
                  <tr><td className="p-1 border-r border-black font-semibold">Yayım Tarihi:</td><td className="p-1 font-mono">26.03.2025</td></tr>
                </tbody>
              </table>
            </td>
          </tr>
        </tbody>
      </table>

      {/* 2. METADATA DETAY TABLOSU */}
      <table className="w-full border-collapse mb-4 text-[11px] font-sans" style={{ border: "2px solid black" }}>
        <tbody>
          <tr>
            <td className="p-1.5 border border-black bg-slate-50 dark:bg-slate-900 font-bold" style={{ width: "18%", border: "1px solid black" }}>İş Emri No / Work Order No</td>
            <td className="p-1.5 border border-black font-semibold" style={{ width: "32%", border: "1px solid black" }}>
              <input 
                type="text" 
                value={activeForm.workOrderNo || ""} 
                onChange={(e) => onChange("C5", "workOrderNo", e.target.value)}
                className="w-full text-left outline-none border-none bg-transparent font-mono font-bold px-1"
              />
            </td>
            <td className="p-1.5 border border-black bg-slate-50 dark:bg-slate-900 font-bold" style={{ width: "18%", border: "1px solid black" }}>Teknik Resim No / Tech. Draw. No:</td>
            <td className="p-1.5 border border-black font-mono" style={{ width: "32%", border: "1px solid black" }}>{activeForm.techDrawNo || "100115-M09-002-R00"}</td>
          </tr>
          <tr>
            <td className="p-1.5 border border-black bg-slate-50 dark:bg-slate-900 font-bold" style={{ border: "1px solid black" }}>Makine Hattı / Machine Line</td>
            <td className="p-1.5 border border-black font-semibold" style={{ border: "1px solid black" }}>{activeForm.machineName}</td>
            <td className="p-1.5 border border-black bg-slate-50 dark:bg-slate-900 font-bold" style={{ border: "1px solid black" }}>Tarih / Date</td>
            <td className="p-1.5 border border-black font-mono font-bold" style={{ border: "1px solid black" }}>{activeForm.date}</td>
          </tr>
          <tr>
            <td className="p-1.5 border border-black bg-slate-50 dark:bg-slate-900 font-bold" style={{ border: "1px solid black" }}>Ürün Tanımı / Product</td>
            <td className="p-1.5 border border-black font-semibold" style={{ border: "1px solid black" }}>
              <input 
                type="text" 
                value={activeForm.productName || ""} 
                onChange={(e) => onChange("C7", "productName", e.target.value)}
                className="w-full text-left outline-none border-none bg-transparent px-1 font-semibold"
              />
            </td>
            <td className="p-1.5 border border-black bg-slate-50 dark:bg-slate-900 font-bold" style={{ border: "1px solid black" }}>Markalama / Head Stamp</td>
            <td className="p-1.5 border border-black font-semibold" style={{ border: "1px solid black" }}>
              <input 
                type="text" 
                value={activeForm.headStamp || ""} 
                onChange={(e) => onChange("C8", "headStamp", e.target.value)}
                className="w-full text-left outline-none border-none bg-transparent px-1"
              />
            </td>
          </tr>
        </tbody>
      </table>

      {/* 3. ÖLÇÜM TABLOSU */}
      <div className="overflow-x-auto max-w-full">
        <table className="w-full border-collapse text-[10px] font-sans print:w-full" style={{ border: "2px solid black" }}>
          <thead>
            {/* Satır 1: Başlıklar */}
            <tr className="bg-slate-100 dark:bg-slate-900 font-bold text-center border-b border-black">
              <th className="p-1 border border-black text-center" rowSpan={3} style={{ width: "6%", border: "1px solid black" }}>Control Time</th>
              <th className="p-1 border border-black text-center" rowSpan={3} style={{ width: "12%", border: "1px solid black" }}>Primed Case No / Kapsüllü Kovan Takip No</th>
              <th className="p-1 border border-black text-center" rowSpan={3} style={{ width: "10%", border: "1px solid black" }}>Operatör</th>
              <th className="p-1 border border-black text-center" colSpan={2} style={{ width: "8%", border: "1px solid black" }}>Case Gauge / Kovan Mastarı</th>
              <th className="p-1 border border-black text-center" colSpan={2} style={{ width: "8%", border: "1px solid black" }}>Primer Gauge / Kapsül Mastarı</th>
              <th className="p-1 border border-black text-center" colSpan={12} style={{ border: "1px solid black" }}>Primer Depth / Kapsül Derinliği (mm)</th>
              <th className="p-1 border border-black text-center" rowSpan={3} style={{ width: "5%", border: "1px solid black" }}>Camera Control (✔)</th>
              <th className="p-1 border border-black text-center" rowSpan={3} style={{ width: "5%", border: "1px solid black" }}>Visual/ Göz Control (✔)</th>
              <th className="p-1 border border-black text-center" rowSpan={3} style={{ width: "16%", border: "1px solid black" }}>Additional Information / Ek Açıklamalar</th>
            </tr>
            {/* Satır 2: Kolon İndeksleri & GO/NOGO */}
            <tr className="bg-slate-50 dark:bg-slate-800 text-[9px] text-center border-b border-black">
              <th className="p-0.5 border border-black font-bold text-emerald-700 w-[4%]" style={{ border: "1px solid black" }}>GO (✔)</th>
              <th className="p-0.5 border border-black font-bold text-rose-700 w-[4%]" style={{ border: "1px solid black" }}>NOGO (X)</th>
              <th className="p-0.5 border border-black font-bold text-emerald-700 w-[4%]" style={{ border: "1px solid black" }}>GO (✔)</th>
              <th className="p-0.5 border border-black font-bold text-rose-700 w-[4%]" style={{ border: "1px solid black" }}>NOGO (X)</th>
              {Array.from({ length: 12 }).map((_, idx) => (
                <th key={idx} className="p-0.5 border border-black font-semibold w-[2.8%]" style={{ border: "1px solid black" }}>{idx + 1}</th>
              ))}
            </tr>
            {/* Satır 3: Toleranslar */}
            <tr className="bg-slate-50 dark:bg-slate-800 text-[9px] text-center border-b border-black">
              <th className="border border-black" colSpan={4} style={{ border: "1px solid black" }}></th>
              <th className="p-0.5 border border-black font-bold text-indigo-700 bg-indigo-50/40 dark:bg-indigo-950/20" colSpan={12} style={{ border: "1px solid black" }}>
                Min 0,05 - Max 0,20
              </th>
            </tr>
          </thead>
          <tbody>
            {hoursList.map((hour) => {
              const rowData = activeForm.readings?.[hour] || {};
              
              // Helper to map values easily
              const getVal = (key: string) => rowData[key] || "";
              const getDepthVal = (idx: number) => {
                return (rowData.depths && rowData.depths[idx]) ? rowData.depths[idx] : "";
              };

              return (
                <tr key={hour} className="hover:bg-slate-50/50 print:hover:bg-transparent dark:hover:bg-slate-900/30 border-b border-slate-300 dark:border-slate-800" style={{ height: "24px" }}>
                  
                  {/* SAAT */}
                  <td className="border border-black text-center font-bold bg-slate-50 dark:bg-slate-900/40" style={{ border: "1px solid black", verticalAlign: "middle" }}>
                    {hour}
                  </td>
                  
                  {/* KOVAN TAKİP NO */}
                  <td className="border border-black p-0" style={{ border: "1px solid black" }}>
                    <CellInput
                      value={getVal("caseFollowNo")}
                      onChange={(val) => onChange(hour, "caseFollowNo", val)}
                    />
                  </td>
                  
                  {/* OPERATÖR */}
                  <td className="border border-black p-0" style={{ border: "1px solid black" }}>
                    <CellInput
                      value={getVal("operator")}
                      onChange={(val) => onChange(hour, "operator", val)}
                    />
                  </td>
                  
                  {/* KOVAN MASTARI GO */}
                  <td className="border border-black p-0 text-center" style={{ border: "1px solid black", verticalAlign: "middle" }}>
                    <button
                      type="button"
                      onClick={() => onChange(hour, "caseGaugeGo", !rowData.caseGaugeGo)}
                      className={cn(
                        "h-5 w-5 rounded border flex items-center justify-center mx-auto transition-all no-print",
                        rowData.caseGaugeGo ? "bg-emerald-100 border-emerald-400 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-400" : "border-slate-200"
                      )}
                    >
                      {rowData.caseGaugeGo && <Check className="h-3 w-3 stroke-[3]" />}
                    </button>
                    <span className="only-print hidden">{rowData.caseGaugeGo ? "✔" : ""}</span>
                  </td>

                  {/* KOVAN MASTARI NOGO */}
                  <td className="border border-black p-0 text-center" style={{ border: "1px solid black", verticalAlign: "middle" }}>
                    <button
                      type="button"
                      onClick={() => onChange(hour, "caseGaugeNoGo", !rowData.caseGaugeNoGo)}
                      className={cn(
                        "h-5 w-5 rounded border flex items-center justify-center mx-auto transition-all no-print",
                        rowData.caseGaugeNoGo ? "bg-rose-100 border-rose-400 text-rose-700 dark:bg-rose-950 dark:text-rose-400" : "border-slate-200"
                      )}
                    >
                      {rowData.caseGaugeNoGo && <X className="h-3 w-3 stroke-[3]" />}
                    </button>
                    <span className="only-print hidden">{rowData.caseGaugeNoGo ? "✔" : ""}</span>
                  </td>

                  {/* KAPSÜL MASTARI GO */}
                  <td className="border border-black p-0 text-center" style={{ border: "1px solid black", verticalAlign: "middle" }}>
                    <button
                      type="button"
                      onClick={() => onChange(hour, "primerGaugeGo", !rowData.primerGaugeGo)}
                      className={cn(
                        "h-5 w-5 rounded border flex items-center justify-center mx-auto transition-all no-print",
                        rowData.primerGaugeGo ? "bg-emerald-100 border-emerald-400 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-400" : "border-slate-200"
                      )}
                    >
                      {rowData.primerGaugeGo && <Check className="h-3 w-3 stroke-[3]" />}
                    </button>
                    <span className="only-print hidden">{rowData.primerGaugeGo ? "✔" : ""}</span>
                  </td>

                  {/* KAPSÜL MASTARI NOGO */}
                  <td className="border border-black p-0 text-center" style={{ border: "1px solid black", verticalAlign: "middle" }}>
                    <button
                      type="button"
                      onClick={() => onChange(hour, "primerGaugeNoGo", !rowData.primerGaugeNoGo)}
                      className={cn(
                        "h-5 w-5 rounded border flex items-center justify-center mx-auto transition-all no-print",
                        rowData.primerGaugeNoGo ? "bg-rose-100 border-rose-400 text-rose-700 dark:bg-rose-950 dark:text-rose-400" : "border-slate-200"
                      )}
                    >
                      {rowData.primerGaugeNoGo && <X className="h-3 w-3 stroke-[3]" />}
                    </button>
                    <span className="only-print hidden">{rowData.primerGaugeNoGo ? "✔" : ""}</span>
                  </td>

                  {/* 12 ADET KAPSÜL DERİNLİĞİ */}
                  {Array.from({ length: 12 }).map((_, idx) => {
                    const depthVal = getDepthVal(idx);
                    const parsed = parseFloat(String(depthVal).replace(",", "."));
                    const isOutOfTolerance = !isNaN(parsed) && (parsed < 0.05 || parsed > 0.20);
                    
                    return (
                      <td key={idx} className="border border-black p-0" style={{ border: "1px solid black" }}>
                        <CellInput
                          value={depthVal}
                          onChange={(val) => onChange(hour, "depths", { index: idx, val })}
                          isOutOfTolerance={isOutOfTolerance}
                        />
                      </td>
                    );
                  })}

                  {/* KAMERA KONTROL */}
                  <td className="border border-black p-0 text-center" style={{ border: "1px solid black", verticalAlign: "middle" }}>
                    <button
                      type="button"
                      onClick={() => onChange(hour, "cameraControl", !rowData.cameraControl)}
                      className={cn(
                        "h-5 w-5 rounded border flex items-center justify-center mx-auto transition-all no-print",
                        rowData.cameraControl ? "bg-emerald-100 border-emerald-400 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-400" : "border-slate-200"
                      )}
                    >
                      {rowData.cameraControl && <Check className="h-3 w-3 stroke-[3]" />}
                    </button>
                    <span className="only-print hidden">{rowData.cameraControl ? "✔" : ""}</span>
                  </td>

                  {/* GÖZ KONTROL */}
                  <td className="border border-black p-0 text-center" style={{ border: "1px solid black", verticalAlign: "middle" }}>
                    <button
                      type="button"
                      onClick={() => onChange(hour, "visualControl", !rowData.visualControl)}
                      className={cn(
                        "h-5 w-5 rounded border flex items-center justify-center mx-auto transition-all no-print",
                        rowData.visualControl ? "bg-emerald-100 border-emerald-400 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-400" : "border-slate-200"
                      )}
                    >
                      {rowData.visualControl && <Check className="h-3 w-3 stroke-[3]" />}
                    </button>
                    <span className="only-print hidden">{rowData.visualControl ? "✔" : ""}</span>
                  </td>

                  {/* EK AÇIKLAMALAR */}
                  <td className="border border-black p-0 text-center" style={{ border: "1px solid black" }}>
                    <input
                      type="text"
                      value={getVal("notes")}
                      onChange={(e) => onChange(hour, "notes", e.target.value)}
                      className="w-full h-full border-none bg-transparent outline-none px-2 text-[10px] text-left"
                      placeholder="..."
                    />
                  </td>

                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

    </div>
  );
};
