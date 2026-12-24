import { createHash, randomBytes, randomUUID } from "node:crypto";
import { desc, eq, type SQL } from "drizzle-orm";
import { z } from "zod";
import { recordActivity } from "./activity";
import { addStaffMember } from "./add-staff-member";
import type { Dependencies } from "./dependencies";
import { readStore } from "./get-store";
import { isAllowed, permissionToManage, requirePermission } from "./permissions";
import { RefusedError } from "./refused-error";
import { roleNames, roles, type Role } from "./roles";
import type { StaffMember } from "./staff-member";
import { emailInput, passwordInput } from "./staff-member-input";
import type { Transaction } from "@/server/db/database";
import { invitation, staffMember } from "@/server/db/schema";

/** How long the link in an Invitation works. */
export const INVITATION_DAYS = 7;

const invitationInput = z.object({ email: emailInput, role: z.enum(roles) });

const acceptanceInput = z.object({
  token: z.string(),
  name: z.string().trim().min(1, "Enter your name."),
  password: passwordInput,
});

type StoredInvitation = typeof invitation.$inferSelect;
export type InvitationStatus = "pending" | "accepted" | "revoked" | "expired";

function statusOf(
  { acceptedAt, revokedAt, expiresAt }: StoredInvitation,
  { clock }: Pick<Dependencies, "clock">,
): InvitationStatus {
  if (acceptedAt) return "accepted";
  if (revokedAt) return "revoked";
  return clock.now() < expiresAt ? "pending" : "expired";
}

/** Whether an Invitation can still be resent or revoked. An expired one can. */
const isUnused = ({ acceptedAt, revokedAt }: StoredInvitation) => !acceptedAt && !revokedAt;

/** Why an Invitation can no longer be used. */
const reasonsClosed: Record<Exclude<InvitationStatus, "pending">, string> = {
  accepted: "This Invitation has already been used.",
  revoked: "This Invitation was revoked.",
  expired: `This Invitation has expired. Invitations work for ${INVITATION_DAYS} days.`,
};

function hashToken(token: string) {
  return createHash("sha256").update(token).digest("hex");
}

/** A new link, which works from now until it expires. Only the email holds the token itself. */
function createLink({ clock }: Dependencies) {
  const token = randomBytes(32).toString("base64url");
  const sentAt = clock.now();
  const expiresAt = new Date(sentAt);
  expiresAt.setUTCDate(expiresAt.getUTCDate() + INVITATION_DAYS);
  return { token, stored: { tokenHash: hashToken(token), sentAt, expiresAt } };
}

type InvitationEmail = { to: string; role: Role; token: string };

/** The last step of a transaction, so that an email that cannot be sent leaves nothing behind. */
async function sendInvitation(
  { email, addressOf }: Dependencies,
  tx: Transaction,
  sender: StaffMember,
  { to, role, token }: InvitationEmail,
) {
  const { name: storeName } = await readStore(tx);
  await email.send({
    to,
    subject: `${sender.name} invites you to join ${storeName}`,
    text: [
      `${sender.name} invites you to work on ${storeName} with the Role ${roleNames[role]}.`,
      `To join, choose your name and password here:\n${addressOf(`/invitation/${token}`)}`,
      `The link works once, for ${INVITATION_DAYS} days. If you did not expect this, ignore it.`,
    ].join("\n\n"),
  });
}

/** Says what to do about the unused Invitation that this address already has. */
async function describeEarlierInvitation(tx: Transaction, actor: StaffMember, email: string) {
  const sent = await tx.select().from(invitation).where(eq(invitation.email, email));
  const earlier = sent.find(isUnused);
  return new RefusedError(
    earlier && !isAllowed(actor, permissionToManage(earlier.role))
      ? "This address already has an Invitation to become an Owner. Ask an Owner to revoke it."
      : "This address already has an Invitation. Resend or revoke that one.",
  );
}

/** Emails someone an offer to become a Staff Member with a Role. */
export async function inviteStaffMember(
  dependencies: Dependencies,
  actor: StaffMember,
  input: z.input<typeof invitationInput>,
) {
  requirePermission(actor, "staff:manage");
  const { email, role } = invitationInput.parse(input);
  requirePermission(actor, permissionToManage(role));

  const { db, clock } = dependencies;
  await db.transaction(async (tx) => {
    const { token, stored } = createLink(dependencies);
    const added = await tx
      .insert(invitation)
      .values({ id: randomUUID(), email, role, invitedBy: actor.id, ...stored })
      .onConflictDoNothing()
      .returning({ id: invitation.id });
    if (added.length === 0) throw await describeEarlierInvitation(tx, actor, email);
    // Only now, because the insert waits for anyone who is just accepting an earlier Invitation.
    if ((await tx.$count(staffMember, eq(staffMember.email, email))) > 0) {
      throw new RefusedError("This address already belongs to a Staff Member.");
    }
    await recordActivity({ db: tx, clock }, actor, { kind: "invitation-sent", email, role });
    await sendInvitation(dependencies, tx, actor, { to: email, role, token });
  });
}

