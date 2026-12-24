import { asc, count, desc, sql, type SQL, type SQLWrapper } from "drizzle-orm";
import { z } from "zod";
import { tidyText } from "./text-input";
import type { Database } from "@/server/db/database";

/** How many rows a list shows at a time. */
export const ROWS_PER_PAGE = 25;

const directions = ["asc", "desc"] as const;
export type Direction = (typeof directions)[number];

/**
 * What every list can be asked for. A list adds `sort`, with the columns it can be sorted by and a
 * default, and its own filters, which are optional.
 */
export const listViewShape = {
  search: tidyText
    // Postgres cannot hold the last one, so nothing contains it.
    .refine((text) => text !== "" && !text.includes("\0"))
    .optional(),
  direction: z.enum(directions).default("asc"),
  page: z.int().min(1).default(1),
};

/** Whether the text is anywhere in the column, whatever the capitals. */
export const contains = (column: SQLWrapper, text: string) =>
  sql`strpos(lower(${column}), lower(${text})) > 0`;

export const inDirection = (column: SQLWrapper, direction: Direction): SQL =>
  direction === "asc" ? asc(column) : desc(column);

/** One page of a list, and how much more there is. */
export type ListPage<Row> = {
  rows: Row[];
  /** How many rows there are on all pages together. */
  total: number;
  /** The page these rows are on, which is the last one if there are fewer than was asked for. */
  page: number;
  pageCount: number;
};

/** Counts what a query finds, and works out which of its rows the page holds. */
export async function findPage(db: Database, found: SQLWrapper, asked: number) {
  const [{ total } = { total: 0 }] = await db.select({ total: count() }).from(sql`${found}`);
  const pageCount = Math.max(1, Math.ceil(total / ROWS_PER_PAGE));
  const page = Math.min(asked, pageCount);
  return { total, page, pageCount, offset: (page - 1) * ROWS_PER_PAGE };
}
