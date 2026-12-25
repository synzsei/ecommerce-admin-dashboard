import { Boxes, TriangleAlert } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { ChangeArea } from "@/app/change-area";
import { readListView } from "@/app/list-view";
import { Card } from "@/components/card";
import { DataTable } from "@/components/data-table";
import { IconPill, PageHeadline } from "@/components/page-headline";
import { ProductImage } from "@/components/product-image";
import { StockCount } from "@/components/stock-count";
import { listStock, stockViewInput, type ListedStock } from "@/operations/inventory";
import { isAllowed } from "@/operations/permissions";
import { productStatuses, productStatusNames } from "@/operations/product-status";
import { requireActingStaffMember } from "@/server/acting-staff-member";
import { getDependencies } from "@/server/dependencies";
import { NotAllowed } from "../not-allowed";
import { MovementDialog } from "./movement-dialog";

export const metadata: Metadata = { title: "Inventory" };

export default async function InventoryPage({ searchParams }: PageProps<"/inventory">) {
  const actor = await requireActingStaffMember();
  if (!isAllowed(actor, "inventory:view")) return <NotAllowed actor={actor} />;

  const listView = readListView("/inventory", stockViewInput, await searchParams);
  const canRecord = isAllowed(actor, "inventory:manage");

  return (
    <>
      <PageHeadline>
        How much <IconPill icon={Boxes} /> there is, and what is{" "}
        <IconPill icon={TriangleAlert} tone="inverse" /> running low
      </PageHeadline>
      <Card title="Inventory">
        <ChangeArea>
          <DataTable
            names={{ one: "Variant", many: "Variants" }}
            list={listStock(getDependencies(), actor, listView.view)}
            listView={listView}
            searchLabel="Search by name or SKU"
            filters={[
              {
                name: "stock",
                label: "Stock",
                any: "Any stock",
                options: [{ value: "low", label: "Low Stock" }],
              },
              {
                name: "status",
                label: "Product Status",
                any: "Any Product Status",
                options: productStatuses.map((status) => ({
                  value: status,
                  label: productStatusNames[status],
                })),
              },
            ]}
            columns={[
              {
                header: "Name",
                sort: "name",
                cell: ({ id, name, image }) => (
                  <span className="flex items-center gap-3">
                    <ProductImage src={image} />
                    <Link href={`/inventory/${id}`} className="min-w-0 py-1 underline">
                      {name}
                    </Link>
                  </span>
                ),
              },
              { header: "SKU", sort: "sku", cell: ({ sku }) => sku },
              {
                header: "Stock",
                sort: "stock",
                kind: "number",
                cell: ({ stock, isLow }) => <StockCount stock={stock} isLow={isLow} />,
              },
              ...(canRecord ? [actions] : []),
            ]}
            empty="Every Product has at least one, so they will be listed here once there are Products."
          />
        </ChangeArea>
      </Card>
    </>
  );
}

const actions = {
  header: "Actions",
  kind: "actions" as const,
  cell: ({ id, name, stock }: ListedStock) => <MovementDialog variant={{ id, name, stock }} />,
};
