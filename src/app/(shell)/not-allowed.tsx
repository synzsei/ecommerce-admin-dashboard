import { Lock } from "lucide-react";
import Link from "next/link";
import { buttonStyle } from "@/components/button";
import { IconPill, PageHeadline } from "@/components/page-headline";
import { roleNames } from "@/operations/roles";
import type { StaffMember } from "@/operations/staff-member";

/** What a page shows instead of itself to a Staff Member whose Role does not include it. */
export function NotAllowed({ actor }: { actor: StaffMember }) {
  return (
    <>
      <PageHeadline>
        Not part <IconPill icon={Lock} /> of your Role
      </PageHeadline>
      <p>{roleNames[actor.role]} cannot open this page. If you need it, ask an Owner or Admin.</p>
      <Link href="/roles" className={`${buttonStyle()} self-start`}>
        See what each Role can do
      </Link>
    </>
  );
}
