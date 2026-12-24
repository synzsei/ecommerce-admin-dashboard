import { KeyRound } from "lucide-react";
import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { IconPill, PageHeadline } from "@/components/page-headline";
import { findActingStaffMember } from "@/server/acting-staff-member";
import { SignInForm } from "./sign-in-form";

export const metadata: Metadata = { title: "Sign in" };

export default async function SignInPage() {
  if (await findActingStaffMember()) redirect("/");

  return (
    <main className="mx-auto flex min-h-dvh max-w-md flex-col justify-center gap-6 p-3">
      <PageHeadline>
        Sign <IconPill icon={KeyRound} /> in
      </PageHeadline>
      <div className="rounded-card bg-card p-6">
        <SignInForm />
      </div>
    </main>
  );
}
