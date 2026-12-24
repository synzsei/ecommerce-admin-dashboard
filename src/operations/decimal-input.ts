import { z } from "zod";

/**
 * A number of 0 or more as someone types it, such as "12.50", read as a whole number of its
 * smallest parts: with 2 decimals, 1250. It never passes through a fraction, which could be off by
 * a hair. Anything else gets the message, also commas, because "5,00" could mean 5 or 500.
 */
export function decimalInput({ decimals, max, message }: DecimalRule) {
  const pattern = new RegExp(String.raw`^\d{1,15}${decimals ? `(\\.\\d{1,${decimals}})?` : ""}$`);
  return z
    .string()
    .trim()
    .regex(pattern, message)
    .transform((text) => {
      const [whole = "", part = ""] = text.split(".");
      return Number(whole + part.padEnd(decimals, "0"));
    })
    .refine((value) => value <= max, message);
}

type DecimalRule = {
  decimals: number;
  /** The most it may be, in its smallest parts. */
  max: number;
  message: string;
};