/** Every Invitation there has been, the one sent last first. */
export async function listInvitations({ db, clock }: Dependencies, actor: StaffMember) {
  requirePermission(actor, "staff:manage");
  const found = await db
    .select({ stored: invitation, invitedBy: staffMember.name })
    .from(invitation)
    .innerJoin(staffMember, eq(staffMember.id, invitation.invitedBy))
    .orderBy(desc(invitation.sentAt), invitation.id);

  return found.map(({ stored, invitedBy }) => ({
    id: stored.id,
    email: stored.email,
    role: stored.role,
    status: statusOf(stored, { clock }),
    invitedBy,
    expiresAt: stored.expiresAt,
    /** Whether the acting Staff Member may resend and revoke it. */
    canChange: isUnused(stored) && isAllowed(actor, permissionToManage(stored.role)),
  }));
}

/** Reads an Invitation that is about to change. Until then, nobody else can change it. */
async function lockInvitation(tx: Transaction, which: SQL) {
  const [found] = await tx.select().from(invitation).where(which).for("update");
  return found;
}

/** For changing an Invitation that was neither used nor revoked. An expired one will do. */
async function lockForStaff(tx: Transaction, actor: StaffMember, id: string) {
  requirePermission(actor, "staff:manage");
  const found = await lockInvitation(tx, eq(invitation.id, id));
  if (!found) throw new RefusedError("This Invitation does not exist.");
  requirePermission(actor, permissionToManage(found.role));
  if (found.acceptedAt) throw new RefusedError(reasonsClosed.accepted);
  if (found.revokedAt) throw new RefusedError(reasonsClosed.revoked);
  return found;
}

/** Emails a new link, which works for as long as the first one did. Earlier links stop working. */
export async function resendInvitation(dependencies: Dependencies, actor: StaffMember, id: string) {
  const { db, clock } = dependencies;
  await db.transaction(async (tx) => {
    const { email, role } = await lockForStaff(tx, actor, id);
    const { token, stored } = createLink(dependencies);
    await tx.update(invitation).set(stored).where(eq(invitation.id, id));
    await recordActivity({ db: tx, clock }, actor, { kind: "invitation-resent", email });
    await sendInvitation(dependencies, tx, actor, { to: email, role, token });
  });
}

/** Makes the link of an Invitation stop working for good. */
export async function revokeInvitation(
  { db, clock }: Dependencies,
  actor: StaffMember,
  id: string,
) {
  await db.transaction(async (tx) => {
    const { email } = await lockForStaff(tx, actor, id);
    await tx.update(invitation).set({ revokedAt: clock.now() }).where(eq(invitation.id, id));
    await recordActivity({ db: tx, clock }, actor, { kind: "invitation-revoked", email });
  });
}

/*
 * Whoever holds the link is not a Staff Member yet, so the operations below have none acting.
 * The token stands in for a permission.
 */

const unknownLink =
  "This is not a link we know. Part of it may be missing, or a newer email may have replaced it.";

const withToken = (token: string) => eq(invitation.tokenHash, hashToken(token));

type Offer = { isOpen: true; invitation: StoredInvitation } | { isOpen: false; reason: string };

function readOffer(
  found: StoredInvitation | undefined,
  { clock }: Pick<Dependencies, "clock">,
): Offer {
  if (!found) return { isOpen: false, reason: unknownLink };
  const status = statusOf(found, { clock });
  if (status !== "pending") return { isOpen: false, reason: reasonsClosed[status] };
  return { isOpen: true, invitation: found };
}

/** What the link offers, or why it no longer does. */
export async function findInvitation({ db, clock }: Dependencies, token: string) {
  const [found] = await db.select().from(invitation).where(withToken(token));
  const offer = readOffer(found, { clock });
  if (!offer.isOpen) return offer;
  const { email, role } = offer.invitation;
  const { name: storeName } = await readStore(db);
  return { isOpen: true as const, email, role, storeName };
}

/** Makes whoever holds the link a Staff Member. */
export async function acceptInvitation(
  { db, clock }: Dependencies,
  input: z.input<typeof acceptanceInput>,
): Promise<StaffMember> {
  const { token, name, password } = acceptanceInput.parse(input);

  return db.transaction(async (tx) => {
    const offer = readOffer(await lockInvitation(tx, withToken(token)), { clock });
    if (!offer.isOpen) throw new RefusedError(offer.reason);
    const { id, email, role } = offer.invitation;
    await tx.update(invitation).set({ acceptedAt: clock.now() }).where(eq(invitation.id, id));
    const joined = await addStaffMember({ db: tx, clock }, { name, email, role, password });
    await recordActivity({ db: tx, clock }, joined, { kind: "invitation-accepted", role });
    return joined;
  });
}
