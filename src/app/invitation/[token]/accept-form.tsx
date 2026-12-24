"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useActionState } from "react";
import { settle } from "@/app/outcome";
import { authClient } from "@/app/auth-client";
import { Button, buttonStyle } from "@/components/button";
import { TextField } from "@/components/text-field";
import { PASSWORD_LENGTH } from "@/operations/password";
import { accept } from "./actions";

type AcceptFormProps = { token: string; email: string; storeName: string };
/** Has joined, but could not be signed in. */
type Attempt = { name: string; problem?: string; hasJoined?: boolean };

async function signIn(credentials: { email: string; password: string }) {
  try {
    const { error } = await authClient.signIn.email(credentials);
    return !error;
  } catch {
    // Better Auth throws when it is out of reach.
    return false;
  }
}

export function AcceptForm({ token, email, storeName }: AcceptFormProps) {
  const router = useRouter();
  const [attempt, action, isPending] = useActionState(join, { name: "" });

  async function join(_previous: Attempt, form: FormData): Promise<Attempt> {
    const name = String(form.get("name"));
    const password = String(form.get("password"));
    const { problem } = await settle(accept({ token, name, password }));
    if (problem) return { name, problem };

    if (!(await signIn({ email, password }))) return { name, hasJoined: true };
    router.replace("/");
    router.refresh();
    return { name };
  }

  if (attempt.hasJoined) {
    return (
      <div role="status" className="flex flex-col items-start gap-4">
        <p>You have joined {storeName}. Sign in with the password you just chose.</p>
        <Link href="/sign-in" className={buttonStyle()}>
          Sign in
        </Link>
      </div>
    );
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
