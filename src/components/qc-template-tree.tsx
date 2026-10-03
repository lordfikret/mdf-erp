"use client";
import { FolderOpen, FileText } from 'lucide-react';
import type { ReactNode } from 'react';
import { groupQCTemplates, type QCTemplate } from '@/lib/quality-control';
import { cn } from '@/lib/utils';

export function QCTemplateTree({ templates, selectedId, onSelect, disabled, actions, groupActions }: { templates: QCTemplate[]; selectedId?: string | null; onSelect: (template: QCTemplate) => void; disabled?: boolean; actions?: (template: QCTemplate) => ReactNode; groupActions?: (name: string, index: number, count: number) => ReactNode }) {
  const groups = groupQCTemplates(templates);
  return <div className="space-y-3">{groups.map((group, index) => <details key={group.name} open className="rounded-xl border bg-background"><summary className="cursor-pointer rounded-t-xl bg-muted/50 p-3 text-sm font-semibold"><span className="inline-flex items-center gap-2"><FolderOpen className="h-4 w-4 text-primary" />{group.name}<span className="text-xs font-normal text-muted-foreground">({group.templates.length})</span></span></summary>{groupActions && <div className="flex justify-end gap-1 border-b px-2 py-1">{groupActions(group.name, index, groups.length)}</div>}<div className="grid gap-2 p-2 sm:grid-cols-2 xl:grid-cols-1">{group.templates.map(template => <div key={template.id} className={cn('rounded-lg border', selectedId === template.id && 'border-primary bg-primary/5')}><button type="button" disabled={disabled} onClick={() => onSelect(template)} className="flex min-h-11 w-full items-start gap-2 px-3 py-2 text-left text-sm disabled:opacity-50"><FileText className="mt-0.5 h-4 w-4 shrink-0 text-muted-foreground" /><span className="min-w-0 flex-1 break-words font-medium">{template.name}</span>{template.isActive === false && <span className="text-xs text-muted-foreground">Pasif</span>}</button>{actions && <div className="flex flex-wrap items-center gap-1 border-t px-2 py-1">{actions(template)}</div>}</div>)}</div></details>)}</div>;
}
