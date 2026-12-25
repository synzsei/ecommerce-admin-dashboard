"use client";

import clsx from "clsx";
import { Button } from "@/components/button";
import { TextField } from "@/components/text-field";

/** The first rows that a search found, and how many it found altogether. */
export type Found<Row> = { search?: string; rows: Row[]; total: number };

type SearchListProps<Row> = {
  /** What a row is, such as { one: "Customer", many: "Customers" }. */
  names: { one: string; many: string };
  label: string;
  found: Found<Row>;
  isLoading: boolean;
  onSearch: (text: string) => void;
  /** What a row shows, with a button to choose it. */
  children: (row: Row) => React.ReactNode;
};

function describe<Row>({ names, found: { search, rows, total } }: SearchListProps<Row>) {
  if (total === 0) return search ? `No ${names.many} match.` : `There are no ${names.many} yet.`;
  if (total > rows.length) {
    return `The first ${rows.length} of ${total} ${names.many}. Search to find others.`;
  }
  return `${total} ${total === 1 ? names.one : names.many}`;
}

/** Finds something to choose from a list that may be long. */
export function SearchList<Row extends { id: string }>(props: SearchListProps<Row>) {
  const { names, label, found, isLoading, onSearch, children } = props;

  function submit(event: React.SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    onSearch(String(new FormData(event.currentTarget).get("text")).trim());
  }

  return (
    <>
      <form
        role="search"
        aria-label={`Search ${names.many}`}
        onSubmit={submit}
        className="flex flex-wrap items-end gap-3"
      >
        <div className="min-w-0 flex-1 basis-48">
          <TextField
            label={label}
            type="search"
            name="text"
            autoComplete="off"
            defaultValue={found.search}
          />
        </div>
        <Button type="submit" variant="secondary">
          Search
        </Button>
      </form>
      <p role="status">{isLoading ? "Loading…" : describe(props)}</p>
      <ul aria-label={names.many} className={clsx("flex flex-col", isLoading && "opacity-60")}>
        {found.rows.map((row) => (
          <li
            key={row.id}
            className="flex flex-wrap items-center justify-between gap-3 border-t border-border py-3"
          >
            {children(row)}
          </li>
        ))}
      </ul>
    </>
  );
}
