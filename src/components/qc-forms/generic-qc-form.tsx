"use client";

import * as React from "react";
import { cn } from "@/lib/utils";
import { Check, X, Clock } from "lucide-react";

/* ─────────────────────────────────────────────
   Yarım saatlik vardiya periyotları
   ───────────────────────────────────────────── */
function generateHalfHourlySlots(shift: string): string[] {
  if (shift === "Akşam") {
    const slots: string[] = [];
    for (let h = 16; h <= 23; h++) {
      slots.push(`${String(h).padStart(2, "0")}:00`);
      slots.push(`${String(h).padStart(2, "0")}:30`);
    }
    slots.push("00:00");
    return slots;
  }
  if (shift === "Gece") {
    const slots: string[] = [];
    for (let h = 0; h <= 7; h++) {
      slots.push(`${String(h).padStart(2, "0")}:00`);
      slots.push(`${String(h).padStart(2, "0")}:30`);
    }
    slots.push("08:00");
    return slots;
  }
  // Sabah (default)
  const slots: string[] = [];
  for (let h = 8; h <= 15; h++) {
    slots.push(`${String(h).padStart(2, "0")}:00`);
    slots.push(`${String(h).padStart(2, "0")}:30`);
  }
  slots.push("16:00");
  return slots;
}

/* ─────────────────────────────────────────────
   Şu anki tarih/saat string (DD.MM.YYYY HH:mm)
   ───────────────────────────────────────────── */
function nowStamp(): string {
  const d = new Date();
  const day = String(d.getDate()).padStart(2, "0");
  const mon = String(d.getMonth() + 1).padStart(2, "0");
  const year = d.getFullYear();
  const hh = String(d.getHours()).padStart(2, "0");
  const mm = String(d.getMinutes()).padStart(2, "0");
  return `${day}.${mon}.${year} ${hh}:${mm}`;
}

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
        "py-1 px-1.5 transition-all duration-200",
        "print:placeholder-transparent print:focus:bg-transparent print:focus:ring-0",
        isOutOfTolerance && "bg-red-50/80 text-red-600 font-bold dark:bg-red-950/30 dark:text-red-400",
        className
      )}
      placeholder="—"
    />
  );
};

/* ─────────────────────────────────────────────
   Otomatik Doldurmalı Alan (Textarea — Metni Kaydır ve Düzenle)
   Tekrar tıklandığında otomatik atanan değerle eşleşiyorsa geri alma yapar.
   ───────────────────────────────────────────── */
interface AutoFillTextAreaProps {
  value: string;
  onChange: (val: string) => void;
  autoFillValue: string;
  className?: string;
  placeholder?: string;
}

const AutoFillTextArea: React.FC<AutoFillTextAreaProps> = ({
  value,
  onChange,
  autoFillValue,
  className,
  placeholder
}) => {
  const [localVal, setLocalVal] = React.useState(value);
  const textareaRef = React.useRef<HTMLTextAreaElement>(null);

  React.useEffect(() => {
    setLocalVal(value);
  }, [value]);

  const handleFocus = () => {
    if (!localVal) {
      setLocalVal(autoFillValue);
    }
  };

  const handleClick = () => {
    // Otomatik atanan değerin aynısı varsa ve tekrar tıklanırsa işlemi GERİ AL (temizle)
    if (localVal === autoFillValue) {
      setLocalVal("");
      onChange("");
    }
  };

  const handleChange = (e: React.ChangeEvent<HTMLTextAreaElement>) => {
    setLocalVal(e.target.value);
  };

  const handleBlur = () => {
    if (localVal !== value) {
      onChange(localVal);
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      textareaRef.current?.blur();
    }
  };

  return (
    <textarea
      ref={textareaRef}
      value={localVal}
      onFocus={handleFocus}
      onClick={handleClick}
      onChange={handleChange}
      onBlur={handleBlur}
      onKeyDown={handleKeyDown}
      className={cn(
        "w-full h-full text-center border-0 bg-transparent text-[10px] outline-none resize-none font-sans",
        "focus:bg-blue-50/50 focus:ring-2 focus:ring-blue-400/30 focus:rounded",
        "py-1.5 px-2 transition-all duration-200 cursor-pointer overflow-hidden",
        "print:placeholder-transparent print:focus:bg-transparent print:focus:ring-0 whitespace-normal break-words",
        className
      )}
      rows={1}
      placeholder={placeholder || ""}
      style={{ minHeight: "28px", verticalAlign: "middle" }}
    />
  );
};

