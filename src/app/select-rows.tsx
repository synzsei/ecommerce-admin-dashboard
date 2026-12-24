"use client";

import { Button } from "@/components/button";
import { Checkbox } from "@/components/checkbox";

type SelectRowProps = {
  /** The id of the form that does something to the selected rows, wherever it is on the page. */
  formId: string;
  id: string;
  name: string;
};

/** Goes in a row of a table. The form gets the ids of the selected ones as "id". */
export function SelectRow({ formId, id, name }: SelectRowProps) {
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

/** Selects or clears every row that belongs to the form. */
export function selectRows(form: HTMLFormElement | null, isSelected: boolean) {
  for (const element of form?.elements ?? []) {
    if (element instanceof HTMLInputElement && element.type === "checkbox") {
      element.checked = isSelected;
    }
  }
}

/** Buttons that go inside the form. */
export function SelectionButtons({ all }: { all: string }) {
  return (
    <>
      <Button variant="secondary" onClick={(event) => selectRows(event.currentTarget.form, true)}>
        {all}
      </Button>
      <Button variant="secondary" onClick={(event) => selectRows(event.currentTarget.form, false)}>
        Select none
      </Button>
    </>
  );
}
