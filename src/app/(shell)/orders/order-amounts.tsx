import { formatMoney, type Currency } from "@/operations/money";
import type { OrderTotals } from "@/operations/order-totals";
import { writeTaxRate } from "@/operations/tax-rate";

type OrderAmountsProps = { amounts: OrderTotals; taxRate: number; currency: Currency };

/** How an Order adds up. */
export function OrderAmounts({ amounts, taxRate, currency }: OrderAmountsProps) {
  const rows = [
    { term: "Goods", cents: amounts.goods },
    { term: `Tax (${writeTaxRate(taxRate)}%)`, cents: amounts.tax },
    { term: "Shipping", cents: amounts.shippingFee },
  ];
  return (
    <dl className="flex flex-col gap-2 tabular-nums">
      {rows.map(({ term, cents }) => (
        <div key={term} className="flex flex-wrap justify-between gap-x-4">
          <dt>{term}</dt>
          <dd>{formatMoney(cents, currency)}</dd>
        </div>
      ))}
      <div className="flex flex-wrap items-baseline justify-between gap-x-4 border-t border-border pt-3">
        <dt className="font-medium">Total</dt>
        <dd className="font-display text-3xl wrap-anywhere">
          {formatMoney(amounts.total, currency)}
        </dd>
      </div>
    </dl>
  );
}
