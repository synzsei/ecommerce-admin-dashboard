import { ContactRound, Search } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { readListView } from "@/app/list-view";
import { buttonStyle } from "@/components/button";
import { Card } from "@/components/card";
import { DataTable } from "@/components/data-table";
import { IconPill, PageHeadline } from "@/components/page-headline";
import { customerViewInput, listCustomers } from "@/operations/customers";
import { isAllowed } from "@/operations/permissions";
import { requireActingStaffMember } from "@/server/acting-staff-member";
import { getDependencies } from "@/server/dependencies";
import { NotAllowed } from "../not-allowed";

export const metadata: Metadata = { title: "Customers" };

export default async function CustomersPage({ searchParams }: PageProps<"/customers">) {
  const actor = await requireActingStaffMember();
  if (!isAllowed(actor, "customers:view")) return <NotAllowed actor={actor} />;

  const listView = readListView("/customers", customerViewInput, await searchParams);
  const canChange = isAllowed(actor, "customers:manage");

  return (
    <>
      <PageHeadline>
        Who <IconPill icon={ContactRound} /> buys from the Store, and how to{" "}
        <IconPill icon={Search} tone="inverse" /> reach them
      </PageHeadline>
      {canChange && (
        <Link href="/customers/new" className={`${buttonStyle()} self-start`}>
          Create a Customer
        </Link>
      )}
      <Card title="Customers">
        <DataTable
          names={{ one: "Customer", many: "Customers" }}
          list={listCustomers(getDependencies(), actor, listView.view)}
          listView={listView}
          searchLabel="Search by name, email or phone"
          columns={[
            {
              header: "Name",
              sort: "name",
              cell: ({ id, name }) => (
                <Link href={`/customers/${id}`} className="inline-block py-1 underline">
                  {name}
                </Link>
              ),
            },
            { header: "Email", sort: "email", cell: ({ email }) => email ?? "None" },
            { header: "Phone", cell: ({ phone }) => phone ?? "None" },
          ]}
          empty={
            canChange
              ? "Create the first one with the button above."
              : "They will be listed here once someone creates them."
          }
        />
      </Card>
    </>
  );
}
