import type { z } from "zod";
import type { Direction } from "@/operations/list-view";

/** The part of a view that every list has. */
export type AnyView = { search?: string; sort: string; direction: Direction; page: number };

type ViewChanges<View extends AnyView> = {
  sort?: View["sort"];
  direction?: Direction;
  page?: number;
};

/** Which part of a list is shown, and the links to its other parts. */
export type ListView<View extends AnyView = AnyView> = {
  path: string;
  view: View;
  /** Whether a search or filter may be hiding rows. */
  isNarrowed: boolean;
  /** The link to this view sorted differently, or to another of its pages. The first is the usual. */
  linkTo(changes: ViewChanges<View>): string;
  /** The link to every row, sorted as now. */
  linkToEverything: string;
};

/**
 * Reads the view of a list from the page's link, which holds whatever differs from the usual view.
 * Any part that makes no sense is left out. The input is that of the operation that lists the rows.
 */
export function readListView<View extends AnyView>(
  path: string,
  input: z.ZodObject & z.ZodType<View>,
  searchParams: Record<string, string | string[] | undefined>,
): ListView<View> {
  const given: Record<string, unknown> = { ...searchParams, page: Number(searchParams.page) };
  const sensible = Object.entries(input.shape).flatMap(([name, schema]) =>
    schema.safeParse(given[name]).success ? [[name, given[name]]] : [],
  );
  const view: View = input.parse(Object.fromEntries(sensible));
  const usual: Record<string, unknown> = input.parse({});
  const { sort, direction } = view;

  function linkWith(chosen: Record<string, unknown>) {
    // In the order of the input, so that the same view always has the same link.
    const unusual = Object.keys(input.shape).filter(
      (name) => chosen[name] !== undefined && chosen[name] !== usual[name],
    );
    const params = new URLSearchParams(unusual.map((name) => [name, String(chosen[name])]));
    return params.size > 0 ? `${path}?${params}` : path;
  }

  const linkTo = (changes: ViewChanges<View>) => linkWith({ ...view, page: 1, ...changes });
  const linkToEverything = linkWith({ sort, direction });
  return { path, view, linkTo, linkToEverything, isNarrowed: linkTo({}) !== linkToEverything };
}
