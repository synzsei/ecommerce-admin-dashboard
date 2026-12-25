import clsx from "clsx";
import { ArrowDown, ArrowUp, ChevronsUpDown } from "lucide-react";
import { Suspense } from "react";
import type { AnyView, ListView } from "@/app/list-view";
import { ROWS_PER_PAGE, type ListPage } from "@/operations/list-view";
import { buttonStyle } from "./button";
import {
  TableForm,
  TableLink,
  TableNavigation,
  TableRows,
  TableStatus,
  type TableFilter,
} from "./table-navigation";

type Column<Row, Sort extends string = string> = {
  header: string;
  /** What the operation calls sorting by this column. Without it, the column cannot be sorted. */
  sort?: Sort;
  /** Numbers line up at the end of the column. Actions need no label on a card. */
  kind?: "number" | "actions";
  cell: (row: Row) => React.ReactNode;
};

type DataTableProps<Row extends { id: string }, View extends AnyView = AnyView> = {
  /** What a row is, such as { one: "Category", many: "Categories" }. */
  names: { one: string; many: string };
  /** What the operation returns, without waiting for it: the table shows that it is loading. */
  list: Promise<ListPage<Row>>;
  listView: ListView<View>;
  /** Whether it has so many columns that its rows are cards on tablets too. */
  isWide?: boolean;
  /** Without it, the list cannot be searched, only filtered. */
  searchLabel?: string;
  filters?: TableFilter<Exclude<keyof View & string, keyof AnyView>>[];
  /** The first one names the row, and heads its card on phones. */
  columns: Column<Row, View["sort"]>[];
  /** What can be done to several rows at once. The rows bring their own way to be selected. */
  bulkActions?: React.ReactNode;
  /** What to say below "None yet" when there are no rows at all. */
  empty: string;
};

/**
 * The table of every list: searched, filtered, sorted and paged on the server, with the view in the
 * link. On phones each row is a card, and the headers are buttons above them. Goes in a Card.
 */
export function DataTable<Row extends { id: string }, View extends AnyView>(
  props: DataTableProps<Row, View>,
) {
  const { names, listView, searchLabel, filters = [] } = props;
  return (
    <TableNavigation>
      <TableForm
        label={`${searchLabel ? "Search" : "Filter"} ${names.many}`}
        path={listView.path}
        link={listView.linkTo({})}
        searchLabel={searchLabel}
        filters={filters}
      />
      {/* Only for the first view. Later ones replace it once they have loaded. */}
      <Suspense fallback={<Loading />}>
        <Results {...props} />
      </Suspense>
    </TableNavigation>
  );
}

function Loading() {
  return (
    <>
      <p role="status">Loading…</p>
      <div aria-hidden className="flex flex-col gap-2">
        {[1, 2, 3, 4, 5].map((row) => (
          <span key={row} className="h-14 rounded-menu-item bg-muted" />
        ))}
      </div>
    </>
  );
}

function describeResults<Row extends { id: string }, View extends AnyView>(
  { names, listView: { view, isNarrowed }, columns }: DataTableProps<Row, View>,
  { rows, total, page, pageCount }: ListPage<Row>,
) {
  if (total === 0) return isNarrowed ? `No ${names.many} match.` : `No ${names.many} yet.`;
  const counted = `${total} ${total === 1 ? names.one : names.many}`;
  const first = (page - 1) * ROWS_PER_PAGE + 1;
  const shown = pageCount > 1 ? `${first} to ${first + rows.length - 1} of ${counted}` : counted;
  const sortedBy = columns.find(({ sort }) => sort === view.sort)?.header;
  const direction = view.direction === "asc" ? "ascending" : "descending";
  return `${shown}, sorted by ${sortedBy}, ${direction}`;
}

async function Results<Row extends { id: string }, View extends AnyView>(
  props: DataTableProps<Row, View>,
) {
  const { names, listView, columns, isWide, bulkActions, empty } = props;
  const list = await props.list;
  const { rows, total, page, pageCount } = list;

  return (
    <>
      <div className="flex min-h-11 flex-wrap items-center justify-between gap-3">
        <TableStatus>{describeResults(props, list)}</TableStatus>
        {listView.isNarrowed && (
          <TableLink
            href={listView.linkToEverything}
            movesFocus
            className={buttonStyle("secondary")}
          >
            Show everything
          </TableLink>
        )}
      </div>
      <TableRows>
        {total > 0 && bulkActions}
        {total === 0 ? (
          <p className="rounded-menu bg-muted px-5 py-8 text-center">
            {listView.isNarrowed ? "Try other words or filters, or show everything." : empty}
          </p>
        ) : (
          <Table
            label={names.many}
            columns={columns}
            rows={rows}
            listView={listView}
            isWide={isWide}
          />
        )}
        {pageCount > 1 && (
          <nav
            aria-label={`Pages of ${names.many}`}
            className="flex flex-wrap items-center gap-x-4 gap-y-2"
          >
            {page > 1 && (
              <TableLink
                href={listView.linkTo({ page: page - 1 })}
                movesFocus
                className={buttonStyle("secondary")}
              >
                Previous
              </TableLink>
            )}
            <span>
              Page {page} of {pageCount}
            </span>
            {page < pageCount && (
              <TableLink
                href={listView.linkTo({ page: page + 1 })}
                movesFocus
                className={buttonStyle("secondary")}
              >
                Next
              </TableLink>
            )}
          </nav>
        )}
      </TableRows>
    </>
  );
}

