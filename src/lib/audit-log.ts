import { addDoc, collection } from 'firebase/firestore';
import { db } from '@/lib/firebase/config';

export const AUDIT_LOGS_COLLECTION = 'audit_logs';

export type AuditAction =
  | 'create'
  | 'update'
  | 'delete'
  | 'move'
  | 'checkout'
  | 'status'
  | 'permission'
  | 'export';

export type AuditModule =
  | 'shipments'
  | 'witness_storage'
  | 'production'
  | 'work_orders'
  | 'gkk'
  | 'quarantine'
  | 'quality_control'
  | 'permissions'
  | 'tasks'
  | 'system';

export interface AuditLogEntry {
  id: string;
  action: AuditAction;
  module: AuditModule;
  entityId?: string;
  entityLabel?: string;
  summary: string;
  actorId?: string;
  actorName: string;
  actorRole?: string;
  createdAt: string;
  metadata?: Record<string, unknown>;
}

export interface LogAuditInput {
  action: AuditAction;
  module: AuditModule;
  entityId?: string;
  entityLabel?: string;
  summary: string;
  actor?: { id?: string; name?: string; role?: string } | null;
  actorName?: string;
  metadata?: Record<string, unknown>;
}

export const AUDIT_MODULE_LABELS: Record<AuditModule, string> = {
  shipments: 'Sevkiyatlar',
  witness_storage: 'Şahit Numune Deposu',
  production: 'Üretim Kayıtları',
  work_orders: 'İş Emirleri',
  gkk: 'GKK Takip',
  quarantine: 'Karantina',
  quality_control: 'Kalite Kontrol',
  permissions: 'Yetki & Kullanıcılar',
  tasks: 'Görevler',
  system: 'Sistem',
};

export const AUDIT_ACTION_LABELS: Record<AuditAction, string> = {
  create: 'Oluşturma',
  update: 'Güncelleme',
  delete: 'Silme',
  move: 'Taşıma',
  checkout: 'Çıkış',
  status: 'Durum Değişikliği',
  permission: 'Yetki Değişikliği',
  export: 'Dışa Aktarım',
};

function sanitizeRecord(obj?: Record<string, unknown>): Record<string, unknown> | undefined {
  if (!obj) return undefined;
  const clean: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(obj)) {
    if (v !== undefined) clean[k] = v;
  }
  return Object.keys(clean).length > 0 ? clean : undefined;
}

/**
 * Merkezi işlem geçmişine (audit_logs) güvenli şekilde kayıt yazar.
 * Hata durumunda ana iş akışını asla kesmez.
 */
export async function logAuditEvent(input: LogAuditInput): Promise<void> {
  try {
    const payload: Record<string, unknown> = {
      action: input.action,
      module: input.module,
      summary: input.summary,
      actorName: input.actor?.name || input.actorName || 'Sistem',
      createdAt: new Date().toISOString(),
    };
    if (input.entityId) payload.entityId = String(input.entityId);
    if (input.entityLabel) payload.entityLabel = String(input.entityLabel);
    if (input.actor?.id) payload.actorId = String(input.actor.id);
    if (input.actor?.role) payload.actorRole = String(input.actor.role);
    const meta = sanitizeRecord(input.metadata);
    if (meta) payload.metadata = meta;

    await addDoc(collection(db, AUDIT_LOGS_COLLECTION), payload);
  } catch (err) {
    console.warn('[audit-log] Kayıt yazılamadı:', err);
  }
}
