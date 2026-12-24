import { LifeBuoy } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { IconPill, PageHeadline } from "@/components/page-headline";
import { SignedOutPage } from "@/components/signed-out-page";
import { RequestForm } from "./request-form";

export const metadata: Metadata = { title: "Forgot your password?" };

export default function ForgotPasswordPage() {
  return (
    <SignedOutPage>
      <PageHeadline>
        Forgot your <IconPill icon={LifeBuoy} /> password?
      </PageHeadline>
      <p>Enter the address you sign in with. We email you a link to choose a new password.</p>
      <div className="rounded-card bg-card p-6">
        <RequestForm />
      </div>
      <Link href="/sign-in" className="self-start py-1 underline">
        Back to sign-in
      </Link>
    </SignedOutPage>
  );
}
