"use client";

import { useState } from "react";
import { useChange } from "@/app/use-change";
import { Button } from "@/components/button";
import { ChangeMessage } from "@/components/change-message";
import { TextField } from "@/components/text-field";
import { RESET_LINK_MINUTES } from "@/operations/password";
import { requestReset } from "./actions";

export function RequestForm() {
  const [email, setEmail] = useState("");
  const { isPending, result, change } = useChange();

  function submit(event: React.SubmitEvent) {
    event.preventDefault();
    change(
      () => requestReset(email),
      `If ${email} belongs to a Staff Member, a link is on its way there. It works once, for ${RESET_LINK_MINUTES} minutes.`,
    );
  }

  return (
    <form onSubmit={submit} className="flex flex-col gap-4">
      <ChangeMessage result={result} />
      <TextField
        label="Email"
        type="email"
        autoComplete="username"
        required
        value={email}
        onChange={(event) => setEmail(event.target.value)}
      />
      <Button type="submit" disabled={isPending}>
        {isPending ? "Sending…" : "Send me a link"}
      </Button>
    </form>
  );
}
