import clsx from "clsx";
import { Check, KeyRound, Minus } from "lucide-react";
import type { Metadata } from "next";
import { IconPill, PageHeadline } from "@/components/page-headline";
import { isAllowed, permissionGroups } from "@/operations/permissions";
import { roleNames, roles } from "@/operations/roles";
import { requireActingStaffMember } from "@/server/acting-staff-member";
import { DashboardTabs } from "../dashboard-tabs";

export const metadata: Metadata = { title: "Roles" };

/** Asks the same function as every operation does, so it cannot differ from what is enforced. */
export default async function RolesPage() {
  const actor = await requireActingStaffMember();
  const ownColumn = (role: string) => role === actor.role && "bg-tint";

  return (
    <>
      <PageHeadline>
        What each <IconPill icon={KeyRound} /> Role can do
      </PageHeadline>
      <DashboardTabs />
      <section className="flex flex-col gap-4 rounded-card bg-card px-3 py-6 sm:p-6">
        <p className="px-1">Your Role is {roleNames[actor.role]}. Its column is highlighted.</p>
        <table className="w-full table-fixed border-collapse text-left">
          <thead>
            <tr>
              <td className="w-1/3 sm:w-1/2" />
              {roles.map((role) => (
                <th
                  key={role}
                  scope="col"
                  className={clsx(
                    "rounded-t-menu-item py-3 text-center text-xs font-medium tracking-tight sm:text-base sm:tracking-normal",
                    ownColumn(role),
                  )}
                >
                  {roleNames[role]}
                </th>
              ))}
            </tr>
          </thead>
          {permissionGroups.map(({ area, permissions }) => (
            <tbody key={area}>
              <tr>
                <th scope="rowgroup" className="px-1 pt-6 pb-2 font-display text-xl font-medium">
                  {area}
                </th>
                {roles.map((role) => (
                  <td key={role} aria-hidden className={clsx(ownColumn(role))} />
                ))}
              </tr>
              {permissions.map(({ id, description }) => (
                <tr key={id} className="border-t border-border">
                  <th scope="row" className="px-1 py-3 text-sm font-normal sm:text-base">
                    {description}
                  </th>
                  {roles.map((role) => {
                    const isIncluded = isAllowed({ role }, id);
                    const Icon = isIncluded ? Check : Minus;
                    return (
                      <td key={role} className={clsx("text-center", ownColumn(role))}>
                        <Icon
                          aria-hidden
                          className={clsx("mx-auto size-5", !isIncluded && "text-muted-foreground")}
                        />
                        <span className="sr-only">{isIncluded ? "Yes" : "No"}</span>
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          ))}
        </table>
      </section>
    </>
  );
}
