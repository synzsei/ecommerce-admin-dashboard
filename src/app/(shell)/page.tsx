import { Package, Store } from "lucide-react";
import { BentoGrid, Card, CardFigure } from "@/components/card";
import { IconPill, PageHeadline } from "@/components/page-headline";
import { getStore } from "@/operations/get-store";
import { listProducts } from "@/operations/products";
import { requireActingStaffMember } from "@/server/acting-staff-member";
import { getDependencies } from "@/server/dependencies";
import { DashboardTabs } from "./dashboard-tabs";

export default async function DashboardPage() {
  const actor = await requireActingStaffMember();
  const dependencies = getDependencies();
  const [store, { total: products }] = await Promise.all([
    getStore(dependencies, actor),
    listProducts(dependencies, actor, { status: "active" }),
  ]);

  return (
    <>
      <PageHeadline>
        Managing <IconPill icon={Store} /> your store and <IconPill icon={Package} tone="inverse" />{" "}
        orders
      </PageHeadline>
      <DashboardTabs />
      {/* Nothing can be ordered yet, so most tiles say what will be in them. */}
      <BentoGrid>
        <Card title={store.name} tone="primary" className="sm:col-span-2 lg:row-span-2">
          <p className="mt-auto max-w-[16ch] pt-16 font-display text-4xl lg:text-5xl">
            A new Store, ready for its first {products > 0 ? "Order" : "Product"}.
          </p>
        </Card>
        <Card title="Orders" tone="ink" className="sm:col-span-2">
          <CardFigure>Nothing to ship</CardFigure>
          <p>New Orders will wait for you here.</p>
        </Card>
        <Card title="Products">
          <CardFigure>{products > 0 ? `${products} on sale` : "None on sale yet"}</CardFigure>
          <p className="text-muted-foreground">What the Store sells, with its prices and stock.</p>
        </Card>
        <Card title="Customers" tone="tint">
          <CardFigure>None yet</CardFigure>
          <p>Who buys from the Store, and what they ordered.</p>
        </Card>
      </BentoGrid>
    </>
  );
}
