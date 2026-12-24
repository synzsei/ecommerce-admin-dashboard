import { Palette } from "lucide-react";
import type { Metadata } from "next";
import { IconPill, PageHeadline } from "@/components/page-headline";
import { getDefaultAppearance } from "@/operations/default-appearance";
import { isAllowed } from "@/operations/permissions";
import { requireActingStaffMember } from "@/server/acting-staff-member";
import { getDependencies } from "@/server/dependencies";
import { DashboardTabs } from "../dashboard-tabs";
import { AppearanceForm } from "./appearance-form";
import { DefaultAppearanceForm } from "./default-appearance-form";

export const metadata: Metadata = { title: "Appearance" };

export default async function AppearancePage() {
  const actor = await requireActingStaffMember();

  return (
    <>
      <PageHeadline>
        Make the dashboard <IconPill icon={Palette} /> yours
      </PageHeadline>
      <DashboardTabs />
      <AppearanceForm />
      {isAllowed(actor, "appearance:set-default") && (
        <DefaultAppearanceForm saved={await getDefaultAppearance(getDependencies(), actor)} />
      )}
    </>
  );
}
