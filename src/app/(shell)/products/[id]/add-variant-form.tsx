"use client";

import { useChangeArea } from "@/app/change-area";
import { Button } from "@/components/button";
import { SelectField } from "@/components/select-field";
import { addMissing } from "./actions";

type AddVariantFormProps = {
  productId: string;
  /** The combinations without a Variant. */
  missing: { key: string; valueIds: string[]; name: string }[];
};

/** Adds a Variant that was removed. */
export function AddVariantForm({ productId, missing }: AddVariantFormProps) {
  const { isPending, change } = useChangeArea();

  function submit(event: React.SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    const key = new FormData(event.currentTarget).get("combination");
    const { valueIds, name } = missing.find((combination) => combination.key === key)!;
    change(() => addMissing(productId, valueIds), `${name} was added.`);
  }

  return (
    <form onSubmit={submit} className="flex flex-wrap items-end gap-3">
      <div className="min-w-0 flex-1 basis-56 sm:max-w-sm">
        <SelectField label="Combination without a Variant" name="combination">
          {missing.map(({ key, name }) => (
            <option key={key} value={key}>
              {name}
            </option>
          ))}
        </SelectField>
      </div>
      <Button type="submit" variant="secondary" disabled={isPending}>
        Add Variant
      </Button>
    </form>
  );
}
