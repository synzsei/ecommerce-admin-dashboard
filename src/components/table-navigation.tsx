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

export type TableFilter = {
  /** What it is called in the link, and in the input of the operation that lists the rows. */
  name: string;
  label: string;
  /** What to call not filtering, such as "Any number". */
  any: string;
  options: { value: string; label: string }[];
};

type TableFormProps = {
  /** Tells it apart from other searches on the page. */
  label: string;
  path: string;
  /** The link to the first page of the current view. */
  link: string;
  searchLabel: string;
  filters: TableFilter[];
};

const readLink = (link: string): Record<string, string> =>
  Object.fromEntries(new URLSearchParams(link.split("?")[1]));

/** Searches and filters a table. It keeps how the table is sorted. */
export function TableForm({ label, path, link, searchLabel, filters }: TableFormProps) {
  const { open } = useNavigation();
  const [draft, setDraft] = useState({ link, values: readLink(link) });
  // Such as after going back in the browser.
  if (draft.link !== link) setDraft({ link, values: readLink(link) });

  const { values } = draft;
  const choose = (name: string, value: string) =>
    setDraft({ link, values: { ...values, [name]: value } });
  const fieldNames = ["search", ...filters.map(({ name }) => name)];
  const others = Object.entries(values).filter(([name]) => !fieldNames.includes(name));

  function submit(event: React.SubmitEvent) {
    event.preventDefault();
    const chosen = Object.entries(values)
      .map(([name, value]) => [name, value.trim()])
      .filter(([, value]) => value);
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
      <div className="min-w-0 sm:flex-2 sm:basis-56">
        <TextField
          label={searchLabel}
          type="search"
          name="search"
          value={values.search ?? ""}
          onChange={(event) => choose("search", event.target.value)}
        />
      </div>
      {filters.map(({ name, label, any, options }) => (
        <div key={name} className="min-w-0 sm:flex-1 sm:basis-44">
          <SelectField
            label={label}
            name={name}
            value={values[name] ?? ""}
            onChange={(event) => choose(name, event.target.value)}
          >
            <option value="">{any}</option>
            {options.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </SelectField>
        </div>
      ))}
      <Button type="submit">Show</Button>
    </form>
  );
}
