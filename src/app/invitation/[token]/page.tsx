import { Handshake, Link2Off } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { buttonStyle } from "@/components/button";
import { IconPill, PageHeadline } from "@/components/page-headline";
import { SignedOutPage } from "@/components/signed-out-page";
import { findInvitation } from "@/operations/invitations";
import { roleNames } from "@/operations/roles";
import { getDependencies } from "@/server/dependencies";
import { AcceptForm } from "./accept-form";

export const metadata: Metadata = { title: "Invitation" };

/** Where the link in an Invitation leads. Nobody needs to be signed in. */
export default async function InvitationPage({ params }: PageProps<"/invitation/[token]">) {
  const { token } = await params;
  const found = await findInvitation(getDependencies(), token);

  return (
    <SignedOutPage>
      {found.isOpen ? (
        <>
          <PageHeadline>
            Join <IconPill icon={Handshake} /> {found.storeName}
          </PageHeadline>
          <p>
            Your Role will be <strong className="font-medium">{roleNames[found.role]}</strong>.
          </p>
          <div className="rounded-card bg-card p-6">
            <AcceptForm token={token} email={found.email} storeName={found.storeName} />
          </div>
        </>
      ) : (
        <>
          <PageHeadline>
            This link <IconPill icon={Link2Off} /> does not work
          </PageHeadline>
          <p>{found.reason}</p>
          <p>
            If you have joined already, sign in. If not, ask whoever invited you for a new link.
          </p>
          <Link href="/sign-in" className={`${buttonStyle()} self-start`}>
            Go to sign-in
          </Link>
        </>
      )}
    </SignedOutPage>
  );
}
