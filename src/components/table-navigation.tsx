"use client";

import clsx from "clsx";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  createContext,
  useContext,
  useEffect,
  useRef,
  useState,
  useTransition,
  type RefObject,
} from "react";
import { Button } from "./button";
import { SelectField } from "./select-field";
import { TextField } from "./text-field";

type OpenOptions = {
  /**
   * Moves the focus to the TableStatus once the view has loaded. For what may be gone by then, such
   * as the link to the next page.
   */
  movesFocus?: boolean;
};

type Navigation = {
  isLoading: boolean;
  open: (href: string, options?: OpenOptions) => void;
  /** The TableStatus, for moving the focus there. */
  statusRef: RefObject<HTMLParagraphElement | null>;
};

const NavigationContext = createContext<Navigation | null>(null);

function useNavigation() {
  const navigation = useContext(NavigationContext);
  if (!navigation) throw new Error("This only works inside TableNavigation.");
  return navigation;
}

/**
 * Lets the parts of a table know that another view of it is loading. Until it has, the current one
 * stays, and so does the focus.
 */
export function TableNavigation({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const [isLoading, startTransition] = useTransition();
  const statusRef = useRef<HTMLParagraphElement>(null);
  const movesFocus = useRef(false);
  useEffect(() => {
    if (isLoading || !movesFocus.current) return;
    movesFocus.current = false;
    statusRef.current?.focus();
  }, [isLoading]);

  function open(href: string, options: OpenOptions = {}) {
    movesFocus.current = options.movesFocus ?? false;
    startTransition(() => router.push(href, { scroll: false }));
  }

  return <NavigationContext value={{ isLoading, open, statusRef }}>{children}</NavigationContext>;
}

type TableLinkProps = Omit<React.ComponentProps<typeof Link>, "href" | "onNavigate" | "scroll"> &
  OpenOptions & { href: string };

/** A link to another view of the same table. */
export function TableLink({ href, movesFocus, ...props }: TableLinkProps) {
  const { open } = useNavigation();
  return (
    <Link
      href={href}
      onNavigate={(event) => {
        event.preventDefault();
        open(href, { movesFocus });
      }}
      {...props}
    />
  );
}

/** Says what the table shows, also to screen readers whenever that changes. */
export function TableStatus({ children }: { children: React.ReactNode }) {
  const { isLoading, statusRef } = useNavigation();
  return (
    <p ref={statusRef} role="status" tabIndex={-1} className="min-w-0 wrap-anywhere">
      {isLoading ? "Loading…" : children}
    </p>
  );
}

/** Holds the rows, which fade while others are loading. */
export function TableRows({ children }: { children: React.ReactNode }) {
  const { isLoading } = useNavigation();
  return (
    <div aria-busy={isLoading} className={clsx("flex flex-col gap-4", isLoading && "opacity-60")}>
      {children}
    </div>
  );
}

export type TableFilter<Name extends string = string> = {
  /** What it is called in the link, and in the input of the operation that lists the rows. */
  name: Name;
  label: string;
} & (
  | {
      /** What to call not filtering, such as "Any number". */
      any: string;
      options: { value: string; label: string }[];
    }
  /** A day such as 2026-03-10, of which there are too many to choose from a list. */
  | { isDay: true }
);

type TableFormProps = {
  /** Tells it apart from other searches on the page. */
  label: string;
  path: string;
  /** The link to the first page of the current view. */
  link: string;
  /** Without it, there is only filtering. */
  searchLabel?: string;
  filters: TableFilter[];
};

const readLink = (link: string): Record<string, string> =>
  Object.fromEntries(new URLSearchParams(link.split("?")[1]));

type Draft = {
  /** The view that the fields belong to. */
  link: string;
  /** What was typed or chosen since. */
  edits: Record<string, string>;
  /** What was in the fields when they were last submitted. */
  submitted: Record<string, string>;
};

/** Searches and filters a table. It keeps how the table is sorted. */
export function TableForm({ label, path, link, searchLabel, filters }: TableFormProps) {
  const { open } = useNavigation();
  const filterNames: string[] = filters.map(({ name }) => name);
  const fieldNames = searchLabel ? ["search", ...filterNames] : filterNames;
  const [draft, setDraft] = useState<Draft>({ link, edits: {}, submitted: {} });
  if (draft.link !== link) {
    // Another view has loaded, such as after going back in the browser. Its fields show what it was
    // narrowed to, except for what is still being typed.
    const [before, now] = [readLink(draft.link), readLink(link)];
    const isKept = (name: string) =>
      now[name] === before[name] || (now[name] ?? "") === draft.submitted[name];
    const kept = Object.entries(draft.edits).filter(([name]) => isKept(name));
    setDraft({ link, edits: Object.fromEntries(kept), submitted: {} });
  }

  const values = { ...readLink(link), ...draft.edits };
  const choose = (name: string, value: string) =>
    setDraft({ ...draft, edits: { ...draft.edits, [name]: value } });
  const others = Object.entries(values).filter(([name]) => !fieldNames.includes(name));

  function submit(event: React.SubmitEvent) {
    event.preventDefault();
    const submitted = Object.entries(values).map(([name, value]) => [name, value.trim()]);
    setDraft({ ...draft, submitted: Object.fromEntries(submitted) });
    const chosen = submitted.filter(([, value]) => value);
    open(chosen.length > 0 ? `${path}?${new URLSearchParams(chosen)}` : path);
  }

  return (
    // The action and hidden fields are for a page that is submitted before its scripts have loaded.
    <form
      role="search"
      aria-label={label}
      action={path}
      onSubmit={submit}
      className="flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-end"
    >
      {others.map(([name, value]) => (
        <input key={name} type="hidden" name={name} value={value} />
      ))}
      {searchLabel && (
        <div className="min-w-0 sm:flex-2 sm:basis-56">
          <TextField
            label={searchLabel}
            type="search"
            name="search"
            value={values.search ?? ""}
            onChange={(event) => choose("search", event.target.value)}
          />
        </div>
      )}
      {filters.map((filter) => (
        <div key={filter.name} className="min-w-0 sm:flex-1 sm:basis-44">
          <FilterField
            filter={filter}
            value={values[filter.name] ?? ""}
            onChoose={(value) => choose(filter.name, value)}
          />
        </div>
      ))}
      <Button type="submit">Show</Button>
    </form>
  );
}

type FilterFieldProps = { filter: TableFilter; value: string; onChoose: (value: string) => void };

function FilterField({ filter, value, onChoose }: FilterFieldProps) {
  const { name, label } = filter;
  const field = {
    label,
    name,
    value,
    onChange: (event: { target: { value: string } }) => onChoose(event.target.value),
  };
  if ("isDay" in filter) return <TextField type="date" {...field} />;
  return (
    <SelectField {...field}>
      <option value="">{filter.any}</option>
      {filter.options.map((option) => (
        <option key={option.value} value={option.value}>
          {option.label}
        </option>
      ))}
    </SelectField>
  );
}
