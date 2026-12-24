import { and, eq, isNull, ne, sql } from "drizzle-orm";
import { z } from "zod";
import { recordActivity, type Activity } from "./activity";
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

  return found.map(({ id, name, email, image, role, deactivatedAt }) => ({
    id,
    name,
    email,
    image,
    role,
    isDeactivated: deactivatedAt !== null,
    /** Whether the acting Staff Member may give them another Role, deactivate and reactivate them. */
    canChange: isAllowed(actor, permissionToManage(role)),
  }));
}

export type ListedStaffMember = Awaited<ReturnType<typeof listStaff>>[number];

type StoredStaffMember = typeof staffMember.$inferSelect;

type StaffChange = { values: Partial<StoredStaffMember>; what: Activity };

/**
 * Makes a change to a Staff Member whom the acting one may manage, unless there is nothing to
 * change. Such changes happen one at a time, so that two of them cannot each leave the last Owner to
 * the other.
 */
async function changeStaffMember(
  { db, clock }: Dependencies,
  actor: StaffMember,
  id: string,
  decide: (person: StoredStaffMember, tx: Transaction) => Promise<StaffChange | undefined>,
) {
  requirePermission(actor, "staff:manage");
  await db.transaction(async (tx) => {
    // Whoever has the Store's row goes first. Anyone else waits here, then sees what they changed.
    await tx.select({ id: store.id }).from(store).for("update");
    const [person] = await tx
      .select()
      .from(staffMember)
      .where(eq(staffMember.id, id))
      // Before their sessions, as when they change their password: in another order, each could end
      // up waiting for the other.
      .for("no key update");
    if (!person) throw new RefusedError("This Staff Member does not exist.");
    requirePermission(actor, permissionToManage(person.role));
    const change = await decide(person, tx);
    if (!change) return;
    await recordActivity({ db: tx, clock }, actor, change.what);
    await tx
      .update(staffMember)
      .set({ ...change.values, updatedAt: clock.now() })
      .where(eq(staffMember.id, id));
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

  await changeStaffMember(dependencies, actor, id, async (person, tx) => {
    if (person.role === role) return;
    await requireAnotherOwner(tx, person);
    return {
      values: { role },
      what: { kind: "role-changed", staffMemberId: id, from: person.role, to: role },
    };
  });
}

const endSessions = (tx: Transaction, id: string) =>
  tx.delete(session).where(eq(session.userId, id));

/** Ends a Staff Member's access at once, wherever they are signed in. */
export async function deactivate(dependencies: Dependencies, actor: StaffMember, id: string) {
  await changeStaffMember(dependencies, actor, id, async (person, tx) => {
    if (person.deactivatedAt) return;
    await requireAnotherOwner(tx, person);
    await endSessions(tx, id);
    return {
      values: { deactivatedAt: dependencies.clock.now() },
      what: { kind: "deactivated", staffMemberId: id },
    };
  });
}

/** Lets a Deactivated Staff Member sign in again, with the Role and password they had. */
export async function reactivate(dependencies: Dependencies, actor: StaffMember, id: string) {
  await changeStaffMember(dependencies, actor, id, async (person, tx) => {
    if (!person.deactivatedAt) return;
    // One may have begun just as they were deactivated. It must not come back to life.
    await endSessions(tx, id);
    return { values: { deactivatedAt: null }, what: { kind: "reactivated", staffMemberId: id } };
  });
}

/** Whether someone who gave the right password gets in. Nobody is acting yet. */
export async function maySignIn({ db }: Pick<Dependencies, "db">, id: string) {
  const isActive = and(eq(staffMember.id, id), isNull(staffMember.deactivatedAt));
  return (await db.$count(staffMember, isActive)) > 0;
}
