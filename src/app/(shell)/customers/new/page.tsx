import { UserRoundPlus } from "lucide-react";
import type { Metadata } from "next";
import { CreateForm } from "@/app/create-form";
import { Card } from "@/components/card";
import { IconPill, PageHeadline } from "@/components/page-headline";
import { isAllowed } from "@/operations/permissions";
import { requireActingStaffMember } from "@/server/acting-staff-member";
import { NotAllowed } from "../../not-allowed";
import { create } from "../actions";
import { CustomerFields } from "../customer-fields";

export const metadata: Metadata = { title: "New Customer" };

export default async function NewCustomerPage() {
  const actor = await requireActingStaffMember();
  if (!isAllowed(actor, "customers:manage")) return <NotAllowed actor={actor} />;

  return (
    <>
      <PageHeadline>
        A new <IconPill icon={UserRoundPlus} /> Customer
      </PageHeadline>
      <Card title="Details" className="max-w-3xl">
        <CreateForm onCreate={create} path="/customers" label="Create Customer">
          <CustomerFields />
        </CreateForm>
      </Card>
    </>
  );
}
