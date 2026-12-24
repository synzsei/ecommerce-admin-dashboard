import type { StaffMember } from "./staff-member";

/** What each Role may do. Code asks for a permission, never for a Role. */
const permissions = {
  owner: ["appearance:set-default"],
  admin: [],
  manager: [],
  support: [],
} as const satisfies Record<StaffMember["role"], readonly string[]>;

export type Permission = (typeof permissions)[keyof typeof permissions][number];

export class NotAllowedError extends Error {
  constructor(permission: Permission) {
    super(`This needs the permission ${permission}.`);
    this.name = "NotAllowedError";
  }
}

/** For showing only what will work. It protects nothing: operations call requirePermission. */
export function isAllowed(actor: StaffMember, permission: Permission) {
  const allowed: readonly Permission[] = permissions[actor.role];
  return allowed.includes(permission);
}

export function requirePermission(actor: StaffMember, permission: Permission) {
  if (!isAllowed(actor, permission)) throw new NotAllowedError(permission);
}
