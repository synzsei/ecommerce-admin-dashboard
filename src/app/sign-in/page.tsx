import { KeyRound } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { IconPill, PageHeadline } from "@/components/page-headline";
import { SignedOutPage } from "@/components/signed-out-page";
import { findActingStaffMember } from "@/server/acting-staff-member";
import { SignInForm } from "./sign-in-form";

export const metadata: Metadata = { title: "Sign in" };

export default async function SignInPage() {
  if (await findActingStaffMember()) redirect("/");

  return (
    <SignedOutPage>
      <PageHeadline>
        Sign <IconPill icon={KeyRound} /> in
      </PageHeadline>
      <div className="rounded-card bg-card p-6">
        <SignInForm />
      </div>
      <Link href="/forgot-password" className="self-start py-1 underline">
        Forgot your password?
      </Link>
    </SignedOutPage>
  );
}
