"use client";

import { useState } from "react";
import { useChange } from "@/app/use-change";
import { Button } from "@/components/button";
import { ChangeMessage } from "@/components/change-message";
import { NewPasswordField } from "@/components/new-password-field";
import { TextField } from "@/components/text-field";
import { changePassword } from "./actions";

const blank = { currentPassword: "", newPassword: "" };

export function PasswordForm({ email }: { email: string }) {
  const [passwords, setPasswords] = useState(blank);
  const { isPending, result, change } = useChange();

  function submit(event: React.SubmitEvent) {
    event.preventDefault();
    change(
      () => changePassword(passwords),
      "Your password was changed. Everywhere else, you were signed out.",
      () => setPasswords(blank),
    );
  }

  return (
    <form onSubmit={submit} className="flex flex-col items-start gap-4">
      <ChangeMessage result={result} />
      {/* Tells password managers whose password this is. */}
      <input type="email" autoComplete="username" readOnly hidden value={email} />
      <div className="flex w-full flex-col gap-4">
        <TextField
          label="Current password"
          type="password"
          autoComplete="current-password"
          required
          value={passwords.currentPassword}
          onChange={(event) => setPasswords({ ...passwords, currentPassword: event.target.value })}
        />
        <NewPasswordField
          label="New password"
          value={passwords.newPassword}
          onChange={(event) => setPasswords({ ...passwords, newPassword: event.target.value })}
        />
      </div>
      <Button type="submit" disabled={isPending}>
        {isPending ? "Saving…" : "Change password"}
      </Button>
    </form>
  );
}
