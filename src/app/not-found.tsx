import { Compass } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { buttonStyle } from "@/components/button";
import { IconPill, PageHeadline } from "@/components/page-headline";

export const metadata: Metadata = { title: "Nothing here" };

export default function NotFoundPage() {
  return (
    <main className="mx-auto flex min-h-dvh max-w-xl flex-col items-start justify-center gap-6 p-3">
      <PageHeadline>
        Nothing <IconPill icon={Compass} /> here
      </PageHeadline>
      <p>This address does not lead to a page. It may be mistyped, or the page may have moved.</p>
      <Link href="/" className={buttonStyle()}>
        Go to the dashboard
      </Link>
    </main>
  );
}
