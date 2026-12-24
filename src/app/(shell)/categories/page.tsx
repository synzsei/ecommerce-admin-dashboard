import { Shapes, Tags } from "lucide-react";
import type { Metadata } from "next";
import { ChangeArea } from "@/app/change-area";
import { readListView } from "@/app/list-view";
import { Card } from "@/components/card";
import { DataTable } from "@/components/data-table";
import { IconPill, PageHeadline } from "@/components/page-headline";
import { categoryViewInput, listCategories, type ListedCategory } from "@/operations/categories";
import { isAllowed } from "@/operations/permissions";
import { requireActingStaffMember } from "@/server/acting-staff-member";
import { getDependencies } from "@/server/dependencies";
import { NotAllowed } from "../not-allowed";
import { CategoryActions } from "./category-actions";
import { CreateForm } from "./create-form";

export const metadata: Metadata = { title: "Categories" };

export default async function CategoriesPage({ searchParams }: PageProps<"/categories">) {
  const actor = await requireActingStaffMember();
  if (!isAllowed(actor, "products:view")) return <NotAllowed actor={actor} />;

  const listView = readListView("/categories", categoryViewInput, await searchParams);
  const canChange = isAllowed(actor, "products:manage");

  return (
    <>
      <PageHeadline>
        Every Product <IconPill icon={Shapes} /> in its <IconPill icon={Tags} tone="inverse" />{" "}
        Category
      </PageHeadline>
      {canChange && (
        <Card title="New Category">
          <CreateForm />
        </Card>
      )}
      <Card title="Categories">
        <ChangeArea>
          <DataTable
            names={{ one: "Category", many: "Categories" }}
            list={listCategories(getDependencies(), actor, listView.view)}
            listView={listView}
            searchLabel="Search by name"
            filters={[
              {
                name: "holds",
                label: "Products",
                any: "With or without",
                options: [
                  { value: "products", label: "With Products" },
                  { value: "nothing", label: "Without Products" },
                ],
              },
            ]}
            columns={[
              { header: "Name", sort: "name", cell: ({ name }) => name },
              {
                header: "Products",
                sort: "products",
                kind: "number",
                cell: ({ products }) => products,
              },
              ...(canChange ? [actions] : []),
            ]}
            empty={
              canChange
                ? "Create the first one above. Every Product will belong to one."
                : "They will be listed here once a Manager creates them."
            }
          />
        </ChangeArea>
      </Card>
    </>
  );
}

const actions = {
  header: "Actions",
  kind: "actions" as const,
  cell: ({ id, name }: ListedCategory) => <CategoryActions id={id} name={name} />,
};
