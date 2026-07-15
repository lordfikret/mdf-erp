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
   Go / NoGo Segmented Control — Apple Style
   ───────────────────────────────────────────── */
interface GoNoGoControlProps {
  value: string;
  onChange: (val: string) => void;
}

const GoNoGoControl: React.FC<GoNoGoControlProps> = ({ value, onChange }) => {
  return (
    <>
      {/* Ekran Görünümü — Apple segmented control */}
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
      {/* Baskı Görünümü */}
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
}

export const GenericQcForm: React.FC<GenericQcFormProps> = ({ activeForm, definition, onChange }) => {
  const hoursList =
    activeForm.shift === "Akşam"
      ? ["16:00", "17:00", "18:00", "19:00", "20:00", "21:00", "22:00", "23:00", "00:00"]
      : activeForm.shift === "Gece"
        ? ["00:00", "01:00", "02:00", "03:00", "04:00", "05:00", "06:00", "07:00", "08:00"]
        : ["08:00", "09:00", "10:00", "11:00", "12:00", "13:00", "14:00", "15:00", "16:00"];

  const parameters = definition.parameters || [];

  const minTableWidth = React.useMemo(() => {
    let width = 80;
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
  }, [parameters]);

  return (
    <div className={cn(
      "bg-white/95 text-black rounded-2xl overflow-hidden w-full",
      "shadow-[0_2px_20px_-4px_rgba(0,0,0,0.1),0_1px_4px_-2px_rgba(0,0,0,0.05)]",
      "border border-slate-200/60",
      "dark:bg-slate-950/95 dark:text-slate-100 dark:border-slate-800/60",
      "dark:shadow-[0_2px_20px_-4px_rgba(0,0,0,0.4)]",
      "print:rounded-none print:shadow-none print:border-none print:bg-white"
    )}>

      {/* ═══════════════════════════════════════════════
          1. ÜST ANTET — Apple Style Başlık
          ═══════════════════════════════════════════════ */}
      <div className="px-6 pt-6 pb-4 print:px-0 print:pt-0 print:pb-0">
        <div className="overflow-hidden rounded-xl border border-slate-200/80 dark:border-slate-700/60 print:rounded-none print:border-slate-400" style={{ minWidth: "800px" }}>
          <table className="w-full border-collapse text-xs font-sans">
            <tbody>
              <tr>
                {/* Logo */}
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

                {/* Başlık */}
                <td
                  className="text-center bg-gradient-to-br from-slate-50/80 to-white dark:from-slate-900/40 dark:to-slate-950 border-r border-slate-200/80 dark:border-slate-700/60 print:bg-white print:border-slate-400"
                  style={{ width: "52%", padding: "12px 16px", verticalAlign: "middle" }}
                >
                  <h2 className="text-[13px] font-bold tracking-wide uppercase text-slate-800 dark:text-slate-100 leading-snug" style={{ fontFamily: "-apple-system, BlinkMacSystemFont, 'SF Pro Display', sans-serif" }}>
                    {definition.documentName}
                  </h2>
                  {definition.productName && (
                    <p className="text-[9px] text-slate-400 dark:text-slate-500 font-medium mt-1.5 tracking-wider uppercase">
                      Ürün: {definition.productName}
                    </p>
                  )}
                </td>

                {/* Doküman Detayı */}
                <td
                  className="text-[9px] bg-slate-50/40 dark:bg-slate-900/30 print:bg-white"
                  style={{ width: "30%", padding: 0, verticalAlign: "top" }}
                >
                  <table className="w-full border-collapse">
                    <tbody>
                      {[
                        { label: "Doküman No", value: definition.documentNo, bold: true },
                        { label: "Revizyon No", value: definition.revisionNo || "00" },
                        { label: "Rev. Tarihi", value: definition.revisionDate || "—" },
                        { label: "Yayım Tarihi", value: definition.releaseDate || "—" },
                      ].map((item, i) => (
                        <tr key={i} className={i < 3 ? "border-b border-slate-200/60 dark:border-slate-700/40" : ""}>
                          <td className="px-2.5 py-[6px] border-r border-slate-200/60 dark:border-slate-700/40 font-medium text-slate-500 dark:text-slate-400 whitespace-nowrap" style={{ width: "48%" }}>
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
          2. FORM BİLGİ ÇERÇEVESİ
          ═══════════════════════════════════════════════ */}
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
                    <td className={cn(
                      "px-3 py-2.5 font-medium text-slate-500 dark:text-slate-400 bg-slate-50/60 dark:bg-slate-900/30 whitespace-nowrap print:bg-slate-50",
                      i > 0 && "border-l border-slate-200/60 dark:border-slate-700/40"
                    )} style={{ width: "10%" }}>
                      {item.label}
                    </td>
                    <td className={cn(
                      "px-3 py-2.5 font-semibold text-slate-800 dark:text-slate-200 border-r border-slate-200/60 dark:border-slate-700/40",
                      item.mono && "font-mono"
                    )}>
                      {item.value}
                    </td>
                  </React.Fragment>
                ))}
              </tr>
            </tbody>
          </table>
        </div>
      </div>

      {/* ═══════════════════════════════════════════════
          3. VERİ GİRİŞ TABLOSU
          ═══════════════════════════════════════════════ */}
      <div className="px-6 pb-6 print:px-0 print:pb-0">
        <div className="w-full overflow-x-auto rounded-xl border border-slate-200/80 dark:border-slate-700/60 print:rounded-none print:border-slate-400 print:overflow-visible">
          <table
            className="w-full border-collapse text-[10px] font-sans"
            style={{ minWidth: `${minTableWidth}px` }}
          >
            <thead>
              {/* Ana Başlık Satırı */}
              <tr className="bg-gradient-to-b from-slate-600 to-slate-700 dark:from-slate-700 dark:to-slate-800 text-white text-center text-[9px] print:bg-slate-700 print:text-white">
                <th
                  className="px-2 py-3 font-semibold tracking-wider uppercase border-r border-slate-500/40"
                  style={{ width: "70px" }}
                  rowSpan={2}
                >
                  <div className="flex items-center justify-center gap-1.5">
                    <Clock className="h-3 w-3 opacity-60 print:hidden" />
                    <span>Saat</span>
                  </div>
                </th>
                {parameters.map((p: any) => {
                  const count = p.type === "number_array" ? (p.count || 1) : 1;
                  return (
                    <th
                      key={p.key}
                      className="px-2 py-3 font-semibold tracking-wide uppercase leading-tight border-r border-slate-500/40 last:border-r-0"
                      colSpan={count}
                      rowSpan={p.type === "number_array" ? 1 : 2}
                    >
                      {p.name}
                      {p.type === "number_array" && p.min && p.max && (
                        <div className="text-[7px] font-mono mt-1.5 text-emerald-300/90 font-normal tracking-normal normal-case">
                          Limit: {p.min} – {p.max}
                        </div>
                      )}
                    </th>
                  );
                })}
              </tr>

              {/* Alt Başlık — Ölçüm İndeksleri */}
              <tr className="bg-slate-500/90 dark:bg-slate-600 text-white/80 text-center text-[8px] font-medium print:bg-slate-600 print:text-white">
                {parameters.map((p: any) => {
                  if (p.type !== "number_array") return null;
                  const count = p.count || 1;
                  return Array.from({ length: count }).map((_, i) => (
                    <th
                      key={`${p.key}_sub_${i}`}
                      className="py-1.5 font-mono tracking-wider border-r border-slate-400/30 last:border-r-0"
                      style={{ width: "40px" }}
                    >
                      {i + 1}
                    </th>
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
                      "hover:bg-blue-50/40 dark:hover:bg-blue-950/10",
                      "print:hover:bg-transparent",
                      isEvenRow
                        ? "bg-white dark:bg-slate-950"
                        : "bg-slate-50/50 dark:bg-slate-900/15",
                      !isLastRow && "border-b border-slate-100 dark:border-slate-800/50"
                    )}
                    style={{ height: "34px" }}
                  >
                    {/* SAAT */}
                    <td className={cn(
                      "px-2 py-2 font-bold font-mono text-[11px] text-slate-600 dark:text-slate-400 bg-slate-50/70 dark:bg-slate-800/30 border-r border-slate-100 dark:border-slate-800/50 print:bg-slate-50",
                      isLastRow && "rounded-bl-xl print:rounded-none"
                    )}>
                      {hour}
                    </td>

                    {/* PARAMETRELER */}
                    {parameters.map((p: any, pIdx: number) => {
                      const val = reading[p.key];
                      const isLastParam = pIdx === parameters.length - 1;

                      // 1. ÖLÇÜM SERİSİ
                      if (p.type === "number_array") {
                        const count = p.count || 1;
                        const valArray = val || Array(count).fill("");
                        return Array.from({ length: count }).map((_, i) => {
                          const cellVal = valArray[i] || "";
                          const isOutOfRange = p.min && p.max && cellVal !== "" &&
                            (parseFloat(cellVal) < parseFloat(p.min) || parseFloat(cellVal) > parseFloat(p.max));
                          const isLastCell = isLastParam && i === count - 1;
                          return (
                            <td
                              key={`${p.key}_cell_${i}`}
                              className={cn(
                                "p-0 border-r border-slate-100/80 dark:border-slate-800/30",
                                isLastCell && "border-r-0",
                                isLastRow && isLastCell && "rounded-br-xl print:rounded-none"
                              )}
                              style={{ width: "40px", height: "34px" }}
                            >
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
                          <td
                            key={p.key}
                            className={cn(
                              "px-1.5 py-1 border-r border-slate-100/80 dark:border-slate-800/30",
                              isLastParam && "border-r-0"
                            )}
                            style={{ minWidth: "120px", height: "34px" }}
                          >
                            <GoNoGoControl
                              value={val || ""}
                              onChange={(newVal) => onChange(hour, p.key, newVal)}
                            />
                          </td>
                        );
                      }

                      // 3. ONAY KUTUSU (BOOLEAN)
                      if (p.type === "boolean") {
                        return (
                          <td
                            key={p.key}
                            className={cn(
                              "p-1 text-center border-r border-slate-100/80 dark:border-slate-800/30",
                              isLastParam && "border-r-0"
                            )}
                            style={{ height: "34px" }}
                          >
                            <CheckControl
                              checked={!!val}
                              onChange={(newVal) => onChange(hour, p.key, newVal)}
                            />
                          </td>
                        );
                      }

                      // 4. METİN GİRİŞİ
                      return (
                        <td
                          key={p.key}
                          className={cn(
                            "p-0 border-r border-slate-100/80 dark:border-slate-800/30",
                            isLastParam && "border-r-0"
                          )}
                          style={{ minWidth: "120px", height: "34px" }}
                        >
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
    </div>
  );
};
