import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { cache } from "react";
import { EditForm } from "@/app/edit-form";
import { ActivityList } from "@/components/activity-list";
import { BentoGrid, Card } from "@/components/card";
import { Table } from "@/components/data-table";
import { DetailList } from "@/components/detail-list";
import { PageHeadline } from "@/components/page-headline";
import { TextAreaField } from "@/components/text-area-field";
import { listOrderActivity } from "@/operations/activity";
import { getStore } from "@/operations/get-store";
import { formatMoney } from "@/operations/money";
import { formatOrderNumber } from "@/operations/order-totals";
import { getOrder, type Order } from "@/operations/orders";
import { isAllowed } from "@/operations/permissions";
import { formatCount } from "@/operations/quantity";
import { describeTimeZone, formatMoment } from "@/operations/time-zone";
import { requireActingStaffMember } from "@/server/acting-staff-member";
import { getDependencies } from "@/server/dependencies";
import { NotAllowed } from "../../not-allowed";
import { OrderAmounts } from "../order-amounts";
import { FulfillmentStatusLabel, PaymentStatusLabel } from "../order-status-labels";
import { saveNotes } from "./actions";
import { AddressDialog } from "./address-dialog";
import { PaymentForm } from "./payment-form";
import { ShippingForm } from "./shipping-form";

/** Looked up once per request, for the title and the page. */
const findOrder = cache(async (number: string) => {
  const actor = await requireActingStaffMember();
  if (!isAllowed(actor, "orders:view")) return null;
  // Anything longer is no number that an Order can have.
  if (!/^\d{1,9}$/.test(number)) notFound();
  return (await getOrder(getDependencies(), actor, Number(number))) ?? notFound();
});

export async function generateMetadata({
  params,
}: PageProps<"/orders/[number]">): Promise<Metadata> {
  const order = await findOrder((await params).number);
  return { title: order ? `Order ${formatOrderNumber(order.number)}` : "Orders" };
}

export default async function OrderPage({ params }: PageProps<"/orders/[number]">) {
  const actor = await requireActingStaffMember();
  const order = await findOrder((await params).number);
  if (!order) return <NotAllowed actor={actor} />;

  const { number, customer, lines } = order;
  const canFulfill = isAllowed(actor, "orders:fulfill");
  const canEdit = isAllowed(actor, "orders:edit");
  const dependencies = getDependencies();
  const [{ currency, timeZone }, entries] = await Promise.all([
    getStore(dependencies, actor),
    listOrderActivity(dependencies, actor, number),
  ]);

  return (
    <>
      <PageHeadline>Order {formatOrderNumber(number)}</PageHeadline>
      <BentoGrid>
        <Card title="Order Lines" className="sm:col-span-2 lg:col-span-3">
          <Table
            label="Order Lines"
            rows={lines}
            columns={[
              {
                header: "Name",
                cell: ({ productId, name }: Order["lines"][number]) => (
                  <Link href={`/products/${productId}`} className="inline-block py-1 underline">
                    {name}
                  </Link>
                ),
              },
              { header: "SKU", cell: ({ sku }) => sku },
              {
                header: "Price",
                kind: "number",
                cell: ({ price }) => formatMoney(price, currency),
              },
              {
                header: "Quantity",
                kind: "number",
                cell: ({ quantity }) => formatCount(quantity),
              },
              {
                header: "Amount",
                kind: "number",
                cell: ({ price, quantity }) => formatMoney(price * quantity, currency),
              },
            ]}
          />
        </Card>
        <Card title="Total" tone="tint" className="sm:col-span-2 lg:col-span-1">
          <OrderAmounts amounts={order} taxRate={order.taxRate} currency={currency} />
        </Card>
        <Card title="Payment" className="sm:col-span-2">
          <DetailList
            details={[
              {
                term: "Payment Status",
                value: <PaymentStatusLabel status={order.paymentStatus} />,
              },
              ...(order.paidAt
                ? [{ term: "Payment recorded", value: formatMoment(order.paidAt, timeZone) }]
                : []),
            ]}
          />
          {isAllowed(actor, "orders:mark-paid") && (
            <PaymentForm number={number} isUnpaid={order.paymentStatus === "unpaid"} />
          )}
        </Card>
        <Card title="Shipping" className="sm:col-span-2">
          <DetailList
            details={[
              {
                term: "Fulfillment Status",
                value: <FulfillmentStatusLabel status={order.fulfillmentStatus} />,
              },
              ...(canFulfill
                ? []
                : [
                    { term: "Carrier", value: order.carrier ?? "None" },
                    { term: "Tracking number", value: order.trackingNumber ?? "None" },
                  ]),
            ]}
          />
          {canFulfill && (
            <ShippingForm
              number={number}
              status={order.fulfillmentStatus}
              saved={{ carrier: order.carrier ?? "", trackingNumber: order.trackingNumber ?? "" }}
            />
          )}
        </Card>
        <Card title="Customer" className="sm:col-span-2">
          <DetailList
            details={[
              {
                term: "Name",
                value: (
                  <Link href={`/customers/${customer.id}`} className="inline-block py-1 underline">
                    {customer.name}
                  </Link>
                ),
              },
              {
                term: "Placed",
                value: `${formatMoment(order.placedAt, timeZone)}, by ${order.placedBy}`,
              },
              { term: "Shipping address", value: order.address ?? "None" },
            ]}
          />
          {canEdit && order.fulfillmentStatus === "unfulfilled" && (
            <AddressDialog number={number} address={order.address ?? ""} />
          )}
        </Card>
        <Card title="Internal notes" className="sm:col-span-2">
          {canEdit ? (
            <EditForm
              what="notes"
              saved={{ notes: order.notes ?? "" }}
              onSave={saveNotes.bind(null, number, order.notes ?? "")}
            >
              <TextAreaField
                label="Notes for colleagues"
                name="notes"
                rows={5}
                autoComplete="off"
                defaultValue={order.notes ?? ""}
              />
            </EditForm>
          ) : (
            <p className="whitespace-pre-line wrap-anywhere">{order.notes ?? "None"}</p>
          )}
        </Card>
        <Card title="What happened" className="sm:col-span-2 lg:col-span-4">
          <ActivityList entries={entries} timeZone={timeZone} />
          <p className="text-muted-foreground">Times are in {describeTimeZone(timeZone)}.</p>
        </Card>
      </BentoGrid>
    </>
  );
}
