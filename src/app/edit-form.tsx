"use client";

import { Button } from "@/components/button";
import { ChangeMessage } from "@/components/change-message";
import type { Outcome } from "./outcome";
import { useChange } from "./use-change";

type EditFormProps<Values extends Record<string, string>> = {
  /** What it changes, as in "Save currency and time zone". */
  what: string;
  /** What each field starts with, by its name. When this changes, the fields start over from it. */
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
      <div key={JSON.stringify(saved)} className="flex w-full flex-col gap-4">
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
