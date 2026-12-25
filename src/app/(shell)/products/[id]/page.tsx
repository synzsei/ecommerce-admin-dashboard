import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { cache } from "react";
import { EditForm } from "@/app/edit-form";
import { BentoGrid, Card, CardFigure } from "@/components/card";
import { PageHeadline } from "@/components/page-headline";
import { listCategoryChoices } from "@/operations/categories";
import { getStore } from "@/operations/get-store";
import { isAllowed } from "@/operations/permissions";
import { getProduct } from "@/operations/products";
import { requireActingStaffMember } from "@/server/acting-staff-member";
import { getDependencies } from "@/server/dependencies";
import { NotAllowed } from "../../not-allowed";
import { change } from "../actions";
import { ProductFields } from "../product-fields";
import { ProductStatusLabel } from "../product-status-label";
import { ImageFigure, ImageGrid, NoImages } from "./image-figure";
import { ImagesForm } from "./images-form";
import { OptionsForm } from "./options-form";
import { ProductActions } from "./product-actions";
import { ProductDetails } from "./product-details";
import { VariantTable } from "./variant-table";
import { writeVariant } from "./write-variant";

/** Looked up once per request, for the title and the page. */
const findProduct = cache(async (id: string) => {
  const actor = await requireActingStaffMember();
  if (!isAllowed(actor, "products:view")) return null;
  return (await getProduct(getDependencies(), actor, id)) ?? notFound();
});

export async function generateMetadata({ params }: PageProps<"/products/[id]">): Promise<Metadata> {
  const product = await findProduct((await params).id);
  return { title: product?.name ?? "Products" };
}

export default async function ProductPage({ params }: PageProps<"/products/[id]">) {
  const actor = await requireActingStaffMember();
  const product = await findProduct((await params).id);
  if (!product) return <NotAllowed actor={actor} />;

  const canChange = isAllowed(actor, "products:manage");
  const dependencies = getDependencies();
  const [{ currency }, categories] = await Promise.all([
    getStore(dependencies, actor),
    listCategoryChoices(dependencies, actor),
  ]);
  const { images, options, variants } = product;
  const hasOptions = options.length > 0;
  // What the fields start with, as someone would type it.
  const { name, description, categoryId } = product;
  const details = { name, description, categoryId };
  const onlyVariant = writeVariant(variants[0]!);
  const saved = hasOptions ? details : { ...details, ...onlyVariant };

  return (
    <>
      <PageHeadline>{product.name}</PageHeadline>
      <BentoGrid>
        <Card title="Details" className="sm:col-span-2 lg:col-span-3">
          {canChange ? (
            <EditForm what="details" saved={saved} onSave={change.bind(null, product.id)}>
              <ProductFields
                currency={currency}
                categories={categories}
                saved={details}
                savedVariant={onlyVariant}
                hasOptions={hasOptions}
              />
            </EditForm>
          ) : (
            <ProductDetails product={product} currency={currency} />
          )}
        </Card>
        <Card title="Product Status" tone="tint" className="sm:col-span-2 lg:col-span-1">
          <CardFigure>
            <ProductStatusLabel status={product.status} />
          </CardFigure>
          {canChange && <ProductActions product={product} />}
        </Card>
        <Card title="Images" className="sm:col-span-2 lg:col-span-4">
          {canChange ? (
            <ImagesForm productId={product.id} images={images} variants={variants} />
          ) : images.length > 0 ? (
            <ImageGrid>
              {images.map((image, index) => (
                <li key={image.id}>
                  <ImageFigure image={image} index={index} />
                </li>
              ))}
            </ImageGrid>
          ) : (
            <NoImages />
          )}
        </Card>
        {canChange && (
          <Card title="Options" className="sm:col-span-2 lg:col-span-4">
            <OptionsForm productId={product.id} saved={options} variants={variants} />
          </Card>
        )}
        {hasOptions && (
          <Card title="Variants" className="sm:col-span-2 lg:col-span-4">
            <VariantTable product={product} currency={currency} canChange={canChange} />
          </Card>
        )}
      </BentoGrid>
    </>
  );
}
