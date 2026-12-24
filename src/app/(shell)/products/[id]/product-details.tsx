import { formatMoney, type Currency } from "@/operations/money";
import type { Product } from "@/operations/products";

/** Everything about a Product, for whoever may not change it. */
export function ProductDetails({ product, currency }: { product: Product; currency: Currency }) {
  const { description, category, options, variants } = product;
  const { sku, price, compareAtPrice } = variants[0]!;
  const details = [
    { term: "Description", value: description || "None yet" },
    { term: "Category", value: category },
    // Otherwise, each of its Variants has its own.
    ...(options.length > 0
      ? []
      : [
          { term: "SKU", value: sku },
          { term: "Price", value: formatMoney(price, currency) },
        ]),
    ...(options.length > 0 || compareAtPrice === null
      ? []
      : [{ term: '"Compare at" price', value: formatMoney(compareAtPrice, currency) }]),
  ];

  return (
    <dl className="flex flex-col gap-4">
      {details.map(({ term, value }) => (
        <div key={term}>
          <dt className="text-muted-foreground">{term}</dt>
          <dd className="font-medium whitespace-pre-line wrap-anywhere">{value}</dd>
        </div>
      ))}
    </dl>
  );
}
