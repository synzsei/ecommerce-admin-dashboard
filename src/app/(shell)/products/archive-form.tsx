"use client";

import { useRef } from "react";
import { useChangeArea } from "@/app/change-area";
import { Button } from "@/components/button";
import { Checkbox } from "@/components/checkbox";
import { archive } from "./actions";

const formId = "archive-products";

/** Goes in the row of a Product, and belongs to the ArchiveForm wherever that is on the page. */
export function SelectProduct({ id, name }: { id: string; name: string }) {
  return (
    <Checkbox
      form={formId}
      name="id"
      value={id}
      label={`Select ${name}`}
      onKeyDown={(event) => {
        // Would submit the form, which is out of sight and changes something.
        if (event.key === "Enter") event.preventDefault();
      }}
    />
  );
}

/** Archives the Products that are selected in the table. */
export function ArchiveForm() {
  const { isPending, change } = useChangeArea();
  const formRef = useRef<HTMLFormElement>(null);

  function submit(event: React.SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    const ids = new FormData(event.currentTarget).getAll("id").map(String);
    change(
      () => archive(ids),
      // Also true of those that already were.
      ids.length === 1 ? "1 Product is now Archived." : `${ids.length} Products are now Archived.`,
      () => formRef.current?.reset(),
    );
  }

  function selectAll() {
    for (const element of formRef.current?.elements ?? []) {
      if (element instanceof HTMLInputElement) element.checked = true;
    }
  }

  return (
    <form
      ref={formRef}
      id={formId}
      aria-label="Selected Products"
      onSubmit={submit}
      className="flex flex-wrap gap-2"
    >
      <Button type="submit" variant="secondary" disabled={isPending}>
        Archive selected
      </Button>
      <Button variant="secondary" onClick={selectAll}>
        Select all on this page
      </Button>
      <Button type="reset" variant="secondary">
        Select none
      </Button>
    </form>
  );
}
