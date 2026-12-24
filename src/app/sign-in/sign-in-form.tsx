"use client";

import { useRouter } from "next/navigation";
import { useActionState } from "react";
import { Button } from "@/components/button";
import { TextField } from "@/components/text-field";
import { authClient } from "../auth-client";

type Attempt = { email: string; problem?: string };

function describeProblem({ status, code }: { status: number; code?: string }) {
  if (code === "DEACTIVATED") return "You no longer have access. Ask an Owner or Admin.";
  // 400 is a malformed email or an overlong password, which is no reason to answer differently.
  if (status === 400 || status === 401) return "The email or password is incorrect.";
  if (status === 429) return "Too many attempts. Wait a moment, then try again.";
  return "Signing in did not work. Try again.";
}

export function SignInForm() {
  const router = useRouter();
  const [attempt, action, isPending] = useActionState(signIn, { email: "" });

  async function signIn(_previous: Attempt, form: FormData): Promise<Attempt> {
    const email = String(form.get("email"));
    const password = String(form.get("password"));
    const { error } = await authClient.signIn.email({ email, password });
    if (error) return { email, problem: describeProblem(error) };

    router.replace("/");
    router.refresh();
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
