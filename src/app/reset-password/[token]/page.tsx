import { KeyRound, Link2Off } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { buttonStyle } from "@/components/button";
import { IconPill, PageHeadline } from "@/components/page-headline";
import { SignedOutPage } from "@/components/signed-out-page";
import { findPasswordReset } from "@/operations/password-reset";
import { getDependencies } from "@/server/dependencies";
import { ResetForm } from "./reset-form";

export const metadata: Metadata = { title: "Choose a new password" };

/** Where the link in a password reset leads. Nobody needs to be signed in. */
export default async function ResetPasswordPage({ params }: PageProps<"/reset-password/[token]">) {
  const { token } = await params;
  const found = await findPasswordReset(getDependencies(), token);

  return (
    <SignedOutPage>
      {found.isOpen ? (
        <>
          <PageHeadline>
            Choose a new <IconPill icon={KeyRound} /> password
          </PageHeadline>
          <div className="rounded-card bg-card p-6">
            <ResetForm token={token} email={found.email} />
          </div>
        </>
      ) : (
        <>
          <PageHeadline>
            This link <IconPill icon={Link2Off} /> does not work
          </PageHeadline>
          <p>{found.reason}</p>
          <Link href="/forgot-password" className={`${buttonStyle()} self-start`}>
            Ask for a new link
          </Link>
        </>
      )}
    </SignedOutPage>
  );
}
