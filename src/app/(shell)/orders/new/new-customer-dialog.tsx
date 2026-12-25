"use client";

import { useState } from "react";
import { useChange } from "@/app/use-change";
import { Button } from "@/components/button";
import { ChangeMessage } from "@/components/change-message";
import { Dialog, DialogClose } from "@/components/dialog";
import type { CustomerInput } from "@/operations/customers";
import { CustomerFields } from "../../customers/customer-fields";
import { addCustomer, type AddCustomerOutcome } from "../actions";

/** Creates a Customer without leaving the Order. If there is one already, it offers them instead. */
export function NewCustomerDialog({ onChosen }: { onChosen: (id: string) => void }) {
  const [isOpen, setIsOpen] = useState(false);

  function choose(id: string) {
    setIsOpen(false);
    onChosen(id);
  }

  return (
    <Dialog
      title="New Customer"
      trigger={<Button variant="secondary">Create a new Customer</Button>}
      isOpen={isOpen}
      onOpenChange={setIsOpen}
    >
      <NewCustomerForm onChosen={choose} />
    </Dialog>
  );
}

function NewCustomerForm({ onChosen }: { onChosen: (id: string) => void }) {
  const { isPending, result, change } = useChange();
  const [holder, setHolder] = useState<AddCustomerOutcome["holder"]>();

  function submit(event: React.SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    const input = Object.fromEntries(new FormData(event.currentTarget)) as CustomerInput;
    let id: string | undefined;
    change(
      async () => {
        const outcome = await addCustomer(input);
        id = outcome.id;
        setHolder(outcome.holder);
        return outcome;
      },
      `${input.name.trim()} was created.`,
      () => onChosen(id!),
    );
  }

  return (
    <form onSubmit={submit} className="flex flex-col items-start gap-4">
      <ChangeMessage result={result} />
      {holder && (
        <Button variant="secondary" onClick={() => onChosen(holder.id)}>
          Choose {holder.name}
        </Button>
      )}
      <div className="flex w-full flex-col gap-4">
        <CustomerFields />
      </div>
      <div className="flex flex-wrap gap-2">
        <Button type="submit" disabled={isPending}>
          {isPending ? "Creating…" : "Create Customer"}
        </Button>
        <DialogClose>
          <Button variant="secondary">Cancel</Button>
        </DialogClose>
      </div>
    </form>
  );
}
