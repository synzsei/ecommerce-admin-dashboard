import { Package, Store } from "lucide-react";
import { BentoGrid, Card } from "@/components/card";
import { IconPill, PageHeadline } from "@/components/page-headline";
import { getStore } from "@/operations/get-store";
import { requireActingStaffMember } from "@/server/acting-staff-member";
import { getDependencies } from "@/server/dependencies";
import { DashboardTabs } from "./dashboard-tabs";

export default async function DashboardPage() {
  const actor = await requireActingStaffMember();
  const store = await getStore(getDependencies(), actor);

  return (
    <>
      <PageHeadline>
        Managing <IconPill icon={Store} /> your store and <IconPill icon={Package} tone="inverse" />{" "}
        orders
      </PageHeadline>
      <DashboardTabs />
      {/* Nothing can be sold yet, so every tile says what will be in it. */}
      <BentoGrid>
        <Card title={store.name} tone="primary" className="sm:col-span-2 lg:row-span-2">
          <p className="mt-auto max-w-[16ch] pt-16 font-display text-4xl lg:text-5xl">
            A new Store, ready for its first Product.
          </p>
        </Card>
        <Card title="Orders" tone="ink" className="sm:col-span-2">
          <p className="mt-auto pt-10 font-display text-3xl">Nothing to ship</p>
          <p>New Orders will wait for you here.</p>
        </Card>
        <Card title="Products">
          <p className="mt-auto pt-10 font-display text-3xl">None yet</p>
          <p className="text-muted-foreground">What the Store sells, with its prices and stock.</p>
        </Card>
        <Card title="Customers" tone="tint">
          <p className="mt-auto pt-10 font-display text-3xl">None yet</p>
          <p>Who buys from the Store, and what they ordered.</p>
        </Card>
      </BentoGrid>
    </>
  );
}
