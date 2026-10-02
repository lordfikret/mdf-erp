"use client";

import * as React from 'react';
import { FileDown, Loader2, Upload } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import type { FillingLineField, FillingLineRecord } from '@/lib/filling-line';
import { previewFillingImport, type FillingImportRow } from '@/lib/filling-line-import';

export function FillingLineExcelImport({ open, onOpenChange, fields, workOrderNumber, processName, machineNames, records, onImport }: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  fields: FillingLineField[];
  workOrderNumber: string;
  processName: string;
  machineNames: string[];
  records: FillingLineRecord[];
  onImport: (rows: FillingImportRow[], onProgress: (rowNumber: number, error?: string) => void) => Promise<void>;
}) {
  const [matrix, setMatrix] = React.useState<unknown[][]>([]);
  const [filename, setFilename] = React.useState('');
  const [defaultMachine, setDefaultMachine] = React.useState('');
  const [reading, setReading] = React.useState(false);
  const [saving, setSaving] = React.useState(false);
  const [fileError, setFileError] = React.useState('');
  const [outcomes, setOutcomes] = React.useState<Record<number, string>>({});
  const [excluded, setExcluded] = React.useState<number[]>([]);
  React.useEffect(() => { if (open) { setMatrix([]); setFilename(''); setFileError(''); setOutcomes({}); setExcluded([]); setDefaultMachine(''); } }, [open]);
  const preview = React.useMemo(() => {
    if (!matrix.length) return { rows: [] as FillingImportRow[], error: '' };
    try { return { rows: previewFillingImport(matrix, fields, workOrderNumber, machineNames, defaultMachine, records), error: '' }; }
    catch (error) { return { rows: [] as FillingImportRow[], error: error instanceof Error ? error.message : 'Dosya okunamadı' }; }
  }, [matrix, fields, workOrderNumber, machineNames, defaultMachine, records]);
  const ready = preview.rows.filter(row => !row.errors.length && !row.duplicate && !excluded.includes(row.rowNumber) && outcomes[row.rowNumber] !== 'Kaydedildi');
  const loadFile = async (file?: File) => {
    if (!file) return;
    setFileError(''); setMatrix([]); setOutcomes({}); setExcluded([]);
    if (file.size > 10 * 1024 * 1024) { setFileError('Excel dosyası en fazla 10 MB olabilir.'); return; }
    setReading(true);
    try {
      const XLSX = await import('xlsx');
      const workbook = XLSX.read(await file.arrayBuffer(), { type: 'array' });
      const sheet = workbook.Sheets[workbook.SheetNames[0]];
      if (!sheet) throw new Error('Excel sayfası bulunamadı.');
      const range = sheet['!ref'] ? XLSX.utils.decode_range(sheet['!ref']) : null;
      if (range && (range.e.r > 10000 || range.e.c > 300)) throw new Error('Dosya çok büyük bir tablo içeriyor. Yalnızca aktarılacak veri alanını bırakın.');
      const rows = XLSX.utils.sheet_to_json<unknown[]>(sheet, { header: 1, defval: '', raw: true });
      const dateColumn = rows[0]?.findIndex(value => String(value).trim().toLocaleLowerCase('tr-TR') === 'tarih') ?? -1;
      const textColumns = ['Vardiya', 'İş Emri', 'Makine', ...fields.filter(field => field.type !== 'number').map(field => field.label)];
      rows.slice(1).forEach((row, index) => {
        if (dateColumn >= 0 && typeof row[dateColumn] === 'number') {
          const date = XLSX.SSF.parse_date_code(row[dateColumn] as number, { date1904: workbook.Workbook?.WBProps?.date1904 });
          row[dateColumn] = date ? `${date.y}-${String(date.m).padStart(2, '0')}-${String(date.d).padStart(2, '0')}` : '';
        }
        textColumns.forEach(label => {
          const column = rows[0].findIndex(header => String(header).trim() === label);
          if (column >= 0 && typeof row[column] === 'number') {
            const cell = sheet[XLSX.utils.encode_cell({ r: index + 1 + (range?.s.r || 0), c: column + (range?.s.c || 0) })];
            row[column] = cell ? XLSX.utils.format_cell(cell) : String(row[column]);
          }
        });
      });
      setMatrix(rows); setFilename(file.name);
    } catch (error) { setFileError(error instanceof Error ? error.message : 'Dosya okunamadı.'); }
    finally { setReading(false); }
  };
  const downloadTemplate = async () => {
    const XLSX = await import('xlsx');
    const workbook = XLSX.utils.book_new();
    const headers = ['Tarih', 'Vardiya', 'İş Emri', 'Makine', ...fields.filter(field => !field.computed).map(field => field.label)];
    const sheet = XLSX.utils.aoa_to_sheet([headers]);
    sheet['!cols'] = headers.map(() => ({ wch: 22 }));
    XLSX.utils.book_append_sheet(workbook, sheet, 'Veri Girişi');
    XLSX.writeFile(workbook, `${workOrderNumber}_${processName.replace(/[^a-zA-Z0-9çğıöşüÇĞİÖŞÜ_-]/g, '-')}_Sablon.xlsx`);
  };
  const confirm = async () => {
    if (saving || !ready.length) return;
    setSaving(true);
    try { await onImport(ready, (rowNumber, error) => setOutcomes(previous => ({ ...previous, [rowNumber]: error ? `Hata: ${error}` : 'Kaydedildi' }))); }
    catch (error) { setFileError(error instanceof Error ? error.message : 'Aktarım tamamlanamadı.'); }
    finally { setSaving(false); }
  };
  return <Dialog open={open} onOpenChange={value => { if (!saving && !reading) onOpenChange(value); }}><DialogContent className="flex max-h-[90dvh] max-w-6xl flex-col overflow-hidden"><DialogHeader><DialogTitle>Excel'den Veri Aktar</DialogTitle><DialogDescription>{processName} · İş Emri {workOrderNumber}</DialogDescription></DialogHeader><div className="flex flex-wrap items-end gap-3"><div className="min-w-52 flex-1 space-y-1"><label className="text-sm font-medium" htmlFor="filling-excel-file">Excel Dosyası</label><Input id="filling-excel-file" type="file" accept=".xlsx,.xls" disabled={saving || reading} onChange={event => { void loadFile(event.target.files?.[0]); event.target.value = ''; }} /></div><div className="min-w-52 space-y-1"><div className="text-sm font-medium">Excel'de makine boşsa</div><Select value={defaultMachine} disabled={saving || reading} onValueChange={value => { setDefaultMachine(value); setOutcomes({}); }}><SelectTrigger aria-label="Boş makine hücreleri için makine seçin"><SelectValue placeholder="Makine seçin" /></SelectTrigger><SelectContent>{machineNames.map(name => <SelectItem key={name} value={name}>{name}</SelectItem>)}</SelectContent></Select></div><Button variant="outline" disabled={saving || reading} onClick={downloadTemplate}><FileDown className="mr-2 h-4 w-4" />Boş Şablon İndir</Button></div>{reading && <div className="flex items-center gap-2 text-sm"><Loader2 className="h-4 w-4 animate-spin" />Dosya okunuyor</div>}{(fileError || preview.error) && <p className="rounded-lg bg-red-50 p-3 text-sm text-red-700">{fileError || preview.error}</p>}{filename && <p className="text-sm text-muted-foreground">{filename} · {preview.rows.length} satır · {ready.length} aktarılabilir · {preview.rows.filter(row => row.duplicate).length} tekrar · {preview.rows.filter(row => row.errors.length).length} hatalı</p>}<div className="min-h-0 flex-1 overflow-auto rounded-lg border"><table className="w-max min-w-full text-xs"><thead className="sticky top-0 bg-muted"><tr>{['Seç', 'Excel Satırı', 'Durum', 'Tarih', 'Vardiya', 'Makine', ...fields.filter(field => !field.computed).map(field => field.label)].map((label, i) => <th key={i} className="border-b px-3 py-2 text-left">{label}</th>)}</tr></thead><tbody>{preview.rows.map(row => {
    const status = outcomes[row.rowNumber] || (row.errors.length ? row.errors.join(' · ') : row.duplicate ? 'Tekrar — aktarılmayacak' : 'Hazır');
    return <tr key={row.rowNumber} className={row.errors.length || outcomes[row.rowNumber]?.startsWith('Hata:') ? 'bg-red-50' : 'border-b'}><td className="px-3 py-2"><input type="checkbox" aria-label={`${row.rowNumber}. satırı aktar`} disabled={saving || row.duplicate || !!row.errors.length || outcomes[row.rowNumber] === 'Kaydedildi'} checked={!excluded.includes(row.rowNumber) && !row.duplicate && !row.errors.length && outcomes[row.rowNumber] !== 'Kaydedildi'} onChange={event => setExcluded(previous => event.target.checked ? previous.filter(number => number !== row.rowNumber) : [...previous, row.rowNumber])} /></td><td className="px-3 py-2">{row.rowNumber}</td><td className="max-w-80 whitespace-normal px-3 py-2">{status}</td><td className="px-3 py-2">{row.date}</td><td className="px-3 py-2">{row.shift}</td><td className="px-3 py-2">{row.machineName}</td>{fields.filter(field => !field.computed).map(field => <td key={field.key} className="px-3 py-2">{row.values[field.key]}</td>)}</tr>;
  })}</tbody></table></div><DialogFooter><Button variant="outline" disabled={saving || reading} onClick={() => onOpenChange(false)}>Kapat</Button><Button disabled={saving || reading || !ready.length} onClick={confirm}>{saving ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Upload className="mr-2 h-4 w-4" />}Onayla ve Aktar ({ready.length})</Button></DialogFooter></DialogContent></Dialog>;
}
