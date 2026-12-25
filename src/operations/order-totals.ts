/*
 * What an Order comes to. Nothing here needs the database, so that the page on which an Order is put
 * together shows the same amounts as are then saved.
 */

type OrderParts = {
  lines: { price: number; quantity: number }[];
  /** In thousandths of a percent, as in the Store Settings. */
  taxRate: number;
  shippingFee: number;
};

/** What an amount is taxed with, to the nearest cent. Half a cent counts as a whole one. */
function taxOn(cents: number, taxRate: number) {
  // The product can be too large for a number to hold exactly.
  const parts = BigInt(cents) * BigInt(taxRate);
  return Number((parts + 50_000n) / 100_000n);
}

/** Every amount in whole cents. The tax is on the goods together, and not on the shipping fee. */
export function addUpOrder({ lines, taxRate, shippingFee }: OrderParts) {
  const goods = lines.reduce((sum, { price, quantity }) => sum + price * quantity, 0);
  const tax = taxOn(goods, taxRate);
  return { goods, tax, shippingFee, total: goods + tax + shippingFee };
}

export type OrderTotals = ReturnType<typeof addUpOrder>;

/** Such as "#1001". */
export const formatOrderNumber = (number: number) => `#${number}`;

/** A tax rate as it is typed, such as "8.25". */
export const writeTaxRate = (taxRate: number) => String(taxRate / 1000);
