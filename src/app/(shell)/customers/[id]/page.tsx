import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { cache } from "react";
import { EditForm } from "@/app/edit-form";
import { readListView } from "@/app/list-view";
import { buttonStyle } from "@/components/button";
import { BentoGrid, Card } from "@/components/card";
import { DataTable } from "@/components/data-table";
import { DetailList } from "@/components/detail-list";
import { PageHeadline } from "@/components/page-headline";
import { getCustomer } from "@/operations/customers";
import { getStore } from "@/operations/get-store";
import { customerOrderViewInput, listCustomerOrders } from "@/operations/orders";
import { isAllowed } from "@/operations/permissions";
import { requireActingStaffMember } from "@/server/acting-staff-member";
import { getDependencies } from "@/server/dependencies";
import { NotAllowed } from "../../not-allowed";
import { orderColumns, orderFilters, orderNames } from "../../orders/order-table";
import { change } from "../actions";
import { CustomerFields } from "../customer-fields";

/** Looked up once per request, for the title and the page. */
const findCustomer = cache(async (id: string) => {
  const actor = await requireActingStaffMember();
  if (!isAllowed(actor, "customers:view")) return null;
  return (await getCustomer(getDependencies(), actor, id)) ?? notFound();
});

export async function generateMetadata({
  params,
}: PageProps<"/customers/[id]">): Promise<Metadata> {
  const customer = await findCustomer((await params).id);
  return { title: customer?.name ?? "Customers" };
}

export default async function CustomerPage({ params, searchParams }: PageProps<"/customers/[id]">) {
  const actor = await requireActingStaffMember();
  const customer = await findCustomer((await params).id);
  if (!customer) return <NotAllowed actor={actor} />;

  const { id, name, email, phone, address } = customer;
  const listView = readListView(`/customers/${id}`, customerOrderViewInput, await searchParams);
  const dependencies = getDependencies();
  const columns = orderColumns(await getStore(dependencies, actor));
  // What the fields start with.
  const saved = { name, email: email ?? "", phone: phone ?? "", address: address ?? "" };

  return (
    <>
      <PageHeadline>{name}</PageHeadline>
      <BentoGrid>
        <Card title="Details" className="sm:col-span-2 lg:col-span-4">
          {isAllowed(actor, "customers:manage") ? (
            <EditForm what="details" saved={saved} onSave={change.bind(null, id)}>
              <CustomerFields saved={saved} />
            </EditForm>
          ) : (
            <DetailList
              details={[
                { term: "Email", value: email ?? "None" },
                { term: "Phone", value: phone ?? "None" },
                { term: "Address", value: address ?? "None" },
              ]}
            />
          )}
        </Card>
        {isAllowed(actor, "orders:view") && (
          <Card title="Orders" className="sm:col-span-2 lg:col-span-4">
            {isAllowed(actor, "orders:create") && (
              <Link href={`/orders/new?customer=${id}`} className={`${buttonStyle()} self-start`}>
                Create an Order
              </Link>
            )}
            <DataTable
              names={orderNames}
              list={listCustomerOrders(dependencies, actor, id, listView.view)}
              listView={listView}
              filters={orderFilters}
              columns={[
                columns.number,
                columns.placed,
                columns.payment,
                columns.fulfillment,
                columns.total,
              ]}
              empty={`What ${name} orders will be listed here.`}
            />
          </Card>
        )}
      </BentoGrid>
    </>
  );
}
