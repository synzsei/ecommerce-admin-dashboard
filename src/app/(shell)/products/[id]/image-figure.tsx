import { ProductImage } from "@/components/product-image";
import type { ProductImage as Image } from "@/operations/products";

/** What an image is called on the page, such as "Image 2". */
export const nameImage = (index: number) => `Image ${index + 1}`;

/** The grid that the images of a Product are in, as list items. */
export function ImageGrid({ children }: { children: React.ReactNode }) {
  return (
    <ul aria-label="Images" className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4">
      {children}
    </ul>
  );
}

/** One of the images of a Product, with its place among them. */
export function ImageFigure({ image, index }: { image: Image; index: number }) {
  return (
    <figure className="flex flex-col gap-2">
      <ProductImage src={image.url} description={image.description} size="large" />
      <figcaption className="font-medium">
        {index === 0 ? `${nameImage(index)}, the main one` : nameImage(index)}
      </figcaption>
    </figure>
  );
}

/** For a Product without images. */
export function NoImages() {
  return (
    <div className="flex items-center gap-4">
      <ProductImage src={null} />
      <p>No images yet.</p>
    </div>
  );
}
