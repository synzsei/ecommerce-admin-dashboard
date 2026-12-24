import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { findActingStaffMember } from "@/server/acting-staff-member";
import { SignInForm } from "./sign-in-form";

export const metadata: Metadata = { title: "Sign in" };

export default async function SignInPage() {
  if (await findActingStaffMember()) redirect("/");

  return (
    <main className="mx-auto flex min-h-dvh max-w-sm flex-col justify-center gap-6 p-6">
      <h1 className="text-3xl font-medium">Sign in</h1>
      <SignInForm />
    </main>
  );
}
