"use client";

import { useRouter } from "next/navigation";
import { Button } from "@/components/button";
import { ChangeMessage } from "@/components/change-message";
import type { Outcome } from "./outcome";
import { useChange } from "./use-change";

type CreateFormProps<Input extends { name: string }> = {
  /** The Server Action that creates it from the fields, and returns its id. */
  onCreate: (input: Input) => Promise<Outcome & { id?: string }>;
  /** The page of what was created is at its id below this one, such as "/products". */
  path: string;
  /** What the button says. */
  label: string;
  /** A field for each part of the input. */
  children: React.ReactNode;
};

/** Creates something from the fields inside it, and opens its page. */
export function CreateForm<Input extends { name: string }>({
  onCreate,
  path,
  label,
  children,
}: CreateFormProps<Input>) {
  const router = useRouter();
  const { isPending, result, change } = useChange();

  function submit(event: React.SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    const input = Object.fromEntries(new FormData(event.currentTarget)) as Input;
    let id: string | undefined;
    change(
      async () => {
        const outcome = await onCreate(input);
        id = outcome.id;
        return outcome;
      },
      `${input.name.trim()} was created.`,
      () => router.push(`${path}/${id}`),
    );
  }

  return (
    <form onSubmit={submit} className="flex flex-col items-start gap-4">
      <ChangeMessage result={result} />
      <div className="flex w-full flex-col gap-4">{children}</div>
      <Button type="submit" disabled={isPending}>
        {isPending ? "Creating…" : label}
      </Button>
    </form>
  );
}
