"use client";

import { useState } from "react";
import { useChange } from "@/app/use-change";
import { Button } from "@/components/button";
import { ChangeMessage } from "@/components/change-message";
import { TextField } from "@/components/text-field";
import { create } from "./actions";

export function CreateForm() {
  const [name, setName] = useState("");
  const { isPending, result, change } = useChange();

  function submit(event: React.SubmitEvent) {
    event.preventDefault();
    change(
      () => create(name),
      `${name.trim()} was created.`,
      // Unless the next one was already being typed meanwhile.
      () => setName((current) => (current === name ? "" : current)),
    );
  }

  return (
    <form onSubmit={submit} className="flex flex-col gap-4">
      <ChangeMessage result={result} />
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end">
        <div className="min-w-0 flex-1">
          <TextField
            label="Name"
            autoComplete="off"
            required
            value={name}
            onChange={(event) => setName(event.target.value)}
          />
        </div>
        <Button type="submit" disabled={isPending}>
          {isPending ? "Creating…" : "Create Category"}
        </Button>
      </div>
    </form>
  );
}
