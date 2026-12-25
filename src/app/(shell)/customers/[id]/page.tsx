import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { cache } from "react";
import { EditForm } from "@/app/edit-form";
import { BentoGrid, Card, CardFigure } from "@/components/card";
import { DetailList } from "@/components/detail-list";
import { PageHeadline } from "@/components/page-headline";
import { getCustomer } from "@/operations/customers";
import { isAllowed } from "@/operations/permissions";
import { requireActingStaffMember } from "@/server/acting-staff-member";
import { getDependencies } from "@/server/dependencies";
import { NotAllowed } from "../../not-allowed";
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

export default async function CustomerPage({ params }: PageProps<"/customers/[id]">) {
  const actor = await requireActingStaffMember();
  const customer = await findCustomer((await params).id);
  if (!customer) return <NotAllowed actor={actor} />;

  const { id, name, email, phone, address } = customer;
  // What the fields start with.
  const saved = { name, email: email ?? "", phone: phone ?? "", address: address ?? "" };

  return (
    <>
      <PageHeadline>{name}</PageHeadline>
      <BentoGrid>
        <Card title="Details" className="sm:col-span-2 lg:col-span-3">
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
        {/* Nothing can be ordered yet, so this only keeps the place. */}
        <Card title="Orders" tone="tint" className="sm:col-span-2 lg:col-span-1">
          <CardFigure>None yet</CardFigure>
          <p>What {name} orders will be listed here.</p>
        </Card>
      </BentoGrid>
    </>
  );
}
