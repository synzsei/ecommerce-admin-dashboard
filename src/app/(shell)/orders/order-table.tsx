import Link from "next/link";
import type { TableFilter } from "@/components/table-navigation";
import type { getStore } from "@/operations/get-store";
import { formatMoney } from "@/operations/money";
import {
  fulfillmentStatuses,
  fulfillmentStatusNames,
  paymentStatuses,
  paymentStatusNames,
} from "@/operations/order-status";
import { formatOrderNumber } from "@/operations/order-totals";
import type { ListedOrder } from "@/operations/orders";
import { formatMoment } from "@/operations/time-zone";
import { FulfillmentStatusLabel, PaymentStatusLabel } from "./order-status-labels";

/*
 * What the list of all Orders and that of one Customer have in common.
 */

export const orderNames = { one: "Order", many: "Orders" };

export const orderFilters: TableFilter<"payment" | "fulfillment" | "from" | "to">[] = [
  {
    name: "payment",
    label: "Payment Status",
    any: "Any Payment Status",
    options: paymentStatuses.map((status) => ({
      value: status,
      label: paymentStatusNames[status],
    })),
  },
  {
    name: "fulfillment",
    label: "Fulfillment Status",
    any: "Any Fulfillment Status",
    options: fulfillmentStatuses.map((status) => ({
      value: status,
      label: fulfillmentStatusNames[status],
    })),
  },
  { name: "from", label: "Placed from", isDay: true },
  { name: "to", label: "Placed until", isDay: true },
];

type Store = Pick<Awaited<ReturnType<typeof getStore>>, "currency" | "timeZone">;

export const orderColumns = ({ currency, timeZone }: Store) => ({
  number: {
    header: "Order",
    sort: "number" as const,
    cell: ({ number }: ListedOrder) => (
      <Link href={`/orders/${number}`} className="inline-block py-1 underline">
        {formatOrderNumber(number)}
      </Link>
    ),
  },
  customer: {
    header: "Customer",
    sort: "customer" as const,
    cell: ({ customer }: ListedOrder) => customer,
  },
  placed: {
    header: "Placed",
    cell: ({ placedAt }: ListedOrder) => (
      <time dateTime={placedAt.toISOString()}>{formatMoment(placedAt, timeZone)}</time>
    ),
  },
  payment: {
    header: "Payment Status",
    cell: ({ paymentStatus }: ListedOrder) => <PaymentStatusLabel status={paymentStatus} />,
  },
  fulfillment: {
    header: "Fulfillment Status",
    cell: ({ fulfillmentStatus }: ListedOrder) => (
      <FulfillmentStatusLabel status={fulfillmentStatus} />
    ),
  },
  total: {
    header: "Total",
    sort: "total" as const,
    kind: "number" as const,
    cell: ({ total }: ListedOrder) => formatMoney(total, currency),
  },
});
