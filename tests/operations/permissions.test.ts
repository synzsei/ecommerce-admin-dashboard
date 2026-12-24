import { expect, test } from "vitest";
import { isAllowed, permissionGroups, type Permission } from "@/operations/permissions";
import { roles } from "@/operations/roles";

/** Written out from the table of Roles in the spec, from the Role that may do most to least. */
const refusedTo: Record<(typeof roles)[number], Permission[]> = {
  owner: [],
  admin: ["staff:manage-owners", "appearance:set-default"],
  manager: [
    "staff:manage-owners",
    "appearance:set-default",
    "staff:manage",
    "settings:manage",
    "activity:view",
    "customers:anonymize",
  ],
  support: [
    "staff:manage-owners",
    "appearance:set-default",
    "staff:manage",
    "settings:manage",
    "activity:view",
    "customers:anonymize",
    "products:manage",
    "inventory:view",
    "inventory:manage",
    "orders:create",
    "orders:edit",
    "orders:mark-paid",
    "orders:cancel",
    "orders:refund",
    "customers:manage",
    "discounts:manage",
    "sales:view",
    "exports:create",
  ],
};

test.for(roles)(
  "a Staff Member with the Role %s may do what the spec says, and no more",
  (role) => {
    const refused = permissionGroups
      .flatMap((group) => group.permissions.map(({ id }) => id))
      .filter((permission) => !isAllowed({ role }, permission));

    expect(refused.toSorted()).toEqual(refusedTo[role].toSorted());
  },
);

test("Support may view, fulfill and moderate", () => {
  for (const permission of [
    "products:view",
    "orders:view",
    "orders:fulfill",
    "customers:view",
    "reviews:moderate",
  ] as const) {
    expect(isAllowed({ role: "support" }, permission), permission).toBe(true);
  }
});
