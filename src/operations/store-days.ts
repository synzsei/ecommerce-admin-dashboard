import { and, gte, lt, sql, type Column } from "drizzle-orm";
import { z } from "zod";

/** A day such as 2026-03-10. Postgres knows no year 0. */
export const dayInput = z.iso.date().refine((day) => day >= "0001");

/** The moment a day of the Store begins, or one that many days later. */
const startOf = (timeZone: string, day: string, daysLater = 0) =>
  sql`(${day}::date + ${daysLater}::int)::timestamp at time zone ${timeZone}`;

/** Whether a moment is between two days, both included, in the Store's time zone. */
export const isWithinDays = (
  moment: Column,
  timeZone: string,
  { from, to }: { from?: string; to?: string },
) =>
  and(
    from ? gte(moment, startOf(timeZone, from)) : undefined,
    to ? lt(moment, startOf(timeZone, to, 1)) : undefined,
  );
