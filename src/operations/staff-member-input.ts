import { z } from "zod";
import { PASSWORD_LENGTH } from "./password";

export const nameInput = z.string().trim().min(1, "Enter your name.");

/** In lowercase, as sign-in expects. */
export const emailInput = z
  .string()
  .trim()
  .toLowerCase()
  .pipe(z.email("Enter a valid email address."));

export const passwordInput = z
  .string()
  .min(PASSWORD_LENGTH.min, `Use at least ${PASSWORD_LENGTH.min} characters.`)
  .max(PASSWORD_LENGTH.max, `Use at most ${PASSWORD_LENGTH.max} characters.`);
