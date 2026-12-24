import type { Metadata } from "next";
import { UserRound } from "lucide-react";
import { BentoGrid, Card } from "@/components/card";
import { IconPill, PageHeadline } from "@/components/page-headline";
import type { StaffMember } from "@/operations/staff-member";
import { requireActingStaffMember } from "@/server/acting-staff-member";
import { DashboardTabs } from "../dashboard-tabs";

export const metadata: Metadata = { title: "Your profile" };

const roleNames: Record<StaffMember["role"], string> = {
  owner: "Owner",
  admin: "Admin",
  manager: "Manager",
  support: "Support",
};

export default async function ProfilePage() {
  const actor = await requireActingStaffMember();

  return (
    <>
      <PageHeadline>
        Signed in as <IconPill icon={UserRound} /> {actor.name}
      </PageHeadline>
      <DashboardTabs />
      <BentoGrid>
        <Card title="Email" className="sm:col-span-2">
          <p className="mt-auto pt-10 font-display text-3xl wrap-anywhere">{actor.email}</p>
          <p className="text-muted-foreground">You sign in with this address.</p>
        </Card>
        <Card title="Role" tone="ink" className="sm:col-span-2">
          <p className="mt-auto pt-10 font-display text-3xl">{roleNames[actor.role]}</p>
          <p>Your Role decides what you can see and change.</p>
        </Card>
      </BentoGrid>
    </>
  );
}
