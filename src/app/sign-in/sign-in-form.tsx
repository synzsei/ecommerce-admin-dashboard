"use client";

import { useRouter } from "next/navigation";
import { useActionState } from "react";
import { authClient } from "../auth-client";

type Attempt = { email: string; problem?: string };

function describeProblem(status: number) {
  // 400 is a malformed email or an overlong password, which is no reason to answer differently.
  if (status === 400 || status === 401) return "The email or password is incorrect.";
  if (status === 429) return "Too many attempts. Wait a moment, then try again.";
  return "Signing in did not work. Try again.";
}

const inputStyle = "rounded-lg border border-stone-400 bg-white px-3 py-2";

export function SignInForm() {
  const router = useRouter();
  const [attempt, action, isPending] = useActionState(signIn, { email: "" });

  async function signIn(_previous: Attempt, form: FormData): Promise<Attempt> {
    const email = String(form.get("email"));
    const password = String(form.get("password"));
    const { error } = await authClient.signIn.email({ email, password });
    if (error) return { email, problem: describeProblem(error.status) };

    router.replace("/");
    router.refresh();
    return { email };
  }

  return (
    <form action={action} className="flex flex-col gap-4">
      <label className="flex flex-col gap-1">
        Email
        <input
          type="email"
          name="email"
          autoComplete="username"
          required
          defaultValue={attempt.email}
          className={inputStyle}
        />
      </label>
      <label className="flex flex-col gap-1">
        Password
        <input
          type="password"
          name="password"
          autoComplete="current-password"
          required
          className={inputStyle}
        />
      </label>
      <p role="alert" className="text-red-700 empty:hidden">
        {attempt.problem}
      </p>
      <button
        type="submit"
        disabled={isPending}
        className="rounded-lg bg-stone-900 px-3 py-2 text-white disabled:opacity-60"
      >
        {isPending ? "Signing in…" : "Sign in"}
      </button>
    </form>
  );
}
