import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { cache } from "react";
import { EditForm } from "@/app/edit-form";
import { readListView } from "@/app/list-view";
import { BentoGrid, Card, CardFigure } from "@/components/card";
import { DataTable } from "@/components/data-table";
import { PageHeadline } from "@/components/page-headline";
import { StockCount } from "@/components/stock-count";
import { TextField } from "@/components/text-field";
import { getStore } from "@/operations/get-store";
import { getStock, listMovements, movementViewInput } from "@/operations/inventory";
import { movementReasonNames, movementReasons } from "@/operations/movement-reasons";
import { formatOrderNumber } from "@/operations/order-totals";
import { isAllowed } from "@/operations/permissions";
import { formatCount, formatDifference } from "@/operations/quantity";
import { formatMoment } from "@/operations/time-zone";
import { requireActingStaffMember } from "@/server/acting-staff-member";
import { getDependencies } from "@/server/dependencies";
import { NotAllowed } from "../../not-allowed";
import { saveThreshold } from "../actions";
import { MovementForm } from "../movement-form";

/** Looked up once per request, for the title and the page. */
const findStock = cache(async (id: string) => {
  const actor = await requireActingStaffMember();
  if (!isAllowed(actor, "inventory:view")) return null;
  return (await getStock(getDependencies(), actor, id)) ?? notFound();
});

export async function generateMetadata({
  params,
}: PageProps<"/inventory/[id]">): Promise<Metadata> {
  const variant = await findStock((await params).id);
  return { title: variant ? `Stock of ${variant.name}` : "Inventory" };
}

export default async function VariantStockPage({
  params,
  searchParams,
}: PageProps<"/inventory/[id]">) {
  const actor = await requireActingStaffMember();
  const variant = await findStock((await params).id);
  if (!variant) return <NotAllowed actor={actor} />;

  const { id, productId, productName, name, sku, stock, isLow } = variant;
  const listView = readListView(`/inventory/${id}`, movementViewInput, await searchParams);
  const canChange = isAllowed(actor, "inventory:manage");
  const dependencies = getDependencies();
  const { timeZone } = await getStore(dependencies, actor);
  const threshold = variant.lowStockThreshold;
  const storeThreshold = formatCount(variant.storeThreshold);

  return (
    <>
      <PageHeadline>{name}</PageHeadline>
      <BentoGrid>
        <Card title="Stock" tone="tint" className="lg:col-span-1">
          <p>SKU: {sku}</p>
          <CardFigure>
            <StockCount stock={stock} isLow={isLow} />
          </CardFigure>
          <Link href={`/products/${productId}`} className="self-start py-1 underline">
            Open {productName}
          </Link>
        </Card>
        {canChange && (
          <Card title="Record a change" className="lg:col-span-2">
            <MovementForm variant={{ id, name, stock }} />
          </Card>
        )}
        <Card title="Low Stock" className="sm:col-span-2 lg:col-span-1">
          <p>
            {threshold === null
              ? `At or below ${storeThreshold}, as for every Variant without a threshold of its own.`
              : `At or below ${formatCount(threshold)}. For Variants without a threshold of their own, it is ${storeThreshold}.`}
          </p>
          {canChange && (
            <EditForm
              what="threshold"
              saved={{ lowStockThreshold: threshold === null ? "" : String(threshold) }}
              onSave={saveThreshold.bind(null, id)}
            >
              <TextField
                label="Low-stock threshold of its own"
                name="lowStockThreshold"
                inputMode="numeric"
                autoComplete="off"
                defaultValue={threshold ?? ""}
              />
            </EditForm>
          )}
        </Card>
        <Card title="Stock Movements" className="sm:col-span-2 lg:col-span-4">
          <DataTable
            names={{ one: "Stock Movement", many: "Stock Movements" }}
            list={listMovements(dependencies, actor, id, listView.view)}
            listView={listView}
            filters={[
              {
                name: "reason",
                label: "Reason",
                any: "Any reason",
                options: movementReasons.map((reason) => ({
                  value: reason,
                  label: movementReasonNames[reason],
                })),
              },
            ]}
            columns={[
              {
                header: "Time",
                sort: "time",
                cell: ({ at }) => (
                  <time dateTime={at.toISOString()}>{formatMoment(at, timeZone)}</time>
                ),
              },
              { header: "Reason", cell: ({ reason }) => movementReasonNames[reason] },
              {
                header: "Cause",
                cell: ({ by, orderNumber }) =>
                  orderNumber === null ? (
                    `Recorded by ${by}`
                  ) : (
                    <span>
                      <Link href={`/orders/${orderNumber}`} className="inline-block py-1 underline">
                        Order {formatOrderNumber(orderNumber)}
                      </Link>
                      , created by {by}
                    </span>
                  ),
              },
              {
                header: "Quantity",
                kind: "number",
                cell: ({ quantity }) => formatDifference(quantity),
              },
              {
                header: "Stock after",
                kind: "number",
                cell: ({ stockAfter }) => formatCount(stockAfter),
              },
            ]}
            empty="Nothing has come in or gone out so far."
          />
        </Card>
      </BentoGrid>
    </>
  );
}
