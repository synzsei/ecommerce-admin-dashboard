"use client";

import { useState } from "react";
import { useChange } from "@/app/use-change";
import { Button } from "@/components/button";
import { ChangeMessage } from "@/components/change-message";
import { SelectField } from "@/components/select-field";
import { TextField } from "@/components/text-field";
import type { MovementInput } from "@/operations/inventory";
import { movementReasonNames } from "@/operations/movement-reasons";
import { formatCount } from "@/operations/quantity";
import { record } from "./actions";

/** What can have happened, in the words of the form. */
const kinds = {
  restock: {
    label: movementReasonNames.restock,
    amount: "How many came in",
    explanation: "Adds what was delivered.",
    done: (name: string) => `Recorded the restock of ${name}.`,
  },
  damage: {
    label: movementReasonNames.damage,
    amount: "How many were damaged",
    explanation: "Takes away what can no longer be sold.",
    done: (name: string) => `Recorded the damage to ${name}.`,
  },
  correction: {
    label: movementReasonNames.correction,
    amount: "Difference",
    explanation: "Adds or takes away, such as 3 or -2.",
    done: (name: string) => `Recorded the correction of ${name}.`,
  },
  stocktake: {
    label: "Stocktake",
    amount: "Counted total",
    explanation: "Records the difference from the current stock as a correction.",
    done: (name: string) => `The stock of ${name} is now as counted.`,
  },
};
type Kind = keyof typeof kinds;

export type CountedVariant = {
  id: string;
  name: string;
  /** How many there are as far as the page knows. */
  stock: number;
};

type MovementFormProps = {
  variant: CountedVariant;
  /** For what else is to happen once it is recorded. It is given what to say about it. */
  onDone?: (done: string) => void;
  /** Goes next to the button that records, such as one that closes the dialog around it. */
  otherButton?: React.ReactNode;
};

/** Records a Stock Movement of a Variant. */
export function MovementForm({ variant, onDone, otherButton }: MovementFormProps) {
  const { id, name, stock } = variant;
  const [kind, setKind] = useState<Kind>("restock");
  const [amount, setAmount] = useState("");
  const { isPending, result, change } = useChange();
  const words = kinds[kind];

  function submit(event: React.SubmitEvent) {
    event.preventDefault();
    const movement: MovementInput =
      kind === "stocktake" ? { kind, counted: amount, from: stock } : { kind, quantity: amount };
    const done = words.done(name);
    change(
      () => record(id, movement),
      done,
      () => {
        setAmount("");
        onDone?.(done);
      },
    );
  }

  return (
    <form onSubmit={submit} className="flex flex-col gap-4">
      <ChangeMessage result={result} />
      <p>
        There are <span className="font-medium tabular-nums">{formatCount(stock)}</span> now.
      </p>
      <SelectField
        label="What happened"
        value={kind}
        onChange={(event) => setKind(event.target.value as Kind)}
      >
        {Object.entries(kinds).map(([value, { label }]) => (
          <option key={value} value={value}>
            {label}
          </option>
        ))}
      </SelectField>
      <TextField
        label={words.amount}
        // The keypad of a phone may have no minus sign.
        inputMode={kind === "correction" ? "text" : "numeric"}
        autoComplete="off"
        required
        value={amount}
        onChange={(event) => setAmount(event.target.value)}
      />
      <p className="text-muted-foreground">{words.explanation}</p>
      <div className="flex flex-wrap gap-2">
        <Button type="submit" disabled={isPending}>
          {isPending ? "Recording…" : "Record"}
        </Button>
        {otherButton}
      </div>
    </form>
  );
}
