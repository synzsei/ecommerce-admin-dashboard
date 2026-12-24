"use client";

import { useRouter } from "next/navigation";
import { useActionState } from "react";
import { unexpectedProblem } from "@/app/outcome";
import { authClient } from "@/app/auth-client";
import { Button } from "@/components/button";
import { TextField } from "@/components/text-field";
import { PASSWORD_LENGTH } from "@/operations/password";
import { accept } from "./actions";

type AcceptFormProps = { token: string; email: string; storeName: string };
type Attempt = { name: string; problem?: string };

export function AcceptForm({ token, email, storeName }: AcceptFormProps) {
  const router = useRouter();
  const [attempt, action, isPending] = useActionState(join, { name: "" });

  async function join(_previous: Attempt, form: FormData): Promise<Attempt> {
    const name = String(form.get("name"));
    const password = String(form.get("password"));
    try {
      const { problem } = await accept({ token, name, password });
      if (problem) return { name, problem };
    } catch {
      return { name, problem: unexpectedProblem };
    }

    // They have joined by now, so if this fails they can still sign in themselves.
    const { error } = await authClient.signIn.email({ email, password });
    router.replace(error ? "/sign-in" : "/");
    router.refresh();
    return { name };
  }

  return (
    <form action={action} className="flex flex-col gap-4">
      <TextField label="Email" type="email" autoComplete="username" readOnly value={email} />
      <TextField
        label="Your name"
        name="name"
        autoComplete="name"
        required
        defaultValue={attempt.name}
      />
      <TextField
        label={`Password, at least ${PASSWORD_LENGTH.min} characters`}
        type="password"
        name="password"
        autoComplete="new-password"
        required
        minLength={PASSWORD_LENGTH.min}
        maxLength={PASSWORD_LENGTH.max}
      />
      <p role="alert" className="text-error empty:hidden">
        {attempt.problem}
      </p>
      <Button type="submit" disabled={isPending}>
        {isPending ? "Joining…" : `Join ${storeName}`}
      </Button>
    </form>
  );
}