type TableProps<Row extends { id: string }, View extends AnyView> = {
  label: string;
  columns: Column<Row, View["sort"]>[];
  rows: Row[];
  /** Without it, the rows stay in the order they are given. */
  listView?: ListView<View>;
  /** Whether it has so many columns that its rows are cards on tablets too. */
  isWide?: boolean;
};

/** Just the rows, for a short list that needs no search or pages. */
export function Table<Row extends { id: string }, View extends AnyView = AnyView>({
  label,
  columns,
  rows,
  listView,
  isWide = false,
}: TableProps<Row, View>) {
  return (
    // The roles are there because some browsers drop them from a table that is laid out
    // differently, as it is on phones.
    <table
      role="table"
      aria-label={label}
      data-wide={isWide || undefined}
      className="block w-full as-table:table"
    >
      <thead role="rowgroup" className="block as-table:table-header-group">
        <tr role="row" className="flex flex-wrap gap-2 pb-3 as-table:table-row">
          {columns.map((column) => (
            <Header key={column.header} column={column} listView={listView} />
          ))}
        </tr>
      </thead>
      <tbody role="rowgroup" className="flex flex-col gap-3 as-table:table-row-group">
        {rows.map((row) => (
          <tr
            key={row.id}
            role="row"
            className="flex flex-col gap-2 rounded-menu border border-border p-4 as-table:table-row as-table:border-0"
          >
            {columns.map((column, index) => (
              <Cell key={column.header} column={column} isFirst={index === 0}>
                {column.cell(row)}
              </Cell>
            ))}
          </tr>
        ))}
      </tbody>
    </table>
  );
}

type HeaderProps<Row, View extends AnyView> = {
  column: Column<Row, View["sort"]>;
  listView?: ListView<View>;
};

function Header<Row, View extends AnyView>({
  column: { header, sort, kind },
  listView,
}: HeaderProps<Row, View>) {
  if (!sort || !listView) {
    return (
      <th
        role="columnheader"
        scope="col"
        className={clsx(
          "sr-only font-medium as-table:not-sr-only as-table:table-cell as-table:px-3 as-table:py-2",
          kind ? "as-table:text-right" : "as-table:text-left",
        )}
      >
        {header}
      </th>
    );
  }

  const { view, linkTo } = listView;
  const isSorted = view.sort === sort;
  const isAscending = isSorted && view.direction === "asc";
  const Icon = !isSorted ? ChevronsUpDown : isAscending ? ArrowUp : ArrowDown;
  return (
    <th
      role="columnheader"
      scope="col"
      aria-sort={!isSorted ? "none" : isAscending ? "ascending" : "descending"}
      className={clsx("font-medium", kind ? "as-table:text-right" : "as-table:text-left")}
    >
      <TableLink
        href={linkTo({ sort, direction: isAscending ? "desc" : "asc" })}
        className={clsx(
          "inline-flex min-h-11 items-center gap-2 rounded-control border border-input px-4 as-table:border-transparent as-table:px-3",
          isSorted ? "bg-tint as-table:bg-transparent" : "hover:bg-muted",
        )}
      >
        {header}
        <Icon aria-hidden className="size-4" />
      </TableLink>
    </th>
  );
}

type CellProps<Row> = { column: Column<Row>; isFirst: boolean; children: React.ReactNode };

function Cell<Row>({ column: { header, kind }, isFirst, children }: CellProps<Row>) {
  if (isFirst) {
    return (
      <th
        role="rowheader"
        scope="row"
        className="text-left font-medium wrap-anywhere as-table:border-t as-table:border-border as-table:p-3"
      >
        {children}
      </th>
    );
  }
  return (
    <td
      role="cell"
      className={clsx(
        "flex flex-wrap items-center justify-between gap-x-4 gap-y-2 wrap-anywhere as-table:table-cell as-table:border-t as-table:border-border as-table:p-3",
        kind && "as-table:text-right",
        // Buttons break between words at most.
        kind === "actions" && "as-table:wrap-normal",
        kind === "number" && "tabular-nums as-table:whitespace-nowrap",
      )}
    >
      {kind !== "actions" && (
        <span className="text-muted-foreground as-table:hidden">{header}</span>
      )}
      {children}
    </td>
  );
}
