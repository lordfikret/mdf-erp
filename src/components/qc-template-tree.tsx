"use client";
import { FolderOpen, FileText } from 'lucide-react';
import type { ReactNode } from 'react';
import { groupQCTemplates, type QCTemplate } from '@/lib/quality-control';
import { cn } from '@/lib/utils';
import { FitSingleLineText } from '@/components/fit-single-line-text';

export function QCTemplateTree({ templates, selectedId, onSelect, disabled, actions, groupActions, buttonMode = false }: { templates: QCTemplate[]; selectedId?: string | null; onSelect: (template: QCTemplate) => void; disabled?: boolean; actions?: (template: QCTemplate) => ReactNode; groupActions?: (name: string, index: number, count: number) => ReactNode; buttonMode?: boolean }) {
  const groups = groupQCTemplates(templates);
  return <div className="grid grid-cols-2 items-start gap-3 2xl:grid-cols-3">
    {groups.map((group, index) => <section key={group.name} aria-label={group.name} className="min-w-0 rounded-xl border bg-background">
      <div className={cn("flex flex-wrap items-center justify-between gap-1 rounded-t-xl border-b bg-muted/50", buttonMode ? "px-2 py-1" : "p-3")}>
        <h2 className={cn("flex min-w-0 items-center font-semibold", buttonMode ? "flex-1 gap-1 text-xs leading-4" : "gap-2 text-base")}><FolderOpen className={cn("shrink-0 text-primary", buttonMode ? "h-3 w-3" : "h-4 w-4")} />{buttonMode ? <FitSingleLineText maximum={12}>{group.name}</FitSingleLineText> : <span className="break-words">{group.name}</span>}<span className={cn("shrink-0 font-normal text-muted-foreground", buttonMode ? "text-[10px]" : "text-xs")}>({group.templates.length})</span></h2>
        {groupActions && <div className="flex gap-1">{groupActions(group.name, index, groups.length)}</div>}
      </div>
      <div className="grid gap-2 p-2 lg:grid-cols-2">{group.templates.map(template => <div key={template.id} className={cn('min-w-0 rounded-lg', !buttonMode && 'border', !buttonMode && selectedId === template.id && 'border-primary bg-primary/5')}>
        <button type="button" aria-pressed={selectedId === template.id} disabled={disabled} onClick={() => onSelect(template)} className={cn("flex min-w-0 w-full gap-2 disabled:opacity-50", buttonMode ? "min-h-7 items-center justify-center rounded-lg border px-2 py-1 text-center text-sm font-semibold leading-4 transition" : "min-h-11 items-start px-2 py-3 text-left text-sm", buttonMode && (selectedId === template.id ? "border-primary bg-primary text-primary-foreground" : "border-input bg-background hover:border-primary hover:bg-primary/5"))}>{!buttonMode && <FileText className="mt-0.5 h-4 w-4 shrink-0 text-muted-foreground" />}{buttonMode ? <FitSingleLineText>{template.name}</FitSingleLineText> : <span className="min-w-0 flex-1 break-words font-medium">{template.name}</span>}{template.isActive === false && <span className="shrink-0 text-xs text-muted-foreground">Pasif</span>}</button>
        {actions && <div className="border-t p-2">{actions(template)}</div>}
      </div>)}</div>
    </section>)}
  </div>;
}
