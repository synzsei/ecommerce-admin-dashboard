import { SelectField } from "@/components/select-field";
import { TextAreaField } from "@/components/text-area-field";
import { TextField } from "@/components/text-field";
import type { Currency } from "@/operations/money";
import type { ProductInput } from "@/operations/products";

type ProductFieldsProps = {
  currency: Currency;
  categories: { id: string; name: string }[];
  /** What the fields start with, for a Product that exists. */
  saved?: ProductInput;
};

/** Everything that is filled in for a Product, new or not. */
export function ProductFields({ currency, categories, saved }: ProductFieldsProps) {
  return (
    <>
      <TextField label="Name" name="name" autoComplete="off" required defaultValue={saved?.name} />
      <TextAreaField
        label="Description"
        name="description"
        rows={5}
        defaultValue={saved?.description}
      />
      <div className="grid grid-cols-1 items-end gap-4 sm:grid-cols-2">
        <SelectField
          label="Category"
          name="categoryId"
          required
          defaultValue={saved?.categoryId ?? ""}
        >
          {!saved && <option value="">Choose a Category</option>}
          {categories.map(({ id, name }) => (
            <option key={id} value={id}>
              {name}
            </option>
          ))}
        </SelectField>
        <TextField label="SKU" name="sku" autoComplete="off" required defaultValue={saved?.sku} />
        <TextField
          label={`Price (${currency})`}
          name="price"
          inputMode="decimal"
          autoComplete="off"
          required
          defaultValue={saved?.price}
        />
        <TextField
          label={`"Compare at" price (${currency})`}
          name="compareAtPrice"
          inputMode="decimal"
          autoComplete="off"
          defaultValue={saved?.compareAtPrice}
        />
      </div>
      <p className="text-muted-foreground">
        The &quot;compare at&quot; price is a higher one to compare with, such as the price before a
        sale. Leave it empty if there is none.
      </p>
    </>
  );
}
