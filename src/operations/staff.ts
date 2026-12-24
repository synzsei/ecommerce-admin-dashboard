import { and, eq, isNull, ne, sql } from "drizzle-orm";
import { z } from "zod";
import { recordActivity } from "./activity";
import type { Dependencies } from "./dependencies";
import { isAllowed, permissionToManage, requirePermission } from "./permissions";
import { RefusedError } from "./refused-error";
import { roles, type Role } from "./roles";
import type { StaffMember } from "./staff-member";
import type { Transaction } from "@/server/db/database";
import { session, staffMember, store } from "@/server/db/schema";

/** Everyone who works or worked on the Store, by name, with the Deactivated last. */
export async function listStaff({ db }: Dependencies, actor: StaffMember) {
  requirePermission(actor, "staff:manage");
  const found = await db
    .select()
    .from(staffMember)
    .orderBy(
      sql`${staffMember.deactivatedAt} is not null`,
      sql`lower(${staffMember.name})`,
      staffMember.email,
    );

  return found.map(({ id, name, email, role, deactivatedAt }) => ({
    id,
    name,
    email,
    role,
    isDeactivated: deactivatedAt !== null,
    /** Whether the acting Staff Member may give them another Role, deactivate and reactivate them. */
    canChange: isAllowed(actor, permissionToManage(role)),
  }));
}

type StoredStaffMember = typeof staffMember.$inferSelect;

/**
 * Makes a change to a Staff Member whom the acting one may manage. Such changes happen one at a
 * time, so that two of them cannot each leave the last Owner to the other.
 */
async function changeStaffMember(
  { db }: Dependencies,
  actor: StaffMember,
  id: string,
  change: (tx: Transaction, person: StoredStaffMember) => Promise<void>,
) {
  requirePermission(actor, "staff:manage");
  await db.transaction(async (tx) => {
    // Whoever has the Store's row goes first. Anyone else waits here, then sees what they changed.
    await tx.select({ id: store.id }).from(store).for("update");
    const [person] = await tx.select().from(staffMember).where(eq(staffMember.id, id));
    if (!person) throw new RefusedError("This Staff Member does not exist.");
    requirePermission(actor, permissionToManage(person.role));
    await change(tx, person);
  });
}

/** For a change after which this Staff Member no longer acts as an Owner. */
async function requireAnotherOwner(tx: Transaction, person: StoredStaffMember) {
  if (person.role !== "owner" || person.deactivatedAt) return;
  const others = await tx.$count(
    staffMember,
    and(
      eq(staffMember.role, "owner"),
      isNull(staffMember.deactivatedAt),
      ne(staffMember.id, person.id),
    ),
  );
  if (others === 0) {
    throw new RefusedError(
      `The Store needs at least one Owner, and ${person.name} is the only one. Make someone else an Owner first.`,
    );
  }
}

/** Gives a Staff Member another Role, which applies from their next click. */
export async function changeRole(
  dependencies: Dependencies,
  actor: StaffMember,
  id: string,
  input: Role,
) {
  const role = z.enum(roles).parse(input);
  requirePermission(actor, permissionToManage(role));
  const { clock } = dependencies;

  await changeStaffMember(dependencies, actor, id, async (tx, person) => {
    if (person.role === role) return;
    await requireAnotherOwner(tx, person);
    await tx
      .update(staffMember)
      .set({ role, updatedAt: clock.now() })
      .where(eq(staffMember.id, id));
    const what = { kind: "role-changed", staffMemberId: id, from: person.role, to: role } as const;
    await recordActivity({ db: tx, clock }, actor, what);
  });
}

/** Ends a Staff Member's access at once, wherever they are signed in. */
export async function deactivate(dependencies: Dependencies, actor: StaffMember, id: string) {
  const { clock } = dependencies;

  await changeStaffMember(dependencies, actor, id, async (tx, person) => {
    if (person.deactivatedAt) return;
    await requireAnotherOwner(tx, person);
    const now = clock.now();
    await tx
      .update(staffMember)
      .set({ deactivatedAt: now, updatedAt: now })
      .where(eq(staffMember.id, id));
    await tx.delete(session).where(eq(session.userId, id));
    await recordActivity({ db: tx, clock }, actor, { kind: "deactivated", staffMemberId: id });
  });
}

/** Lets a Deactivated Staff Member sign in again, with the Role and password they had. */
export async function reactivate(dependencies: Dependencies, actor: StaffMember, id: string) {
  const { clock } = dependencies;

  await changeStaffMember(dependencies, actor, id, async (tx, person) => {
    if (!person.deactivatedAt) return;
    await tx
      .update(staffMember)
      .set({ deactivatedAt: null, updatedAt: clock.now() })
      .where(eq(staffMember.id, id));
    await recordActivity({ db: tx, clock }, actor, { kind: "reactivated", staffMemberId: id });
  });
}

/** Whether someone who gave the right password gets in. Nobody is acting yet. */
export async function maySignIn({ db }: Dependencies, id: string) {
  const isActive = and(eq(staffMember.id, id), isNull(staffMember.deactivatedAt));
  return (await db.$count(staffMember, isActive)) > 0;
}
