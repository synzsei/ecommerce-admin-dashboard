"use client";

import { useRouter } from "next/navigation";
import { useActionState } from "react";
import { authClient } from "./auth-client";

export function SignOutButton() {
  const router = useRouter();
  const [problem, action, isPending] = useActionState(signOut, undefined);

  async function signOut() {
    const { error } = await authClient.signOut();
    if (error) return "Signing out did not work. Try again.";

    router.replace("/sign-in");
    // Drops pages the router kept from while signed in.
    router.refresh();
    return undefined;
  }

  return (
    <form action={action}>
      <button
        type="submit"
        disabled={isPending}
        className="rounded-lg border border-stone-400 px-3 py-2 disabled:opacity-60"
      >
        Sign out
      </button>
      <p role="alert" className="text-red-700 empty:hidden">
        {problem}
      </p>
    </form>
  );
}
