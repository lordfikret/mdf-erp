"use client";

import * as React from "react";
import { cn } from "@/lib/utils";
import { Check, X, Clock } from "lucide-react";

/* ─────────────────────────────────────────────
   Performanslı Hücre Input Bileşeni
   ───────────────────────────────────────────── */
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
        "w-full h-full text-center border-0 bg-transparent text-[11px] outline-none font-mono",
        "focus:bg-blue-50/50 focus:ring-2 focus:ring-blue-400/30 focus:rounded",
        "py-1 px-1 transition-all duration-200",
        "print:placeholder-transparent print:focus:bg-transparent print:focus:ring-0",
        isOutOfTolerance && "bg-red-50/80 text-red-600 font-bold dark:bg-red-950/30 dark:text-red-400",
        className
      )}
      placeholder="—"
    />
  );
};

/* ─────────────────────────────────────────────
   Toggle Check — Apple Style
   ───────────────────────────────────────────── */
interface ToggleCheckProps {
  checked: boolean;
  onChange: () => void;
  variant?: "go" | "nogo" | "default";
}

const ToggleCheck: React.FC<ToggleCheckProps> = ({ checked, onChange, variant = "default" }) => {
  const styles = {
    go: {
      active: "bg-emerald-500 border-emerald-500 text-white shadow-sm dark:bg-emerald-500",
      inactive: "border-slate-300/70 bg-white hover:border-emerald-400 dark:border-slate-600 dark:bg-slate-800 dark:hover:border-emerald-500",
      icon: <Check className="h-2.5 w-2.5 stroke-[3]" />,
      printText: "✔"
    },
    nogo: {
      active: "bg-red-500 border-red-500 text-white shadow-sm dark:bg-red-500",
      inactive: "border-slate-300/70 bg-white hover:border-red-400 dark:border-slate-600 dark:bg-slate-800 dark:hover:border-red-500",
      icon: <X className="h-2.5 w-2.5 stroke-[3]" />,
      printText: "✖"
    },
    default: {
      active: "bg-emerald-500 border-emerald-500 text-white shadow-sm dark:bg-emerald-500",
      inactive: "border-slate-300/70 bg-white hover:border-emerald-400 dark:border-slate-600 dark:bg-slate-800 dark:hover:border-emerald-500",
      icon: <Check className="h-2.5 w-2.5 stroke-[3]" />,
      printText: "✔"
    }
  };

  const s = styles[variant];

  return (
    <>
      <button
        type="button"
        onClick={onChange}
        className={cn(
          "h-[18px] w-[18px] rounded-[5px] border-[1.5px] flex items-center justify-center mx-auto transition-all duration-250 print:hidden",
          checked ? s.active : s.inactive
        )}
      >
        {checked && s.icon}
      </button>
      <span className="hidden print:inline font-bold text-xs">
        {checked ? s.printText : ""}
      </span>
    </>
  );
};

/* ─────────────────────────────────────────────
   FR-URT-FFD-02 Ana Form Bileşeni
   ───────────────────────────────────────────── */
interface FrUrtFfd02Props {
  activeForm: any;
  onChange: (hour: string, paramKey: string, value: any, extra?: any) => void;
}

