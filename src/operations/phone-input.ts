import { z } from "zod";

/** Loose, because people write them in many ways, such as "030/123456" or with an extension. */
export const phoneInput = z
  .string()
  .regex(/(\d\D*){3}/, "Enter a phone number with at least 3 digits.");
