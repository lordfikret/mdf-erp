import type { Role, User } from './data';
import type { Permission } from './permissions';

/** Smaller sortOrder means higher authority; equal/missing ranks never delegate. */
export function canManageLowerRole(actor: Pick<User, 'role'> | null | undefined, targetRole: string | undefined, roles: Role[]) {
  if (!actor || !targetRole || !roles.some(role => role.id === targetRole)) return false;
  if (actor.role === 'Admin') return true;
  if (targetRole === 'Admin' || targetRole === actor.role) return false;
  const own = roles.find(role => role.id === actor.role);
  const target = roles.find(role => role.id === targetRole);
  if (own?.sortOrder == null || target?.sortOrder == null) return false;
  const ownRank = Number(own.sortOrder), targetRank = Number(target.sortOrder);
  return Number.isFinite(ownRank) && Number.isFinite(targetRank) && ownRank < targetRank;
}

export function assertLowerRole(actor: Pick<User, 'role'> | null | undefined, targetRole: string | undefined, roles: Role[]) {
  if (!canManageLowerRole(actor, targetRole, roles)) throw new Error('Yalnızca kendi rolünüzden aşağıdaki rolleri ve kullanıcıları yönetebilirsiniz.');
}

export function assertPermissionDelegation(previous: Partial<Record<Permission, boolean>>, next: Partial<Record<Permission, boolean>>, canGrant: (permission: Permission) => boolean) {
  // Callers skip this validator for Admin; a grantee may use but never delegate this flag.
  if ((previous.use_qc_autofill === true) !== (next.use_qc_autofill === true)) throw new Error('Otomatik doldurma yetkisini yalnızca Admin verebilir veya kaldırabilir.');
  if ((previous.view_qc_measurement_times === true) !== (next.view_qc_measurement_times === true)) throw new Error('Ölçüm giriş saatlerini görme yetkisini yalnızca Admin verebilir veya kaldırabilir.');
  for (const permission of Object.keys(next) as Permission[]) {
    if (next[permission] === true && previous[permission] !== true && !canGrant(permission)) {
      throw new Error('Kendinizde bulunmayan bir yetkiyi başkasına veremezsiniz.');
    }
  }
}

export function permissionMapsEqual(first: Role['permissions'], second: Role['permissions']) {
  return [...new Set([...Object.keys(first), ...Object.keys(second)])].every(key => first[key as Permission] === second[key as Permission]);
}

/** Save only deliberate checkbox edits, not UI-generated legacy/default flags. */
export function mergeRolePermissionEdits(original: Role['permissions'], initial: Role['permissions'], modified: Role['permissions']) {
  const result = { ...original };
  for (const key of new Set([...Object.keys(initial), ...Object.keys(modified)]) as Set<Permission>) {
    if (initial[key] !== modified[key]) {
      if (modified[key] === undefined) delete result[key];
      else result[key] = modified[key];
    }
  }
  return result;
}