export const FrUrtFfd02: React.FC<FrUrtFfd02Props> = ({ activeForm, onChange }) => {
  const hoursList =
    activeForm.shift === "Akşam"
      ? ["16:00", "17:00", "18:00", "19:00", "20:00", "21:00", "22:00", "23:00", "00:00"]
      : activeForm.shift === "Gece"
        ? ["00:00", "01:00", "02:00", "03:00", "04:00", "05:00", "06:00", "07:00", "08:00"]
        : ["08:00", "09:00", "10:00", "11:00", "12:00", "13:00", "14:00", "15:00", "16:00"];

  return (
    <div className={cn(
      "bg-white/95 text-black rounded-2xl overflow-hidden w-full",
      "shadow-[0_2px_20px_-4px_rgba(0,0,0,0.1),0_1px_4px_-2px_rgba(0,0,0,0.05)]",
      "border border-slate-200/60",
      "dark:bg-slate-950/95 dark:text-slate-100 dark:border-slate-800/60",
      "dark:shadow-[0_2px_20px_-4px_rgba(0,0,0,0.4)]",
      "print:rounded-none print:shadow-none print:border-none print:bg-white print:p-0"
    )}>

      {/* ═══════════════════════════════════════════════
          1. ÜST ANTET TABLOSU
          ═══════════════════════════════════════════════ */}
      <div className="px-6 pt-6 pb-4 print:px-0 print:pt-0 print:pb-0">
        <div className="overflow-hidden rounded-xl border border-slate-200/80 dark:border-slate-700/60 print:rounded-none print:border-slate-400" >
          <table className="w-full border-collapse text-xs font-sans">
            <tbody>
              <tr>
                {/* LOGO */}
                <td
                  className="text-center bg-white dark:bg-slate-900/60 border-r border-slate-200/80 dark:border-slate-700/60 print:border-slate-400"
                  style={{ width: "18%", padding: "12px 10px", verticalAlign: "middle" }}
                >
                  <img
                    src="/MEDEF_LOGO.png"
                    alt="MEDEF Logo"
                    className="mx-auto max-h-[44px] object-contain"
                  />
                </td>

                {/* BAŞLIK */}
                <td
                  className="text-center bg-gradient-to-br from-slate-50/80 to-white dark:from-slate-900/40 dark:to-slate-950 border-r border-slate-200/80 dark:border-slate-700/60 print:bg-white print:border-slate-400"
                  style={{ width: "52%", padding: "12px 16px", verticalAlign: "middle" }}
                >
                  <div className="leading-snug" style={{ fontFamily: "-apple-system, BlinkMacSystemFont, 'SF Pro Display', sans-serif" }}>
                    <p className="text-[11px] font-bold tracking-wider uppercase text-slate-800 dark:text-slate-100">
                      0,223 REM PRIMING AND RIVETING QUALITY CONTROL FORM
                    </p>
                    <p className="text-[10px] font-semibold tracking-wide uppercase text-slate-500 dark:text-slate-400 mt-0.5">
                      0,223 REM KAPSÜL ÇAKMA ve PERÇİNLEME KALİTE KONTROL FORMU
                    </p>
                  </div>
                </td>

                {/* DOKÜMAN KONTROL BİLGİLERİ */}
                <td
                  className="text-[9px] font-sans bg-slate-50/40 dark:bg-slate-900/30 print:bg-white"
                  style={{ width: "30%", padding: 0, verticalAlign: "top" }}
                >
                  <table className="w-full border-collapse">
                    <tbody>
                      {[
                        { label: "Doküman No", value: "FR-URT-FFD-02", bold: true },
                        { label: "Revizyon No", value: "—" },
                        { label: "Rev. Tarihi", value: "—" },
                        { label: "Yayım Tarihi", value: "26.03.2025" },
                      ].map((item, i) => (
                        <tr key={i} className={i < 3 ? "border-b border-slate-200/60 dark:border-slate-700/40" : ""}>
                          <td className="px-2.5 py-[6px] border-r border-slate-200/60 dark:border-slate-700/40 font-medium text-slate-500 dark:text-slate-400 whitespace-nowrap" style={{ width: "50%" }}>
                            {item.label}
                          </td>
                          <td className={cn("px-2.5 py-[6px] font-mono text-slate-700 dark:text-slate-300", item.bold && "font-bold text-slate-900 dark:text-slate-100")}>
                            {item.value}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>

      {/* ═══════════════════════════════════════════════
          2. METADATA DETAY TABLOSU
          ═══════════════════════════════════════════════ */}
      <div className="px-6 pb-4 print:px-0 print:pb-0">
        <div className="overflow-hidden rounded-xl border border-slate-200/80 dark:border-slate-700/60 print:rounded-none print:border-slate-400">
          <table className="w-full border-collapse text-[10px] font-sans">
            <tbody>
              <tr>
                <td className="px-3 py-2.5 font-medium text-slate-500 dark:text-slate-400 bg-slate-50/60 dark:bg-slate-900/30 whitespace-nowrap print:bg-slate-50" style={{ width: "15%" }}>
                  İş Emri No / Work Order No
                </td>
                <td className="px-3 py-2.5 font-semibold border-r border-slate-200/60 dark:border-slate-700/40" style={{ width: "35%" }}>
                  <input
                    type="text"
                    value={activeForm.workOrderNo || ""}
                    onChange={(e) => onChange("C5", "workOrderNo", e.target.value)}
                    className="w-full text-left outline-none border-none bg-transparent font-mono font-bold px-1 focus:bg-blue-50/40 rounded transition-colors"
                  />
                </td>
                <td className="px-3 py-2.5 font-medium text-slate-500 dark:text-slate-400 bg-slate-50/60 dark:bg-slate-900/30 whitespace-nowrap border-l border-slate-200/60 dark:border-slate-700/40 print:bg-slate-50" style={{ width: "15%" }}>
                  Teknik Resim No
                </td>
                <td className="px-3 py-2.5 font-mono font-semibold text-slate-700 dark:text-slate-300" style={{ width: "35%" }}>
                  {activeForm.techDrawNo || "100115-M09-002-R00"}
                </td>
              </tr>
              <tr className="border-t border-slate-200/60 dark:border-slate-700/40">
                <td className="px-3 py-2.5 font-medium text-slate-500 dark:text-slate-400 bg-slate-50/60 dark:bg-slate-900/30 whitespace-nowrap print:bg-slate-50">
                  Makine Hattı / Machine Line
                </td>
                <td className="px-3 py-2.5 font-semibold text-slate-800 dark:text-slate-200 border-r border-slate-200/60 dark:border-slate-700/40">
                  {activeForm.machineName}
                </td>
                <td className="px-3 py-2.5 font-medium text-slate-500 dark:text-slate-400 bg-slate-50/60 dark:bg-slate-900/30 whitespace-nowrap border-l border-slate-200/60 dark:border-slate-700/40 print:bg-slate-50">
                  Tarih / Date
                </td>
                <td className="px-3 py-2.5 font-mono font-bold text-slate-800 dark:text-slate-200">
                  {activeForm.date}
                </td>
              </tr>
              <tr className="border-t border-slate-200/60 dark:border-slate-700/40">
                <td className="px-3 py-2.5 font-medium text-slate-500 dark:text-slate-400 bg-slate-50/60 dark:bg-slate-900/30 whitespace-nowrap print:bg-slate-50">
                  Ürün Tanımı / Product
                </td>
                <td className="px-3 py-2.5 font-semibold border-r border-slate-200/60 dark:border-slate-700/40">
                  <input
                    type="text"
                    value={activeForm.productName || ""}
                    onChange={(e) => onChange("C7", "productName", e.target.value)}
                    className="w-full text-left outline-none border-none bg-transparent px-1 font-semibold focus:bg-blue-50/40 rounded transition-colors"
                  />
                </td>
                <td className="px-3 py-2.5 font-medium text-slate-500 dark:text-slate-400 bg-slate-50/60 dark:bg-slate-900/30 whitespace-nowrap border-l border-slate-200/60 dark:border-slate-700/40 print:bg-slate-50">
                  Markalama / Head Stamp
                </td>
                <td className="px-3 py-2.5 font-semibold">
                  <input
                    type="text"
                    value={activeForm.headStamp || ""}
                    onChange={(e) => onChange("C8", "headStamp", e.target.value)}
                    className="w-full text-left outline-none border-none bg-transparent px-1 focus:bg-blue-50/40 rounded transition-colors"
                  />
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>

      {/* ═══════════════════════════════════════════════
          3. ÖLÇÜM TABLOSU
          ═══════════════════════════════════════════════ */}
      <div className="px-6 pb-6 print:px-0 print:pb-0">
        <div className="overflow-x-auto max-w-full rounded-xl border border-slate-200/80 dark:border-slate-700/60 print:rounded-none print:border-slate-400 print:overflow-visible">
          <table className="w-full border-collapse text-[10px] font-sans print:w-full">
            <thead>
              {/* Satır 1: Ana Başlıklar */}
              <tr className="bg-gradient-to-b from-slate-600 to-slate-700 dark:from-slate-700 dark:to-slate-800 text-white text-center text-[9px] print:bg-slate-700 print:text-white">
                <th className="px-1 py-3 font-semibold tracking-wider uppercase border-r border-slate-500/40" rowSpan={3} style={{ width: "5%" }}>
                  <div className="flex items-center justify-center gap-0.5">
                    <Clock className="h-3 w-3 opacity-60 print:hidden" />
                    <span className="text-[8px]">Saat</span>
                  </div>
                </th>
                <th className="px-1 py-3 font-semibold tracking-wide uppercase leading-tight border-r border-slate-500/40" rowSpan={3} style={{ width: "11%" }}>
                  <span className="text-[8px]">Primed Case No</span>
                  <br />
                  <span className="text-[7px] opacity-70 font-normal">Kapsüllü Kovan Takip No</span>
                </th>
                <th className="px-1 py-3 font-semibold tracking-wide uppercase border-r border-slate-500/40" rowSpan={3} style={{ width: "8%" }}>
                  <span className="text-[8px]">Operatör</span>
                </th>
                <th className="px-1 py-2 font-semibold tracking-wide uppercase leading-tight border-r border-slate-500/40" colSpan={2} style={{ width: "8%" }}>
                  <span className="text-[8px]">Case Gauge</span>
                  <br />
                  <span className="text-[7px] opacity-70 font-normal">Kovan Mastarı</span>
                </th>
                <th className="px-1 py-2 font-semibold tracking-wide uppercase leading-tight border-r border-slate-500/40" colSpan={2} style={{ width: "8%" }}>
                  <span className="text-[8px]">Primer Gauge</span>
                  <br />
                  <span className="text-[7px] opacity-70 font-normal">Kapsül Mastarı</span>
                </th>
                <th className="px-1 py-2 font-semibold tracking-wide uppercase leading-tight border-r border-slate-500/40" colSpan={12}>
                  <span className="text-[8px]">Primer Depth / Kapsül Derinliği (mm)</span>
                </th>
                <th className="px-1 py-3 font-semibold tracking-wide uppercase leading-tight border-r border-slate-500/40" rowSpan={3} style={{ width: "4%" }}>
                  <span className="text-[7px]">Camera<br />Control</span>
                </th>
                <th className="px-1 py-3 font-semibold tracking-wide uppercase leading-tight border-r border-slate-500/40" rowSpan={3} style={{ width: "4%" }}>
                  <span className="text-[7px]">Visual<br />Control</span>
                </th>
                <th className="px-1 py-3 font-semibold tracking-wide uppercase leading-tight" rowSpan={3} style={{ width: "14%" }}>
                  <span className="text-[8px]">Ek Açıklamalar</span>
                  <br />
                  <span className="text-[7px] opacity-70 font-normal">Additional Info</span>
                </th>
              </tr>

              {/* Satır 2: GO/NOGO + Ölçüm İndeksleri */}
              <tr className="bg-slate-500/90 dark:bg-slate-600 text-white/90 text-[8px] text-center font-medium print:bg-slate-600 print:text-white">
                <th className="py-1.5 border-r border-slate-400/30 text-emerald-300 tracking-wider font-semibold" style={{ width: "4%" }}>GO</th>
                <th className="py-1.5 border-r border-slate-400/30 text-red-300 tracking-wider font-semibold" style={{ width: "4%" }}>NG</th>
                <th className="py-1.5 border-r border-slate-400/30 text-emerald-300 tracking-wider font-semibold" style={{ width: "4%" }}>GO</th>
                <th className="py-1.5 border-r border-slate-400/30 text-red-300 tracking-wider font-semibold" style={{ width: "4%" }}>NG</th>
                {Array.from({ length: 12 }).map((_, idx) => (
                  <th key={idx} className="py-1.5 font-mono tracking-wider text-white/70 border-r border-slate-400/20 last:border-r-0" style={{ width: "2.8%" }}>
                    {idx + 1}
                  </th>
                ))}
              </tr>

              {/* Satır 3: Toleranslar */}
              <tr className="bg-slate-400/80 dark:bg-slate-500 text-[8px] text-center text-white print:bg-slate-500 print:text-white">
                <th className="border-r border-slate-300/30" colSpan={4}></th>
                <th className="py-1 font-medium font-mono text-white/90 tracking-wider border-r border-slate-300/30" colSpan={12}>
                  Min 0,05 — Max 0,20
                </th>
              </tr>
            </thead>

            <tbody>
              {hoursList.map((hour, rowIdx) => {
                const rowData = activeForm.readings?.[hour] || {};
                const isEvenRow = rowIdx % 2 === 0;
                const isLastRow = rowIdx === hoursList.length - 1;

                const getVal = (key: string) => rowData[key] || "";
                const getDepthVal = (idx: number) => {
                  return (rowData.depths && rowData.depths[idx]) ? rowData.depths[idx] : "";
                };

                return (
                  <tr
                    key={hour}
                    className={cn(
                      "text-center transition-colors duration-150",
                      "hover:bg-blue-50/40 dark:hover:bg-blue-950/10",
                      "print:hover:bg-transparent",
                      isEvenRow
                        ? "bg-white dark:bg-slate-950"
                        : "bg-slate-50/50 dark:bg-slate-900/15",
                      !isLastRow && "border-b border-slate-100 dark:border-slate-800/50"
                    )}
                    style={{ height: "32px" }}
                  >
                    {/* SAAT */}
                    <td className={cn(
                      "font-bold font-mono text-[11px] text-slate-600 dark:text-slate-400 bg-slate-50/70 dark:bg-slate-800/30 border-r border-slate-100 dark:border-slate-800/50 print:bg-slate-50",
                      isLastRow && "rounded-bl-xl print:rounded-none"
                    )} style={{ verticalAlign: "middle" }}>
                      {hour}
                    </td>

                    {/* KOVAN TAKİP NO */}
                    <td className="p-0 border-r border-slate-100/80 dark:border-slate-800/30">
                      <CellInput value={getVal("caseFollowNo")} onChange={(val) => onChange(hour, "caseFollowNo", val)} />
                    </td>

                    {/* OPERATÖR */}
                    <td className="p-0 border-r border-slate-100/80 dark:border-slate-800/30">
                      <CellInput value={getVal("operator")} onChange={(val) => onChange(hour, "operator", val)} />
                    </td>

                    {/* KOVAN MASTARI GO */}
                    <td className="p-0 text-center border-r border-slate-100/80 dark:border-slate-800/30" style={{ verticalAlign: "middle" }}>
                      <ToggleCheck checked={!!rowData.caseGaugeGo} onChange={() => onChange(hour, "caseGaugeGo", !rowData.caseGaugeGo)} variant="go" />
                    </td>

                    {/* KOVAN MASTARI NOGO */}
                    <td className="p-0 text-center border-r border-slate-100/80 dark:border-slate-800/30" style={{ verticalAlign: "middle" }}>
                      <ToggleCheck checked={!!rowData.caseGaugeNoGo} onChange={() => onChange(hour, "caseGaugeNoGo", !rowData.caseGaugeNoGo)} variant="nogo" />
                    </td>

                    {/* KAPSÜL MASTARI GO */}
                    <td className="p-0 text-center border-r border-slate-100/80 dark:border-slate-800/30" style={{ verticalAlign: "middle" }}>
                      <ToggleCheck checked={!!rowData.primerGaugeGo} onChange={() => onChange(hour, "primerGaugeGo", !rowData.primerGaugeGo)} variant="go" />
                    </td>

                    {/* KAPSÜL MASTARI NOGO */}
                    <td className="p-0 text-center border-r border-slate-100/80 dark:border-slate-800/30" style={{ verticalAlign: "middle" }}>
                      <ToggleCheck checked={!!rowData.primerGaugeNoGo} onChange={() => onChange(hour, "primerGaugeNoGo", !rowData.primerGaugeNoGo)} variant="nogo" />
                    </td>

                    {/* 12 ADET KAPSÜL DERİNLİĞİ */}
                    {Array.from({ length: 12 }).map((_, idx) => {
                      const depthVal = getDepthVal(idx);
                      const parsed = parseFloat(String(depthVal).replace(",", "."));
                      const isOutOfTolerance = !isNaN(parsed) && (parsed < 0.05 || parsed > 0.20);
                      const isLastDepth = idx === 11;

                      return (
                        <td key={idx} className={cn("p-0 border-r border-slate-100/80 dark:border-slate-800/30", isLastDepth && "border-r-slate-100")}>
                          <CellInput
                            value={depthVal}
                            onChange={(val) => onChange(hour, "depths", { index: idx, val })}
                            isOutOfTolerance={isOutOfTolerance}
                          />
                        </td>
                      );
                    })}

                    {/* KAMERA KONTROL */}
                    <td className="p-0 text-center border-r border-slate-100/80 dark:border-slate-800/30" style={{ verticalAlign: "middle" }}>
                      <ToggleCheck checked={!!rowData.cameraControl} onChange={() => onChange(hour, "cameraControl", !rowData.cameraControl)} />
                    </td>

                    {/* GÖZ KONTROL */}
                    <td className="p-0 text-center border-r border-slate-100/80 dark:border-slate-800/30" style={{ verticalAlign: "middle" }}>
                      <ToggleCheck checked={!!rowData.visualControl} onChange={() => onChange(hour, "visualControl", !rowData.visualControl)} />
                    </td>

                    {/* EK AÇIKLAMALAR */}
                    <td className={cn(
                      "p-0",
                      isLastRow && "rounded-br-xl print:rounded-none"
                    )}>
                      <input
                        type="text"
                        value={getVal("notes")}
                        onChange={(e) => onChange(hour, "notes", e.target.value)}
                        className="w-full h-full border-none bg-transparent outline-none px-2.5 text-[10px] text-left font-sans focus:bg-blue-50/40 transition-colors rounded"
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
    </div>
  );
};
