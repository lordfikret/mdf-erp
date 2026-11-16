// Eski roller yeni izinler kaydedilene kadar mevcut davranışını korur.
export const taskPermissionDefaults = {
  create_tasks: 'manage_tasks', edit_own_tasks: 'manage_tasks', delete_own_tasks: 'manage_tasks',
  update_task_status: 'view_tasks', comment_tasks: 'view_tasks',
  attach_task_comment_files: 'comment_tasks',
  manage_task_checklist: 'manage_tasks', check_task_checklist: 'view_tasks',
  manage_task_attachments: 'manage_tasks', view_task_attachments: 'view_tasks',
  view_task_history: 'view_tasks', view_task_calendar: 'view_tasks', manage_task_groups: 'manage_tasks',
  manage_task_polls: 'manage_tasks', vote_task_polls: 'view_tasks',
} as const;
export function normalizeTaskPermissions(raw: Record<string, boolean | undefined>) {
  const result = { ...raw };
  for (const [key, fallback] of Object.entries(taskPermissionDefaults)) {
    result[key] = raw.view_tasks === true && (raw[key] === undefined ? result[fallback] === true : raw[key] === true);
  }
  return result;
}
