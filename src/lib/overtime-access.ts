import type { Permission } from './permissions';

export function canViewOvertimeReports(has: (permission: Permission) => boolean) {
  // People who could already export or e-mail reports keep access to the report tab.
  return has('view_overtime') && (has('view_overtime_reports') || has('export_overtime') || has('send_overtime_email'));
}
