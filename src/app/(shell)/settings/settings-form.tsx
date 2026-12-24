"use client";

import { useChange } from "@/app/use-change";
import { Button } from "@/components/button";
import { ChangeMessage } from "@/components/change-message";
import { changeStoreSettings } from "./actions";

type SettingsFormProps = {
  /** What it changes, as in "Save sales rules". */
  what: string;
  /** What is saved now. When it changes, the fields start over from it. */
  saved: unknown[];
  /** Fields named after the settings they change. */
  children: React.ReactNode;
};

/** Saves some of the Store Settings together. After a refusal, everything stays as it was typed. */
export function SettingsForm({ what, saved, children }: SettingsFormProps) {
  const { isPending, result, change } = useChange();

  function submit(event: React.SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    change(() => changeStoreSettings(form), `Saved the ${what}.`);
  }

  return (
    <form onSubmit={submit} className="flex flex-1 flex-col items-start gap-4">
      <ChangeMessage result={result} />
      <div key={JSON.stringify(saved)} className="flex w-full flex-col gap-4">
        {children}
      </div>
      <Button type="submit" disabled={isPending}>
        {isPending ? "Saving…" : `Save ${what}`}
      </Button>
    </form>
  );
}
