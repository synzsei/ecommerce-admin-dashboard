import type { Role } from "./roles";

/**
 * Everything that needs a permission, in the words of the page that shows what each Role can do.
 * Some belong to features that are still to come.
 */
export const permissionGroups = [
  {
    area: "Products and inventory",
    permissions: [
      { id: "products:view", description: "View Products" },
      { id: "products:manage", description: "Create, change and archive Products and Categories" },
      { id: "inventory:view", description: "View stock and its history" },
      {
        id: "inventory:manage",
        description: "Record restocks, corrections and damage, and set low-stock thresholds",
      },
    ],
  },
  {
    area: "Orders",
    permissions: [
      { id: "orders:view", description: "View Orders" },
      { id: "orders:fulfill", description: "Mark Orders shipped or delivered" },
      { id: "orders:create", description: "Create Orders" },
      { id: "orders:edit", description: "Correct addresses and add notes" },
      { id: "orders:mark-paid", description: "Mark Orders paid" },
      { id: "orders:cancel", description: "Cancel Orders" },
      { id: "orders:refund", description: "Refund Orders" },
    ],
  },
  {
    area: "Customers and Reviews",
    permissions: [
      { id: "customers:view", description: "View Customers" },
      { id: "customers:manage", description: "Create, change and delete Customers" },
      { id: "customers:anonymize", description: "Anonymize Customers" },
      { id: "reviews:moderate", description: "Publish, reject and reply to Reviews" },
    ],
  },
  {
    area: "Sales",
    permissions: [
      { id: "sales:view", description: "See sales figures and Analytics" },
      { id: "discounts:manage", description: "Create and change Discounts" },
      { id: "exports:create", description: "Export lists as CSV" },
    ],
  },
  {
    area: "Staff and Store",
    permissions: [
      { id: "staff:manage", description: "Invite and manage Staff Members" },
      { id: "staff:manage-owners", description: "Invite and manage Owners" },
      { id: "settings:manage", description: "Change Store Settings" },
      { id: "activity:view", description: "See the Activity Log" },
      { id: "appearance:set-default", description: "Set the look that new staff start with" },
    ],
  },
] as const;

export type Permission = (typeof permissionGroups)[number]["permissions"][number]["id"];

const support: readonly Permission[] = [
  "products:view",
  "orders:view",
  "orders:fulfill",
  "customers:view",
  "reviews:moderate",
];

const manager: readonly Permission[] = [
  ...support,
  "products:manage",
  "inventory:view",
  "inventory:manage",
  "orders:create",
  "orders:edit",
  "orders:mark-paid",
  "orders:cancel",
  "orders:refund",
  "customers:manage",
  "sales:view",
  "discounts:manage",
  "exports:create",
];

const admin: readonly Permission[] = [
  ...manager,
  "customers:anonymize",
  "staff:manage",
  "settings:manage",
  "activity:view",
];

const owner: readonly Permission[] = [...admin, "staff:manage-owners", "appearance:set-default"];

/** What each Role may do. Code asks for a permission, never for a Role. */
const permissionsOf: Record<Role, readonly Permission[]> = { owner, admin, manager, support };

export class NotAllowedError extends Error {
  constructor(permission: Permission) {
    super(`This needs the permission ${permission}.`);
    this.name = "NotAllowedError";
  }
}

/** For showing only what will work. It protects nothing: operations call requirePermission. */
export function isAllowed({ role }: { role: Role }, permission: Permission) {
  return permissionsOf[role].includes(permission);
}

export function requirePermission(actor: { role: Role }, permission: Permission) {
  if (!isAllowed(actor, permission)) throw new NotAllowedError(permission);
}

/** What it takes to manage a Staff Member with this Role, or an Invitation to become one. */
export function permissionToManage(role: Role): Permission {
  return role === "owner" ? "staff:manage-owners" : "staff:manage";
}
