import { Coins, ReceiptText } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { readListView } from "@/app/list-view";
import { buttonStyle } from "@/components/button";
import { Card } from "@/components/card";
import { DataTable } from "@/components/data-table";
import { IconPill, PageHeadline } from "@/components/page-headline";
import { getStore } from "@/operations/get-store";
import { listOrders, orderViewInput } from "@/operations/orders";
import { isAllowed } from "@/operations/permissions";
import { describeTimeZone } from "@/operations/time-zone";
import { requireActingStaffMember } from "@/server/acting-staff-member";
import { getDependencies } from "@/server/dependencies";
import { NotAllowed } from "../not-allowed";
import { orderColumns, orderFilters, orderNames } from "./order-table";

export const metadata: Metadata = { title: "Orders" };

export default async function OrdersPage({ searchParams }: PageProps<"/orders">) {
  const actor = await requireActingStaffMember();
  if (!isAllowed(actor, "orders:view")) return <NotAllowed actor={actor} />;

  const listView = readListView("/orders", orderViewInput, await searchParams);
  const canCreate = isAllowed(actor, "orders:create");
  const dependencies = getDependencies();
  const store = await getStore(dependencies, actor);

  return (
    <>
      <PageHeadline>
        What was <IconPill icon={ReceiptText} /> ordered, and what it{" "}
        <IconPill icon={Coins} tone="inverse" /> comes to
      </PageHeadline>
      {canCreate && (
        <Link href="/orders/new" className={`${buttonStyle()} self-start`}>
          Create an Order
        </Link>
      )}
      <Card title="Orders">
        <DataTable
          names={orderNames}
          isWide
          list={listOrders(dependencies, actor, listView.view)}
          listView={listView}
          searchLabel="Search by number or Customer"
          filters={orderFilters}
          columns={Object.values(orderColumns(store))}
          empty={
            canCreate
              ? "Create the first one with the button above."
              : "They will be listed here once someone creates them."
          }
        />
        <p className="text-muted-foreground">
          Days and times are in {describeTimeZone(store.timeZone)}.
        </p>
      </Card>
    </>
  );
}
