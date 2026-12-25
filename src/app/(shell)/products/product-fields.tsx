import { SelectField } from "@/components/select-field";
import { TextAreaField } from "@/components/text-area-field";
import { TextField } from "@/components/text-field";
import type { Currency } from "@/operations/money";
import type { ProductInput } from "@/operations/products";
import type { VariantInput } from "@/operations/variants";

type SkuAndPrices = Omit<VariantInput, "imageId">;

type VariantFieldsProps = {
  currency: Currency;
  /** What the fields start with, for what exists. */
  saved?: SkuAndPrices;
};

/** What a Product without Options has itself, and otherwise each of its Variants. */
export function VariantFields({ currency, saved }: VariantFieldsProps) {
  return (
    <>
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
    </>
  );
}

type ProductFieldsProps = {
  currency: Currency;
  categories: { id: string; name: string }[];
  /** What the fields start with, for a Product that exists. */
  saved?: Omit<ProductInput, keyof SkuAndPrices>;
  savedVariant?: SkuAndPrices;
  /** Leaves out the SKU and prices, because each Variant has its own. */
  hasOptions?: boolean;
};

/** Everything that is filled in for a Product, new or not. */
export function ProductFields({
  currency,
  categories,
  saved,
  savedVariant,
  hasOptions = false,
}: ProductFieldsProps) {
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
        {!hasOptions && <VariantFields currency={currency} saved={savedVariant} />}
      </div>
      {!hasOptions && (
        <p className="text-muted-foreground">
          The &quot;compare at&quot; price is a higher one to compare with, such as the price before
          a sale. Leave it empty if there is none.
        </p>
      )}
    </>
  );
}
