"use client";

import { useState } from "react";
import { Button } from "@/components/button";
import { ChangeMessage } from "@/components/change-message";
import type { Outcome } from "./outcome";
import { useChange } from "./use-change";

type EditFormProps<Values extends Record<string, string>> = {
  /** What it changes, as in "Save currency and time zone". */
  what: string;
  /**
   * What each field starts with, by its name. When one of these changes, the fields start over from
   * them. When a field only comes or goes, the others keep what was typed.
   */
  saved: Values;
  /** The Server Action that saves what was edited. */
  onSave: (edited: Partial<NoInfer<Values>>) => Promise<Outcome>;
  /** For what else is to happen once it is saved, such as closing the dialog around it. */
  onDone?: () => void;
  /** Goes next to the Save button, such as one that closes the dialog around it. */
  otherButton?: React.ReactNode;
  /** A field for each of them. */
  children: React.ReactNode;
};

/**
 * Saves several fields together. Only what was edited is sent, because the rest may be out of date,
 * and would undo what someone else has just changed. After a refusal, everything stays as it was
 * typed.
 */
export function EditForm<Values extends Record<string, string>>({
  what,
  saved,
  onSave,
  onDone,
  otherButton,
  children,
}: EditFormProps<Values>) {
  const { isPending, result, change } = useChange();
  const timesChanged = useTimesChanged(saved);

  function submit(event: React.SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const edited = Object.keys(saved)
      .map((name) => [name, String(form.get(name))])
      .filter(([name, value]) => value !== saved[name!]);
    change(() => onSave(Object.fromEntries(edited)), `Saved the ${what}.`, onDone);
  }

  return (
    <form onSubmit={submit} className="flex flex-1 flex-col items-start gap-4">
      <ChangeMessage result={result} />
      <div key={timesChanged} className="flex w-full flex-col gap-4">
        {children}
      </div>
      <div className="flex flex-wrap gap-2">
        <Button type="submit" disabled={isPending}>
          {isPending ? "Saving…" : `Save ${what}`}
        </Button>
        {otherButton}
      </div>
    </form>
  );
}

/** Counts how often a value has changed, leaving out those that were added or taken away. */
function useTimesChanged(values: Record<string, string>) {
  const [last, setLast] = useState({ values, times: 0 });
  if (values === last.values) return last.times;
  const hasChanged = Object.entries(values).some(
    ([name, value]) => name in last.values && value !== last.values[name],
  );
  const times = last.times + (hasChanged ? 1 : 0);
  setLast({ values, times });
  return times;
}
