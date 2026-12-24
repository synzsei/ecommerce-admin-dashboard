"use client";

import { useState } from "react";
import { StatusDot } from "./status-dot";

type Saving = "not started" | "under way" | "done" | "failed";

/** For a form that saves by calling the function. It is submitted with `submit`. */
export function useSaving(save: () => Promise<void>) {
  const [saving, setSaving] = useState<Saving>("not started");

  async function submit(event: React.SubmitEvent) {
    event.preventDefault();
    setSaving("under way");
    try {
      await save();
      setSaving("done");
    } catch {
      setSaving("failed");
    }
  }

  return { saving, submit, startOver: () => setSaving("not started") };
}

type SaveOutcomeProps = {
  saving: Saving;
  /** Whether anything was chosen that is not saved, also while something else is being saved. */
  hasUnsaved: boolean;
  /** What to say once it is saved, and when that failed. */
  done: string;
  failed: string;
};

/** Says next to a Save button how things stand, also to screen readers. */
export function SaveOutcome({ saving, hasUnsaved, done, failed }: SaveOutcomeProps) {
  return (
    <>
      <p role="status" className="flex items-center gap-2">
        {saving === "under way" && "Saving…"}
        {saving === "done" && !hasUnsaved && (
          <>
            <StatusDot tone="success" />
            {done}
          </>
        )}
        {(saving === "not started" || saving === "done") && hasUnsaved && (
          <>
            <StatusDot tone="warning" />
            Not saved yet
          </>
        )}
      </p>
      <p role="alert" className="rounded-control bg-error-soft px-5 py-2.5 text-error empty:hidden">
        {saving === "failed" && failed}
      </p>
    </>
  );
}
