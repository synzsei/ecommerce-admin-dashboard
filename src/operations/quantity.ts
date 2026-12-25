import { decimalInput } from "./decimal-input";

/** A number of things, such as "1,250". */
export const formatCount = (count: number) => count.toLocaleString("en-US");

/** How much a number of things changed by, such as "+3" or "-1,250". */
export const formatDifference = (difference: number) =>
  difference.toLocaleString("en-US", { signDisplay: "exceptZero" });

export const MAX_QUANTITY = 1_000_000;

const quantityMessage = "Enter a quantity that is a whole number from 1 to 1000000.";

/** Of one Variant, whether it comes in or is ordered. */
export const quantityInput = decimalInput({
  decimals: 0,
  max: MAX_QUANTITY,
  message: quantityMessage,
}).refine((quantity) => quantity > 0, quantityMessage);
