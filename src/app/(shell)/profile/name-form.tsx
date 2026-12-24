"use client";

import { useState } from "react";
import { useChange } from "@/app/use-change";
import { Button } from "@/components/button";
import { ChangeMessage } from "@/components/change-message";
import { TextField } from "@/components/text-field";
import { changeName } from "./actions";

export function NameForm({ saved }: { saved: string }) {
  const [name, setName] = useState(saved);
  const { isPending, result, change } = useChange();

  function submit(event: React.SubmitEvent) {
    event.preventDefault();
    change(() => changeName(name), "Your name was changed.");
  }

  return (
    <form onSubmit={submit} className="flex flex-1 flex-col items-start gap-4">
      <ChangeMessage result={result} />
      <div className="w-full">
        <TextField
          label="Your name"
          autoComplete="name"
          required
          value={name}
          onChange={(event) => setName(event.target.value)}
        />
      </div>
      <Button type="submit" disabled={isPending}>
        {isPending ? "Saving…" : "Save name"}
      </Button>
    </form>
  );
}
