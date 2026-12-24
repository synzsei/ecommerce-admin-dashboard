import { z } from "zod";

/** Text on one line, so that two that look the same on a page are the same. */
export const tidyText = z
  .string()
  .normalize()
  .transform((text) => text.trim().replace(/\s+/g, " "));

/** Text that may take several lines. Browsers send the end of a line as two characters. */
export const linesOfText = z
  .string()
  .trim()
  .transform((lines) => lines.replaceAll("\r\n", "\n"));

/** Text that may be left blank, which is kept as nothing. */
export const optional = <Output>(schema: z.ZodType<Output, string>) =>
  z
    .string()
    .trim()
    .transform((text) => text || null)
    .pipe(schema.nullable());
