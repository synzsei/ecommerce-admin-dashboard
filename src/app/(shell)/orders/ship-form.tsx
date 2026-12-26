"use client";

import { useRef } from "react";
import { useChangeArea } from "@/app/change-area";
import type { Outcome } from "@/app/outcome";
import { SelectionButtons, selectRows } from "@/app/select-rows";
import { Button } from "@/components/button";
import { shipSelected } from "./actions";

type ShipFormProps = {
  /** Also given to the SelectRow of each Order. */
  id: string;
};

const describeShipped = (count: number) =>
  count === 1 ? "1 Order is now Shipped." : `${count} Orders are now Shipped.`;

/** Marks the Orders that are selected in the table shipped. */
export function ShipForm({ id }: ShipFormProps) {
  const { isPending, change } = useChangeArea();
  const formRef = useRef<HTMLFormElement>(null);

  async function ship(numbers: number[]): Promise<Outcome> {
    const { shipped = [], refused = [], ...outcome } = await shipSelected(numbers);
    if (shipped.length > 0) selectRows(formRef.current, false);
    if (refused.length === 0) return outcome;
    const done = shipped.length > 0 ? [describeShipped(shipped.length)] : [];
    return { problem: [...done, ...refused].join(" ") };
  }

  function submit(event: React.SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    const numbers = new FormData(event.currentTarget).getAll("id").map(Number);
    change(() => ship(numbers), describeShipped(numbers.length));
  }

  return (
    <form
      ref={formRef}
      id={id}
      aria-label="Selected Orders"
      onSubmit={submit}
      className="flex flex-wrap gap-2"
    >
      <Button type="submit" variant="secondary" disabled={isPending}>
        Mark selected Shipped
      </Button>
      <SelectionButtons all="Select all on this page" />
    </form>
  );
}
