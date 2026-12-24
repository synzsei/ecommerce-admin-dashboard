"use client";

import { useRef } from "react";
import { useChangeArea } from "@/app/change-area";
import { SelectionButtons, selectRows } from "@/app/select-rows";
import { Button } from "@/components/button";
import { archive } from "./actions";

type ArchiveFormProps = {
  /** Also given to the SelectRow of each Product. */
  id: string;
};

/** Archives the Products that are selected in the table. */
export function ArchiveForm({ id }: ArchiveFormProps) {
  const { isPending, change } = useChangeArea();
  const formRef = useRef<HTMLFormElement>(null);

  function submit(event: React.SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    const ids = new FormData(event.currentTarget).getAll("id").map(String);
    change(
      () => archive(ids),
      // Also true of those that already were.
      ids.length === 1 ? "1 Product is now Archived." : `${ids.length} Products are now Archived.`,
      () => selectRows(formRef.current, false),
    );
  }

  return (
    <form
      ref={formRef}
      id={id}
      aria-label="Selected Products"
      onSubmit={submit}
      className="flex flex-wrap gap-2"
    >
      <Button type="submit" variant="secondary" disabled={isPending}>
        Archive selected
      </Button>
      <SelectionButtons all="Select all on this page" />
    </form>
  );
}
