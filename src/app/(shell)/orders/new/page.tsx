import { ReceiptText } from "lucide-react";
import type { Metadata } from "next";
import { IconPill, PageHeadline } from "@/components/page-headline";
import { getCustomer, listCustomers } from "@/operations/customers";
import { listViewShape } from "@/operations/list-view";
import { getOrderTerms, listSellable } from "@/operations/orders";
import { isAllowed } from "@/operations/permissions";
import { requireActingStaffMember } from "@/server/acting-staff-member";
import { getDependencies } from "@/server/dependencies";
import { NotAllowed } from "../../not-allowed";
import { OrderForm } from "./order-form";

export const metadata: Metadata = { title: "New Order" };

/** How many Customers are found at a time, as with Variants. */
const CUSTOMERS_AT_A_TIME = 10;

/**
 * The link holds who the Order is for and what was searched for, so that all of it is looked up here.
 * The rest of the Order stays in the browser until it is placed.
 */
export default async function NewOrderPage({ searchParams }: PageProps<"/orders/new">) {
  const actor = await requireActingStaffMember();
  if (!isAllowed(actor, "orders:create")) return <NotAllowed actor={actor} />;

  const { customer: customerId, customers, variants } = await searchParams;
  const customerSearch = listViewShape.search.safeParse(customers).data;
  const variantSearch = listViewShape.search.safeParse(variants).data;
  const dependencies = getDependencies();
  const [terms, sellable, foundCustomers, customer] = await Promise.all([
    getOrderTerms(dependencies, actor),
    listSellable(dependencies, actor, variantSearch),
    listCustomers(dependencies, actor, { search: customerSearch }),
    typeof customerId === "string" ? getCustomer(dependencies, actor, customerId) : null,
  ]);

  return (
    <>
      <PageHeadline>
        A new <IconPill icon={ReceiptText} /> Order
      </PageHeadline>
      <OrderForm
        terms={terms}
        customer={customer}
        canCreateCustomer={isAllowed(actor, "customers:manage")}
        customers={{
          search: customerSearch,
          rows: foundCustomers.rows.slice(0, CUSTOMERS_AT_A_TIME),
          total: foundCustomers.total,
        }}
        sellable={{ search: variantSearch, ...sellable }}
      />
    </>
  );
}
