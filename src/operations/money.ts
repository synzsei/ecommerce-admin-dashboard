import { decimalInput } from "./decimal-input";

/**
 * What the Store may trade in. Amounts are whole cents, so only currencies whose prices are written
 * with a hundredth part belong here: not the yen or the forint, which are written without one, nor
 * the Kuwaiti dinar, which has 1000 parts.
 */
export const currencies = [
  "AED",
  "ARS",
  "AUD",
  "BDT",
  "BRL",
  "CAD",
  "CHF",
  "CNY",
  "CRC",
  "CZK",
  "DKK",
  "DOP",
  "EGP",
  "EUR",
  "GBP",
  "GEL",
  "GHS",
  "GTQ",
  "HKD",
  "ILS",
  "INR",
  "JMD",
  "KES",
  "KZT",
  "LKR",
  "MAD",
  "MUR",
  "MXN",
  "MYR",
  "NGN",
  "NOK",
  "NZD",
  "PEN",
  "PHP",
  "PLN",
  "QAR",
  "RON",
  "RSD",
  "SAR",
  "SEK",
  "SGD",
  "THB",
  "TRY",
  "TWD",
  "UAH",
  "USD",
  "UYU",
  "ZAR",
] as const;
export type Currency = (typeof currencies)[number];

/** Such as "US Dollar" of "USD". */
export const currencyNames = new Intl.DisplayNames("en", { type: "currency" });

/** The most that an amount someone types can be, and that the goods in an Order can be worth. */
export const MAX_CENTS = 999_999_999_99;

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

/** Such as "$10.00 – $15.00", or only "$10.00" if both are the same. */
export const formatPriceRange = (lowest: number, highest: number, currency: Currency) =>
  [...new Set([lowest, highest])].map((price) => formatMoney(price, currency)).join(" – ");
