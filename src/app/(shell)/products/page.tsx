import { Package, Tag } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { ChangeArea } from "@/app/change-area";
import { readListView } from "@/app/list-view";
import { SelectRow } from "@/app/select-rows";
import { buttonStyle } from "@/components/button";
import { Card } from "@/components/card";
import { DataTable } from "@/components/data-table";
import { IconPill, PageHeadline } from "@/components/page-headline";
import { ProductImage } from "@/components/product-image";
import { listCategoryChoices } from "@/operations/categories";
import { getStore } from "@/operations/get-store";
import { formatPriceRange } from "@/operations/money";
import { isAllowed } from "@/operations/permissions";
import { productStatuses, productStatusNames } from "@/operations/product-status";
import { listProducts, productViewInput } from "@/operations/products";
import { requireActingStaffMember } from "@/server/acting-staff-member";
import { getDependencies } from "@/server/dependencies";
import { NotAllowed } from "../not-allowed";
import { ArchiveForm } from "./archive-form";
import { ProductStatusLabel } from "./product-status-label";

export const metadata: Metadata = { title: "Products" };

const archiveFormId = "archive-products";

export default async function ProductsPage({ searchParams }: PageProps<"/products">) {
  const actor = await requireActingStaffMember();
  if (!isAllowed(actor, "products:view")) return <NotAllowed actor={actor} />;

  const listView = readListView("/products", productViewInput, await searchParams);
  const canChange = isAllowed(actor, "products:manage");
  const dependencies = getDependencies();
  const [{ currency }, categories] = await Promise.all([
    getStore(dependencies, actor),
    listCategoryChoices(dependencies, actor),
  ]);

  return (
    <>
      <PageHeadline>
        What the <IconPill icon={Package} /> Store sells, and for{" "}
        <IconPill icon={Tag} tone="inverse" /> how much
      </PageHeadline>
      {canChange && (
        <Link href="/products/new" className={`${buttonStyle()} self-start`}>
          Create a Product
        </Link>
      )}
      <Card title="Products">
        <ChangeArea>
          <DataTable
            names={{ one: "Product", many: "Products" }}
            list={listProducts(dependencies, actor, listView.view)}
            listView={listView}
            searchLabel="Search by name or SKU"
            filters={[
              {
                name: "category",
                label: "Category",
                any: "Any Category",
                options: categories.map(({ id, name }) => ({ value: id, label: name })),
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
                    {canChange && <SelectRow formId={archiveFormId} id={id} name={name} />}
                    <ProductImage src={image} />
                    <Link href={`/products/${id}`} className="min-w-0 py-1 underline">
                      {name}
                    </Link>
                  </span>
                ),
              },
              {
                header: "SKU",
                sort: "sku",
                cell: ({ sku, variantCount }) =>
                  variantCount === 1 ? sku : `${sku} and ${variantCount - 1} more`,
              },
              { header: "Category", cell: ({ category }) => category },
              {
                header: "Price",
                sort: "price",
                kind: "number",
                cell: ({ lowestPrice, highestPrice }) =>
                  formatPriceRange(lowestPrice, highestPrice, currency),
              },
              {
                header: "Product Status",
                cell: ({ status }) => <ProductStatusLabel status={status} />,
              },
            ]}
            bulkActions={canChange && <ArchiveForm id={archiveFormId} />}
            empty={
              canChange
                ? "Create the first one with the button above."
                : "They will be listed here once someone creates them."
            }
          />
        </ChangeArea>
      </Card>
    </>
  );
}
