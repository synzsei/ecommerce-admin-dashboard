import { decimalInput } from "./decimal-input";

/**
 * What the Store may trade in. Amounts are whole cents, so only currencies with a hundredth part
 * belong here: not the yen, which has no smaller part, nor the Kuwaiti dinar, which has 1000.
 */
export const currencies = [
  "AED",
  "AUD",
  "BRL",
  "CAD",
  "CHF",
  "CNY",
  "CZK",
  "DKK",
  "EUR",
  "GBP",
  "HKD",
  "ILS",
  "INR",
  "MXN",
  "MYR",
  "NOK",
  "NZD",
  "PHP",
  "PLN",
  "RON",
  "SAR",
  "SEK",
  "SGD",
  "THB",
  "TRY",
  "TWD",
  "USD",
  "ZAR",
] as const;
export type Currency = (typeof currencies)[number];

/** Such as "US Dollar" of "USD". */
export const currencyNames = new Intl.DisplayNames("en", { type: "currency" });

const MAX_CENTS = 999_999_999_99;

/** An amount as someone types it, read as whole cents. The name says what to enter. */
export const amountInput = (name: string) =>
  decimalInput({
    decimals: 2,
    max: MAX_CENTS,
    message: `Enter ${name} of 0 or more, such as 1250.00, without a currency sign or commas.`,
  });

/** An amount as amountInput reads it, such as "1250.00", for a form to start with. */
export const writeAmount = (cents: number) => (cents / 100).toFixed(2);

/** Such as "$1,250.00". */
export function formatMoney(cents: number, currency: Currency) {
  return new Intl.NumberFormat("en-US", { style: "currency", currency }).format(cents / 100);
}