/* ─────────────────────────────────────────────
   Go / NoGo Segmented Control — Apple Style
   ───────────────────────────────────────────── */
interface GoNoGoControlProps {
  value: string;
  onChange: (val: string) => void;
}

const GoNoGoControl: React.FC<GoNoGoControlProps> = ({ value, onChange }) => {
  return (
    <>
      <div className="flex items-center gap-[3px] rounded-lg bg-slate-100/80 p-[3px] w-full print:hidden dark:bg-slate-800/60 backdrop-blur-sm">
        <button
          type="button"
          onClick={() => onChange(value === "GO" ? "" : "GO")}
          className={cn(
            "flex-1 flex items-center justify-center gap-1 rounded-md py-[5px] text-[9px] font-semibold tracking-wide transition-all duration-250",
            value === "GO"
              ? "bg-white text-emerald-600 shadow-sm ring-1 ring-black/[0.04] dark:bg-emerald-500 dark:text-white dark:ring-0"
              : "text-slate-400 hover:text-slate-600 dark:text-slate-500 dark:hover:text-slate-300"
          )}
        >
          {value === "GO" && <Check className="h-3 w-3 stroke-[2.5]" />}
          GO
        </button>
        <button
          type="button"
          onClick={() => onChange(value === "NOGO" ? "" : "NOGO")}
          className={cn(
            "flex-1 flex items-center justify-center gap-1 rounded-md py-[5px] text-[9px] font-semibold tracking-wide transition-all duration-250",
            value === "NOGO"
              ? "bg-white text-red-600 shadow-sm ring-1 ring-black/[0.04] dark:bg-red-500 dark:text-white dark:ring-0"
              : "text-slate-400 hover:text-slate-600 dark:text-slate-500 dark:hover:text-slate-300"
          )}
        >
          {value === "NOGO" && <X className="h-3 w-3 stroke-[2.5]" />}
          NG
        </button>
      </div>
      <span className="hidden print:inline font-bold text-[10px]">
        {value === "GO" ? "✔ GO" : value === "NOGO" ? "✖ NG" : "—"}
      </span>
    </>
  );
};

/* ─────────────────────────────────────────────
   Checkbox Kontrol — Apple Toggle Style
   ───────────────────────────────────────────── */
interface CheckControlProps {
  checked: boolean;
  onChange: (val: boolean) => void;
}

const CheckControl: React.FC<CheckControlProps> = ({ checked, onChange }) => {
  return (
    <>
      <button
        type="button"
        onClick={() => onChange(!checked)}
        className={cn(
          "h-[18px] w-[18px] rounded-[5px] border-[1.5px] flex items-center justify-center mx-auto transition-all duration-250 print:hidden",
          checked
            ? "bg-emerald-500 border-emerald-500 text-white shadow-sm dark:bg-emerald-500"
            : "border-slate-300/80 bg-white hover:border-emerald-400 dark:border-slate-600 dark:bg-slate-800 dark:hover:border-emerald-500"
        )}
      >
        {checked && <Check className="h-2.5 w-2.5 stroke-[3]" />}
      </button>
      <span className="hidden print:inline font-bold text-xs">
        {checked ? "✔" : "—"}
      </span>
    </>
  );
};

/* ─────────────────────────────────────────────
   Ana Form Bileşeni
   ───────────────────────────────────────────── */
interface GenericQcFormProps {
  activeForm: any;
  definition: any;
  onChange: (hour: string, paramKey: string, value: any) => void;
  currentUserName?: string;
}

