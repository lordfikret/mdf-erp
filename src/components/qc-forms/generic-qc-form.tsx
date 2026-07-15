"use client";

import * as React from "react";
import { cn } from "@/lib/utils";
import { Info, Check, X } from "lucide-react";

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

interface GenericQcFormProps {
  activeForm: any;
  definition: any;
  onChange: (hour: string, paramKey: string, value: any) => void;
}

export const GenericQcForm: React.FC<GenericQcFormProps> = ({ activeForm, definition, onChange }) => {
  // Vardiya saatleri
  const hoursList = 
    activeForm.shift === "Akşam"
      ? [ "16:00", "17:00", "18:00", "19:00", "20:00", "21:00", "22:00", "23:00", "00:00" ]
      : activeForm.shift === "Gece"
        ? [ "00:00", "01:00", "02:00", "03:00", "04:00", "05:00", "06:00", "07:00", "08:00" ]
        : [ "08:00", "09:00", "10:00", "11:00", "12:00", "13:00", "14:00", "15:00", "16:00" ];

  const parameters = definition.parameters || [];

  const minTableWidth = React.useMemo(() => {
    let width = 80;
    parameters.forEach((p: any) => {
      if (p.type === "number_array") {
        width += (p.count || 1) * 45;
      } else if (p.type === "go_nogo") {
        width += 140;
      } else {
        width += 130;
      }
    });
    return Math.max(width, 1000);
  }, [parameters]);

  return (
    <div className="bg-white text-black p-4 border border-slate-300 rounded shadow-md dark:bg-slate-950 dark:text-slate-100 dark:border-slate-800 print:border-none print:shadow-none print:p-0 overflow-x-auto w-full">
      {/* 1. ÜST ANTET TABLOSU */}
      <table className="w-full border-collapse mb-4 text-xs font-sans" style={{ border: "2px solid black", minWidth: "800px" }}>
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
            <td className="p-2 border border-black text-center col-span-2" style={{ width: "55%", border: "1px solid black", verticalAlign: "middle" }}>
              <h2 className="text-sm font-bold tracking-wide uppercase">{definition.documentName}</h2>
              <div className="text-[10px] text-muted-foreground mt-1">Ürün: {definition.productName || "0,223 REM"}</div>
            </td>

            {/* DOKÜMAN DETAYI */}
            <td className="p-1 border border-black text-left text-[9px] font-mono" style={{ width: "25%", border: "1px solid black" }}>
              <div className="border-b border-black pb-0.5">Doküman No: <span className="font-bold">{definition.documentNo}</span></div>
              <div className="border-b border-black py-0.5">Revizyon Tarihi: <span>{definition.revisionDate || "-"}</span></div>
              <div className="border-b border-black py-0.5">Revizyon No: <span>{definition.revisionNo || "00"}</span></div>
              <div className="pt-0.5">Yayım Tarihi: <span>{definition.releaseDate || "-"}</span></div>
            </td>
          </tr>
        </tbody>
      </table>

      {/* 2. FORM ÜST BİLGİLERİ */}
      <table className="w-full border-collapse mb-4 text-[10px] font-sans min-w-[800px]" style={{ border: "1px solid black" }}>
        <tbody>
          <tr className="bg-slate-50 dark:bg-slate-900/20">
            <td className="p-1.5 border border-black font-semibold" style={{ width: "12%" }}>İş Emri No:</td>
            <td className="p-1.5 border border-black font-mono">{activeForm.workOrderNo || "—"}</td>
            <td className="p-1.5 border border-black font-semibold" style={{ width: "12%" }}>Tarih:</td>
            <td className="p-1.5 border border-black font-mono">{activeForm.date}</td>
            <td className="p-1.5 border border-black font-semibold" style={{ width: "12%" }}>Vardiya:</td>
            <td className="p-1.5 border border-black">{activeForm.shift}</td>
            <td className="p-1.5 border border-black font-semibold" style={{ width: "12%" }}>Makine:</td>
            <td className="p-1.5 border border-black font-semibold">{activeForm.machineName || "—"}</td>
          </tr>
        </tbody>
      </table>

      {/* 3. VERİ GİRİŞ TABLOSU */}
      <div className="w-full overflow-x-auto">
        <table className="w-full border-collapse text-[10px] font-sans" style={{ border: "2px solid black", minWidth: `${minTableWidth}px` }}>
          <thead>
            {/* Ana Başlık Satırı */}
            <tr className="bg-slate-100 dark:bg-slate-800 text-center font-bold border-b border-black">
              <th className="p-2 border border-black" style={{ width: "60px" }} rowSpan={2}>KONTROL SAATİ</th>
              {parameters.map((p: any) => {
                const count = p.type === "number_array" ? (p.count || 1) : 1;
                return (
                  <th key={p.key} className="p-2 border border-black" colSpan={count} rowSpan={p.type === "number_array" ? 1 : 2}>
                    {p.name}
                    {p.type === "number_array" && p.min && p.max && (
                      <div className="text-[8px] text-indigo-600 dark:text-indigo-400 font-mono mt-0.5">
                        Limit: {p.min} - {p.max}
                      </div>
                    )}
                  </th>
                );
              })}
            </tr>
            {/* Alt Başlık Satırı (Sadece ölçüm serileri için 1, 2, 3... yazar) */}
            <tr className="bg-slate-50 dark:bg-slate-900/50 text-center font-bold border-b border-black">
              {parameters.map((p: any) => {
                if (p.type !== "number_array") return null;
                const count = p.count || 1;
                return Array.from({ length: count }).map((_, i) => (
                  <th key={`${p.key}_sub_${i}`} className="p-1 border border-black text-[9px] font-mono w-[35px]">
                    {i + 1}
                  </th>
                ));
              })}
            </tr>
          </thead>
          <tbody>
            {hoursList.map((hour) => {
              const reading = activeForm.readings?.[hour] || {};
              return (
                <tr key={hour} className="hover:bg-slate-50/50 dark:hover:bg-slate-900/10 text-center border-b border-slate-300">
                  {/* SAAT */}
                  <td className="p-1.5 border border-black font-bold font-mono bg-slate-50 dark:bg-slate-900/30">
                    {hour}
                  </td>
                  
                  {/* PARAMETRELER */}
                  {parameters.map((p: any) => {
                    const val = reading[p.key];

                    // 1. ÖLÇÜM SERİSİ
                    if (p.type === "number_array") {
                      const count = p.count || 1;
                      const valArray = val || Array(count).fill("");
                      return Array.from({ length: count }).map((_, i) => {
                        const cellVal = valArray[i] || "";
                        const isOutOfRange = p.min && p.max && cellVal !== "" && (parseFloat(cellVal) < parseFloat(p.min) || parseFloat(cellVal) > parseFloat(p.max));
                        return (
                          <td key={`${p.key}_cell_${i}`} className="border border-black p-0 w-[35px] h-7 bg-white dark:bg-slate-950">
                            <CellInput
                              value={cellVal}
                              onChange={(newVal) => {
                                const newArray = [...valArray];
                                newArray[i] = newVal;
                                onChange(hour, p.key, newArray);
                              }}
                              isOutOfTolerance={isOutOfRange}
                            />
                          </td>
                        );
                      });
                    }

                    // 2. GO/NOGO SEÇİMİ
                    if (p.type === "go_nogo") {
                      return (
                        <td key={p.key} className="border border-black p-1 h-8 w-[120px] bg-slate-50/30 dark:bg-slate-900/10 text-center">
                          <div className="flex rounded bg-slate-200/80 p-0.5 w-full h-6 print:hidden dark:bg-slate-800">
                            <button
                              type="button"
                              onClick={() => onChange(hour, p.key, val === "GO" ? "" : "GO")}
                              className={cn(
                                "flex-1 flex items-center justify-center rounded text-[9px] font-extrabold transition-all",
                                val === "GO" 
                                  ? "bg-emerald-600 text-white shadow-sm" 
                                  : "text-emerald-700 hover:bg-emerald-50 dark:text-emerald-400 dark:hover:bg-emerald-950/20"
                              )}
                            >
                              GO
                            </button>
                            <button
                              type="button"
                              onClick={() => onChange(hour, p.key, val === "NOGO" ? "" : "NOGO")}
                              className={cn(
                                "flex-1 flex items-center justify-center rounded text-[9px] font-extrabold transition-all",
                                val === "NOGO" 
                                  ? "bg-rose-600 text-white shadow-sm" 
                                  : "text-rose-700 hover:bg-rose-50 dark:text-rose-400 dark:hover:bg-rose-950/20"
                              )}
                            >
                              NO GO
                            </button>
                          </div>
                          <span className="hidden print:inline font-extrabold text-[11px]">
                            {val === "GO" ? "✔ GO" : val === "NOGO" ? "✖ NO GO" : "—"}
                          </span>
                        </td>
                      );
                    }

                    // 3. ONAY KUTUSU (BOOLEAN)
                    if (p.type === "boolean") {
                      return (
                        <td key={p.key} className="border border-black p-1 h-7 text-center bg-white dark:bg-slate-950">
                          <div className="print:hidden">
                            <input
                              type="checkbox"
                              checked={!!val}
                              onChange={(e) => onChange(hour, p.key, e.target.checked)}
                              className="h-3.5 w-3.5 rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
                            />
                          </div>
                          <span className="hidden print:inline font-bold text-xs">
                            {val ? "✔" : "—"}
                          </span>
                        </td>
                      );
                    }

                    // 4. METİN GİRİŞİ (TEXT)
                    return (
                      <td key={p.key} className="border border-black p-0 h-7 bg-white dark:bg-slate-950 min-w-[120px]">
                        <CellInput
                          value={val || ""}
                          onChange={(newVal) => onChange(hour, p.key, newVal)}
                        />
                      </td>
                    );
                  })}
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
};
