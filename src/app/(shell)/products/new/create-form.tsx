"use client";

import { useRouter } from "next/navigation";
import { useChange } from "@/app/use-change";
import { Button } from "@/components/button";
import { ChangeMessage } from "@/components/change-message";
import type { ProductInput } from "@/operations/products";
import { create } from "../actions";

/** Creates a Product from the fields inside it, and opens its page. */
export function CreateForm({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const { isPending, result, change } = useChange();

  function submit(event: React.SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    const input = Object.fromEntries(new FormData(event.currentTarget)) as ProductInput;
    let id: string | undefined;
    change(
      async () => {
        const outcome = await create(input);
        id = outcome.id;
        return outcome;
      },
      `${input.name.trim()} was created.`,
      () => router.push(`/products/${id}`),
    );
  }

  return (
    <form onSubmit={submit} className="flex flex-col items-start gap-4">
      <ChangeMessage result={result} />
      <div className="flex w-full flex-col gap-4">{children}</div>
      <Button type="submit" disabled={isPending}>
        {isPending ? "Creating…" : "Create as a Draft"}
      </Button>
    </form>
  );
}
