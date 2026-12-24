import { z } from "zod";

/** Text on one line, so that two that look the same on a page are the same. */
export const tidyText = z
  .string()
  .normalize()
  .transform((text) => text.trim().replace(/\s+/g, " "));
