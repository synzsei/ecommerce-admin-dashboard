"use client";

import Link from "next/link";
import { useActionState } from "react";
import { settle, type Outcome } from "@/app/outcome";
import { Button, buttonStyle } from "@/components/button";
import { NewPasswordField } from "@/components/new-password-field";
import { TextField } from "@/components/text-field";
import { reset } from "./actions";

type Attempt = Outcome & { isDone?: boolean };

export function ResetForm({ token, email }: { token: string; email: string }) {
  const [attempt, action, isPending] = useActionState(choose, {});

  async function choose(_previous: Attempt, form: FormData): Promise<Attempt> {
    const outcome = await settle(reset({ token, password: String(form.get("password")) }));
    return { ...outcome, isDone: !outcome.problem };
  }

  if (attempt.isDone) {
    return (
      <div role="status" className="flex flex-col items-start gap-4">
        <p>Your password was changed, and you were signed out everywhere.</p>
        <Link href="/sign-in" className={buttonStyle()}>
          Sign in
        </Link>
      </div>
    );
  }

  return (
    <form action={action} className="flex flex-col gap-4">
      <TextField label="Email" type="email" autoComplete="username" readOnly value={email} />
      <NewPasswordField label="New password" name="password" />
      <p role="alert" className="text-error empty:hidden">
        {attempt.problem}
      </p>
      <Button type="submit" disabled={isPending}>
        {isPending ? "Saving…" : "Save new password"}
      </Button>
    </form>
  );
}
