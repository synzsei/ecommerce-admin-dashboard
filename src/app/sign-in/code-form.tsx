"use client";

import { useRouter } from "next/navigation";
import { useActionState, useState } from "react";
import { Button } from "@/components/button";
import { TextField } from "@/components/text-field";
import { authClient } from "../auth-client";
import { describeProblem, describeStartOver } from "./problems";

/** The second step of signing in, once the password was accepted. */
export function CodeForm({ onStartOver }: { onStartOver: (problem: string) => void }) {
  const router = useRouter();
  const [hasApp, setHasApp] = useState(true);
  const [problem, action, isPending] = useActionState(enterCode, undefined);

  async function enterCode(_previous: string | undefined, form: FormData) {
    // Backup codes are in lowercase, and apps may show a space in the middle.
    const code = String(form.get("code")).replaceAll(/\s/g, "").toLowerCase();
    const { error } = hasApp
      ? await authClient.twoFactor.verifyTotp({ code })
      : await authClient.twoFactor.verifyBackupCode({ code });
    if (error) {
      const startOver = describeStartOver(error);
      if (startOver) {
        onStartOver(startOver);
        return;
      }
      return describeProblem(error, "That code is not right.");
    }
    router.replace("/");
    router.refresh();
  }

  return (
    <form action={action} className="flex flex-col gap-4">
      {/* The key empties the field, and moves the focus there, when the other kind is asked for. */}
      <TextField
        key={String(hasApp)}
        label={hasApp ? "Code from your authenticator app" : "Backup code"}
        name="code"
        inputMode={hasApp ? "numeric" : undefined}
        autoComplete={hasApp ? "one-time-code" : "off"}
        autoCapitalize="none"
        required
        autoFocus
      />
      <p role="alert" className="text-error empty:hidden">
        {problem}
      </p>
      <Button type="submit" disabled={isPending}>
        {isPending ? "Checking…" : "Continue"}
      </Button>
      <Button variant="secondary" disabled={isPending} onClick={() => setHasApp(!hasApp)}>
        {hasApp ? "Use a backup code" : "Use your authenticator app"}
      </Button>
    </form>
  );
}
