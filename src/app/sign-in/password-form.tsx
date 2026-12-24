"use client";

import { useRouter } from "next/navigation";
import { useActionState } from "react";
import { Button } from "@/components/button";
import { TextField } from "@/components/text-field";
import { authClient } from "../auth-client";
import { describeProblem } from "./problems";

/** What was entered, and why it did not work. */
export type Attempt = { email: string; problem?: string };

type PasswordFormProps = {
  /** What is filled in at first, and why someone is back here after entering a code. */
  start: Attempt;
  onCodeNeeded: (email: string) => void;
};

export function PasswordForm({ start, onCodeNeeded }: PasswordFormProps) {
  const router = useRouter();
  const [attempt, action, isPending] = useActionState(signIn, start);

  async function signIn(_previous: Attempt, form: FormData): Promise<Attempt> {
    const email = String(form.get("email"));
    const password = String(form.get("password"));
    const { data, error } = await authClient.signIn.email({ email, password });
    if (error)
      return { email, problem: describeProblem(error, "The email or password is incorrect.") };

    if ("twoFactorRedirect" in data) {
      onCodeNeeded(email);
    } else {
      router.replace("/");
      router.refresh();
    }
    return { email };
  }

  return (
    <form action={action} className="flex flex-col gap-4">
      <TextField
        label="Email"
        type="email"
        name="email"
        autoComplete="username"
        required
        defaultValue={attempt.email}
      />
      <TextField
        label="Password"
        type="password"
        name="password"
        autoComplete="current-password"
        required
        autoFocus={Boolean(start.problem)}
      />
      <p role="alert" className="text-error empty:hidden">
        {attempt.problem}
      </p>
      <Button type="submit" disabled={isPending}>
        {isPending ? "Signing in…" : "Sign in"}
      </Button>
    </form>
  );
}
