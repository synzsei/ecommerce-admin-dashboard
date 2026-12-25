import { ChangeArea } from "@/app/change-area";
import { SelectRow } from "@/app/select-rows";
import { Table } from "@/components/data-table";
import { ProductImage } from "@/components/product-image";
import { StatusDot } from "@/components/status-dot";
import type { VariantStock } from "@/operations/inventory";
import { combinationKey, findMissing, nameCombination } from "@/operations/combinations";
import { formatMoney, type Currency } from "@/operations/money";
import type { Product } from "@/operations/products";
import { StockLink } from "../../inventory/stock-link";
import { AddVariantForm } from "./add-variant-form";
import { VariantActions } from "./variant-actions";
import { VariantPricesForm } from "./variant-prices-form";
import { writeVariant } from "./write-variant";

const pricesFormId = "variant-prices";

type VariantTableProps = {
  product: Product;
  currency: Currency;
  canChange: boolean;
  /** That of each Variant, for whoever may see it. */
  stock?: VariantStock[];
};

/** The Variants of a Product with Options, and what can be done to them. */
export function VariantTable({ product, currency, canChange, stock }: VariantTableProps) {
  const { id: productId, options, images, variants } = product;
  const missing = findMissing(options, variants).map((valueIds) => ({
    key: combinationKey(valueIds),
    valueIds,
    name: nameCombination(options, valueIds),
  }));

  return (
    <ChangeArea>
      {canChange && (
        <VariantPricesForm id={pricesFormId} productId={productId} currency={currency} />
      )}
      <Table
        label="Variants"
        isWide={Boolean(stock)}
        rows={variants}
        columns={[
          {
            header: options.map(({ name }) => name).join(", "),
            cell: ({ id, name, image }) => (
              <span className="flex items-center gap-3">
                {canChange && <SelectRow formId={pricesFormId} id={id} name={name} />}
                <ProductImage src={image?.url} description={image?.description} />
                <span className="as-table:min-w-24">{name}</span>
              </span>
            ),
          },
          { header: "SKU", cell: ({ sku }) => sku },
          {
            header: "Price",
            kind: "number",
            cell: ({ price }) => formatMoney(price, currency),
          },
          {
            header: '"Compare at" price',
            kind: "number",
            cell: ({ compareAtPrice }) =>
              compareAtPrice === null ? "None" : formatMoney(compareAtPrice, currency),
          },
          ...(stock
            ? [
                {
                  header: "Stock",
                  kind: "number" as const,
                  cell: ({ id, name }: Product["variants"][number]) => (
                    <StockLink variant={stock.find((found) => found.id === id)} name={name} />
                  ),
                },
              ]
            : []),
          {
            header: "On sale",
            cell: ({ isOnSale }) => (
              <span className="inline-flex items-center gap-2 whitespace-nowrap">
                <StatusDot tone={isOnSale ? "success" : "neutral"} />
                {isOnSale ? "Yes" : "No"}
              </span>
            ),
          },
          ...(canChange
            ? [
                {
                  header: "Actions",
                  kind: "actions" as const,
                  cell: (variant: Product["variants"][number]) => (
                    <VariantActions
                      productId={productId}
                      variant={variant}
                      saved={writeVariant(variant)}
                      images={images}
                      currency={currency}
                    />
                  ),
                },
              ]
            : []),
        ]}
      />
      {canChange && missing.length > 0 && (
        <AddVariantForm productId={productId} missing={missing} />
      )}
    </ChangeArea>
  );
}
