import { PackagePlus } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { CreateForm } from "@/app/create-form";
import { buttonStyle } from "@/components/button";
import { Card } from "@/components/card";
import { IconPill, PageHeadline } from "@/components/page-headline";
import { listCategoryChoices } from "@/operations/categories";
import { getStore } from "@/operations/get-store";
import { isAllowed } from "@/operations/permissions";
import { requireActingStaffMember } from "@/server/acting-staff-member";
import { getDependencies } from "@/server/dependencies";
import { NotAllowed } from "../../not-allowed";
import { create } from "../actions";
import { ProductFields } from "../product-fields";

export const metadata: Metadata = { title: "New Product" };

export default async function NewProductPage() {
  const actor = await requireActingStaffMember();
  if (!isAllowed(actor, "products:manage")) return <NotAllowed actor={actor} />;

  const dependencies = getDependencies();
  const [{ currency }, categories] = await Promise.all([
    getStore(dependencies, actor),
    listCategoryChoices(dependencies, actor),
  ]);

  return (
    <>
      <PageHeadline>
        A new <IconPill icon={PackagePlus} /> Product
      </PageHeadline>
      <Card title="Details" className="max-w-3xl">
        {categories.length === 0 ? (
          <>
            <p>Every Product belongs to a Category, and there are none yet.</p>
            <Link href="/categories" className={`${buttonStyle()} self-start`}>
              Create a Category first
            </Link>
          </>
        ) : (
          <CreateForm onCreate={create} path="/products" label="Create as a Draft">
            <ProductFields currency={currency} categories={categories} />
            <p className="text-muted-foreground">You can add images once it is created.</p>
          </CreateForm>
        )}
      </Card>
    </>
  );
}
