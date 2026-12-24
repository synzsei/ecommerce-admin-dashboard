"use client";

import { useRef } from "react";
import { useChangeArea } from "@/app/change-area";
import { SelectionButtons } from "@/app/select-rows";
import { Button } from "@/components/button";
import { SelectField } from "@/components/select-field";
import { TextField } from "@/components/text-field";
import type { Currency } from "@/operations/money";
import { setPrices } from "./actions";

type VariantPricesFormProps = {
  /** Also given to the SelectRow of each Variant. */
  id: string;
  productId: string;
  currency: Currency;
};

/** Gives the Variants that are selected in the table the same price. */
export function VariantPricesForm({ id, productId, currency }: VariantPricesFormProps) {
  const { isPending, change } = useChangeArea();
  const formRef = useRef<HTMLFormElement>(null);

  function submit(event: React.SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const ids = form.getAll("id").map(String);
    const prices = { [String(form.get("which"))]: String(form.get("amount")) };
    change(
      () => setPrices(productId, ids, prices),
      ids.length === 1
        ? "Saved the price of 1 Variant."
        : `Saved the price of ${ids.length} Variants.`,
      () => formRef.current?.reset(),
    );
  }

  return (
    <form
      ref={formRef}
      id={id}
      aria-label="Selected Variants"
      onSubmit={submit}
      className="flex flex-wrap items-end gap-2"
    >
      <SelectField label="Which price" name="which">
        <option value="price">Price</option>
        <option value="compareAtPrice">&quot;Compare at&quot; price</option>
      </SelectField>
      <TextField
        label={`Amount (${currency})`}
        name="amount"
        inputMode="decimal"
        autoComplete="off"
      />
      <Button type="submit" variant="secondary" disabled={isPending}>
        Set for selected
      </Button>
      <SelectionButtons all="Select all" />
      <p className="w-full text-muted-foreground">
        Without an amount, a &quot;compare at&quot; price is removed.
      </p>
    </form>
  );
}
