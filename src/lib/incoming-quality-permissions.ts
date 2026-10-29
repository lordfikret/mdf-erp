import type { Permission } from './permissions';

export const incomingQualityLegacy: Partial<Record<Permission, Permission>> = {
  view_quality_data: 'view_quality_control',
  view_gkk_tracking: 'view_quality_control',
  create_gkk_item: 'manage_gkk_definitions',
  edit_gkk_item: 'manage_gkk_definitions',
  delete_gkk_item: 'manage_gkk_definitions',
  edit_gkk_reports: 'manage_gkk_definitions',
  view_gkk_reports: 'view_quality_control',
  manage_gkk_report_templates: 'manage_gkk_definitions',
  view_reference_samples: 'view_quality_control',
  create_reference_sample: 'manage_shipments',
  edit_reference_sample: 'manage_shipments',
  delete_reference_sample: 'manage_shipments',
};

/** Missing new flags inherit old grants; explicit false always wins. No database migration. */
export function normalizeIncomingQualityPermissions(permissions: Partial<Record<Permission, boolean>>) {
  const result = { ...permissions };
  for (const [target, source] of Object.entries(incomingQualityLegacy)) {
    const permission = target as Permission;
    if (result[permission] === undefined) result[permission] = permissions[source as Permission] === true;
  }
  return result;
}

export const incomingQualityRoutes: Record<string, Permission> = {
  '/kalite-kontrol/kalite-verileri': 'view_quality_data',
  '/kalite-kontrol/haftalik-rapor': 'view_quality_weekly_report',
  '/kalite-kontrol/gkk-takip': 'view_gkk_tracking',
  '/kalite-kontrol/gkk-raporlari': 'view_gkk_reports',
  '/kalite-kontrol/sahit-numune': 'view_reference_samples',
  '/kalite-kontrol/gkk-tanimlamalari': 'manage_gkk_definitions',
};
