"use client";

import { useChange } from "@/app/use-change";
import { Button } from "@/components/button";
import { ChangeMessage } from "@/components/change-message";
import type { StoreSettingsInput } from "@/operations/store-settings";
import { changeStoreSettings } from "./actions";

type SettingsFormProps = {
  /** What it changes, as in "Save currency and time zone". */
  what: string;
  /** What each field starts with, by its name. When this changes, the fields start over from it. */
  saved: StoreSettingsInput;
  /** A field for each of them. */
  children: React.ReactNode;
};

/**
 * Saves some of the Store Settings together. Only what was edited is sent, because the rest may be
 * out of date, and would undo what someone else has just changed. After a refusal, everything stays
 * as it was typed.
 */
export function SettingsForm({ what, saved, children }: SettingsFormProps) {
  const { isPending, result, change } = useChange();

  function submit(event: React.SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const names = Object.keys(saved) as (keyof StoreSettingsInput)[];
    const edited = names
      .map((name) => [name, String(form.get(name))])
      .filter(([name, value]) => value !== saved[name as keyof StoreSettingsInput]);
    change(() => changeStoreSettings(Object.fromEntries(edited)), `Saved the ${what}.`);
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
