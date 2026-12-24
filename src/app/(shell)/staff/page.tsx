import { UserPlus, UsersRound } from "lucide-react";
import type { Metadata } from "next";
import { BentoGrid, Card } from "@/components/card";
import { IconPill, PageHeadline } from "@/components/page-headline";
import { INVITATION_DAYS, listInvitations } from "@/operations/invitations";
import { isAllowed, permissionToManage } from "@/operations/permissions";
import { roleNames, roles } from "@/operations/roles";
import { requireActingStaffMember } from "@/server/acting-staff-member";
import { getDependencies } from "@/server/dependencies";
import { NotAllowed } from "../not-allowed";
import { InvitationList, type InvitationRow } from "./invitation-list";
import { InviteForm } from "./invite-form";

export const metadata: Metadata = { title: "Staff" };

const DAY = 24 * 60 * 60 * 1000;

/** Counts the day that has begun, so that a new Invitation has all of its days left. */
function describeTimeLeft(milliseconds: number) {
  const days = Math.ceil(milliseconds / DAY);
  return days === 1 ? "1 day left" : `${days} days left`;
}

export default async function StaffPage() {
  const actor = await requireActingStaffMember();
  if (!isAllowed(actor, "staff:manage")) return <NotAllowed actor={actor} />;

  const dependencies = getDependencies();
  const invitations = await listInvitations(dependencies, actor);
  const now = dependencies.clock.now().getTime();

  const rows = invitations.map(({ id, email, role, status, invitedBy, expiresAt }) => {
    const details = [roleNames[role], `invited by ${invitedBy}`];
    if (status === "pending") details.push(describeTimeLeft(expiresAt.getTime() - now));
    const isOver = status === "accepted" || status === "revoked";
    return {
      id,
      email,
      status,
      details: details.join(", "),
      canChange: !isOver && isAllowed(actor, permissionToManage(role)),
    } satisfies InvitationRow;
  });

  return (
    <>
      <PageHeadline>
        The people <IconPill icon={UsersRound} /> who run your{" "}
        <IconPill icon={UserPlus} tone="inverse" /> store
      </PageHeadline>
      <BentoGrid>
        <Card title="Invite someone" className="sm:col-span-2">
          <p className="text-muted-foreground">
            They get an email with a link to join, which works once, for {INVITATION_DAYS} days.
          </p>
          <InviteForm roles={roles.filter((role) => isAllowed(actor, permissionToManage(role)))} />
        </Card>
        <Card title="Invitations" className="sm:col-span-2">
          {rows.length === 0 ? (
            <p className="text-muted-foreground">Nobody has been invited yet.</p>
          ) : (
            <InvitationList invitations={rows} />
          )}
        </Card>
      </BentoGrid>
    </>
  );
}