export const GenericQcForm: React.FC<GenericQcFormProps> = ({ activeForm, definition, onChange, currentUserName }) => {
  const hoursList = React.useMemo(() => generateHalfHourlySlots(activeForm.shift), [activeForm.shift]);

  const parameters = definition.parameters || [];

  const notesParamKey = React.useMemo(() => {
    const found = parameters.find((p: any) =>
      p.key === "notes" ||
      p.key === "notlar" ||
      p.key === "aciklama" ||
      p.key === "ek_aciklama" ||
      p.key === "additionalInfo"
    );
    return found ? found.key : null;
  }, [parameters]);

  const showOperator = definition.hasOperator !== false;
  const showControlDate = definition.hasControlDate !== false;

  const minTableWidth = React.useMemo(() => {
    let width = 70; // Saat sütunu
    if (showOperator) width += 100;
    if (showControlDate) width += 90;
    parameters.forEach((p: any) => {
      if (p.type === "number_array") {
        width += (p.count || 1) * 48;
      } else if (p.type === "go_nogo") {
        width += 150;
      } else {
        width += 130;
      }
    });
    return Math.max(width, 1000);
  }, [parameters, showOperator, showControlDate]);

  return (
    <div className={cn(
      "bg-white/95 text-black rounded-2xl overflow-hidden w-full",
      "shadow-[0_2px_20px_-4px_rgba(0,0,0,0.1),0_1px_4px_-2px_rgba(0,0,0,0.05)]",
      "border border-slate-200/60",
      "dark:bg-slate-950/95 dark:text-slate-100 dark:border-slate-800/60",
      "dark:shadow-[0_2px_20px_-4px_rgba(0,0,0,0.4)]",
      "print:rounded-none print:shadow-none print:border-none print:bg-white"
    )}>

      {/* ═══════ 1. ÜST ANTET ═══════ */}
      <div className="px-6 pt-6 pb-4 print:px-0 print:pt-0 print:pb-0">
        <div className="overflow-hidden rounded-xl border border-slate-200/80 dark:border-slate-700/60 print:rounded-none print:border-slate-400" style={{ minWidth: "800px" }}>
          <table className="w-full border-collapse text-xs font-sans">
            <tbody>
              <tr>
                <td className="text-center bg-white dark:bg-slate-900/60 border-r border-slate-200/80 dark:border-slate-700/60 print:border-slate-400" style={{ width: "18%", padding: "12px 10px", verticalAlign: "middle" }}>
                  <img src="/MEDEF_LOGO.png" alt="MEDEF Logo" className="mx-auto max-h-[44px] object-contain" />
                </td>
                <td className="text-center bg-gradient-to-br from-slate-50/80 to-white dark:from-slate-900/40 dark:to-slate-950 border-r border-slate-200/80 dark:border-slate-700/60 print:bg-white print:border-slate-400" style={{ width: "52%", padding: "12px 16px", verticalAlign: "middle" }}>
                  <h2 className="text-[13px] font-bold tracking-wide uppercase text-slate-800 dark:text-slate-100 leading-snug" style={{ fontFamily: "-apple-system, BlinkMacSystemFont, 'SF Pro Display', sans-serif" }}>
                    {definition.documentName}
                  </h2>
                  {definition.productName && (
                    <p className="text-[9px] text-slate-400 dark:text-slate-500 font-medium mt-1.5 tracking-wider uppercase">Ürün: {definition.productName}</p>
                  )}
                </td>
                <td className="text-[9px] bg-slate-50/40 dark:bg-slate-900/30 print:bg-white" style={{ width: "30%", padding: 0, verticalAlign: "top" }}>
                  <table className="w-full border-collapse">
                    <tbody>
                      {[
                        { label: "Doküman No", value: definition.documentNo, bold: true },
                        { label: "Revizyon No", value: definition.revisionNo || "00" },
                        { label: "Rev. Tarihi", value: definition.revisionDate || "—" },
                        { label: "Yayım Tarihi", value: definition.releaseDate || "—" },
                      ].map((item, i) => (
                        <tr key={i} className={i < 3 ? "border-b border-slate-200/60 dark:border-slate-700/40" : ""}>
                          <td className="px-2.5 py-[6px] border-r border-slate-200/60 dark:border-slate-700/40 font-medium text-slate-500 dark:text-slate-400 whitespace-nowrap" style={{ width: "48%" }}>{item.label}</td>
                          <td className={cn("px-2.5 py-[6px] font-mono text-slate-700 dark:text-slate-300", item.bold && "font-bold text-slate-900 dark:text-slate-100")}>{item.value}</td>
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

      {/* ═══════ 2. FORM BİLGİ ═══════ */}
      <div className="px-6 pb-4 print:px-0 print:pb-0">
        <div className="overflow-hidden rounded-xl border border-slate-200/80 dark:border-slate-700/60 print:rounded-none print:border-slate-400" style={{ minWidth: "800px" }}>
          <table className="w-full border-collapse text-[10px] font-sans">
            <tbody>
              <tr>
                {[
                  { label: "İş Emri No", value: activeForm.workOrderNo || "—", mono: true },
                  { label: "Tarih", value: activeForm.date, mono: true },
                  { label: "Vardiya", value: activeForm.shift },
                  { label: "Makine", value: activeForm.machineName || "—" },
                ].map((item, i) => (
                  <React.Fragment key={i}>
                    <td className={cn("px-3 py-2.5 font-medium text-slate-500 dark:text-slate-400 bg-slate-50/60 dark:bg-slate-900/30 whitespace-nowrap print:bg-slate-50", i > 0 && "border-l border-slate-200/60 dark:border-slate-700/40")} style={{ width: "10%" }}>{item.label}</td>
                    <td className={cn("px-3 py-2.5 font-semibold text-slate-800 dark:text-slate-200 border-r border-slate-200/60 dark:border-slate-700/40", item.mono && "font-mono")}>{item.value}</td>
                  </React.Fragment>
                ))}
              </tr>
            </tbody>
          </table>
        </div>
      </div>

      {/* ═══════ 3. VERİ GİRİŞ TABLOSU ═══════ */}
      <div className="px-6 pb-6 print:px-0 print:pb-0">
        <div className="w-full overflow-x-auto rounded-xl border border-slate-200/80 dark:border-slate-700/60 print:rounded-none print:border-slate-400 print:overflow-visible">
          <table className="w-full border-collapse text-[10px] font-sans" style={{ minWidth: `${minTableWidth}px` }}>
            <thead>
              <tr className="bg-gradient-to-b from-slate-600 to-slate-700 dark:from-slate-700 dark:to-slate-800 text-white text-center text-[9px] print:bg-slate-700 print:text-white">
                <th className="px-2 py-3 font-semibold tracking-wider uppercase border-r border-slate-500/40" style={{ width: "60px" }} rowSpan={2}>
                  <div className="flex items-center justify-center gap-1">
                    <Clock className="h-3 w-3 opacity-60 print:hidden" />
                    <span>Saat</span>
                  </div>
                </th>
                {showOperator && (
                  <th className="px-2 py-3 font-semibold tracking-wide uppercase border-r border-slate-500/40" style={{ width: "100px" }} rowSpan={2}>
                    <span>Operatör</span>
                  </th>
                )}
                {showControlDate && (
                  <th className="px-2 py-3 font-semibold tracking-wide uppercase border-r border-slate-500/40" style={{ width: "90px" }} rowSpan={2}>
                    Kontrol Tarihi
                  </th>
                )}
                {parameters.map((p: any) => {
                  const isOperatorParam = p.key === "operator" || p.key === "operatör";
                  const isControlDateParam = p.key === "controlDate" || p.key === "control_date" || p.key === "kontrol_tarihi";
                  if (isOperatorParam && showOperator) return null;
                  if (isControlDateParam && showControlDate) return null;

                  const count = p.type === "number_array" ? (p.count || 1) : 1;
                  return (
                    <th key={p.key} className="px-2 py-3 font-semibold tracking-wide uppercase leading-tight border-r border-slate-500/40 last:border-r-0" colSpan={count} rowSpan={p.type === "number_array" ? 1 : 2}>
                      {p.name}
                      {p.type === "number_array" && p.min && p.max && (
                        <div className="text-[7px] font-mono mt-1.5 text-emerald-300/90 font-normal tracking-normal normal-case">Limit: {p.min} – {p.max}</div>
                      )}
                    </th>
                  );
                })}
              </tr>
              <tr className="bg-slate-500/90 dark:bg-slate-600 text-white/80 text-center text-[8px] font-medium print:bg-slate-600 print:text-white">
                {parameters.map((p: any) => {
                  const isOperatorParam = p.key === "operator" || p.key === "operatör";
                  const isControlDateParam = p.key === "controlDate" || p.key === "control_date" || p.key === "kontrol_tarihi";
                  if (isOperatorParam && showOperator) return null;
                  if (isControlDateParam && showControlDate) return null;

                  if (p.type !== "number_array") return null;
                  const count = p.count || 1;
                  return Array.from({ length: count }).map((_, i) => (
                    <th key={`${p.key}_sub_${i}`} className="py-1.5 font-mono tracking-wider border-r border-slate-400/30 last:border-r-0" style={{ width: "40px" }}>{i + 1}</th>
                  ));
                })}
              </tr>
            </thead>

            <tbody>
              {hoursList.map((hour, rowIdx) => {
                const reading = activeForm.readings?.[hour] || {};
                const isEvenRow = rowIdx % 2 === 0;
                const isLastRow = rowIdx === hoursList.length - 1;

                return (
                  <tr
                    key={hour}
                    className={cn(
                      "text-center transition-colors duration-150",
                      "hover:bg-blue-50/40 dark:hover:bg-blue-950/10 print:hover:bg-transparent",
                      isEvenRow ? "bg-white dark:bg-slate-950" : "bg-slate-50/50 dark:bg-slate-900/15",
                      !isLastRow && "border-b border-slate-100 dark:border-slate-800/50"
                    )}
                    style={{ height: "34px" }}
                  >
                    {/* SAAT */}
                    <td className={cn(
                      "px-1.5 py-2 font-bold font-mono text-[10px] text-slate-600 dark:text-slate-400 bg-slate-50/70 dark:bg-slate-800/30 border-r border-slate-100 dark:border-slate-800/50 print:bg-slate-50",
                      isLastRow && "rounded-bl-xl print:rounded-none"
                    )}>
                      {hour}
                    </td>

                    {/* OPERATÖR */}
                    {showOperator && (
                      <td className="border-r border-slate-100/80 dark:border-slate-800/30 p-0">
                        <AutoFillTextArea
                          value={reading._operator || ""}
                          onChange={(val) => onChange(hour, "_operator", val)}
                          autoFillValue={currentUserName || ""}
                          className="font-sans font-semibold text-slate-700 dark:text-slate-300"
                          placeholder=""
                        />
                      </td>
                    )}

                    {/* KONTROL TARİHİ */}
                    {showControlDate && (
                      <td className="border-r border-slate-100/80 dark:border-slate-800/30 p-0">
                        <AutoFillTextArea
                          value={reading._controlDate || ""}
                          onChange={(val) => onChange(hour, "_controlDate", val)}
                          autoFillValue={nowStamp()}
                          className="font-mono text-[9px] text-blue-600 dark:text-blue-400"
                          placeholder=""
                        />
                      </td>
                    )}

                    {/* PARAMETRELER */}
                    {parameters.map((p: any, pIdx: number) => {
                      const val = reading[p.key];
                      const isLastParam = pIdx === parameters.length - 1;

                      const isOperatorParam = p.key === "operator" || p.key === "operatör";
                      const isControlDateParam = p.key === "controlDate" || p.key === "control_date" || p.key === "kontrol_tarihi";
                      const isNotesParam = p.key === notesParamKey;

                      if (isOperatorParam && showOperator) return null;
                      if (isControlDateParam && showControlDate) return null;

                      // A. OPERATÖR
                      if (isOperatorParam) {
                        return (
                          <td key={p.key} className={cn("p-0 border-r border-slate-100/80 dark:border-slate-800/30", isLastParam && "border-r-0")} style={{ minWidth: "100px", height: "34px" }}>
                            <AutoFillTextArea
                              value={val || ""}
                              onChange={(newVal) => onChange(hour, p.key, newVal)}
                              autoFillValue={currentUserName || ""}
                              className="font-sans font-semibold text-slate-700 dark:text-slate-300"
                              placeholder=""
                            />
                          </td>
                        );
                      }

                      // B. KONTROL TARİHİ
                      if (isControlDateParam) {
                        return (
                          <td key={p.key} className={cn("p-0 border-r border-slate-100/80 dark:border-slate-800/30", isLastParam && "border-r-0")} style={{ minWidth: "100px", height: "34px" }}>
                            <AutoFillTextArea
                              value={val || ""}
                              onChange={(newVal) => onChange(hour, p.key, newVal)}
                              autoFillValue={nowStamp()}
                              className="font-mono text-[9px] text-blue-600 dark:text-blue-400"
                              placeholder=""
                            />
                          </td>
                        );
                      }

                      // C. EK AÇIKLAMALAR (YEŞİL TARİH/SAAT)
                      if (isNotesParam) {
                        return (
                          <td key={p.key} className={cn("p-0 border-r border-slate-100/80 dark:border-slate-800/30", isLastParam && "border-r-0")} style={{ minWidth: "140px", height: "34px" }}>
                            <AutoFillTextArea
                              value={val || ""}
                              onChange={(newVal) => onChange(hour, p.key, newVal)}
                              autoFillValue={`${nowStamp()} - ${currentUserName || "KK"}`}
                              className="font-sans text-[9px] text-emerald-600 dark:text-emerald-400 font-medium text-left px-2"
                              placeholder=""
                            />
                          </td>
                        );
                      }

                      // 1. ÖLÇÜM SERİSİ
                      if (p.type === "number_array") {
                        const count = p.count || 1;
                        const valArray = val || Array(count).fill("");
                        return Array.from({ length: count }).map((_, i) => {
                          const cellVal = valArray[i] || "";
                          const isOutOfRange = p.min && p.max && cellVal !== "" && (parseFloat(cellVal) < parseFloat(p.min) || parseFloat(cellVal) > parseFloat(p.max));
                          return (
                            <td key={`${p.key}_cell_${i}`} className="p-0 border-r border-slate-100/80 dark:border-slate-800/30" style={{ width: "40px", height: "34px" }}>
                              <CellInput value={cellVal} onChange={(newVal) => { const newArray = [...valArray]; newArray[i] = newVal; onChange(hour, p.key, newArray); }} isOutOfTolerance={isOutOfRange} />
                            </td>
                          );
                        });
                      }

                      // 2. GO/NOGO SEÇİMİ
                      if (p.type === "go_nogo") {
                        return (
                          <td key={p.key} className={cn("px-1.5 py-1 border-r border-slate-100/80 dark:border-slate-800/30", isLastParam && "border-r-0")} style={{ minWidth: "120px", height: "34px" }}>
                            <GoNoGoControl value={val || ""} onChange={(newVal) => onChange(hour, p.key, newVal)} />
                          </td>
                        );
                      }

                      // 3. ONAY KUTUSU (BOOLEAN)
                      if (p.type === "boolean") {
                        return (
                          <td key={p.key} className={cn("p-1 text-center border-r border-slate-100/80 dark:border-slate-800/30", isLastParam && "border-r-0")} style={{ height: "34px" }}>
                            <CheckControl checked={!!val} onChange={(newVal) => onChange(hour, p.key, newVal)} />
                          </td>
                        );
                      }

                      // 4. NORMAL METİN
                      return (
                        <td key={p.key} className={cn("p-0 border-r border-slate-100/80 dark:border-slate-800/30", isLastParam && "border-r-0")} style={{ minWidth: "120px", height: "34px" }}>
                          <CellInput value={val || ""} onChange={(newVal) => onChange(hour, p.key, newVal)} />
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
    </div>
  );
};
