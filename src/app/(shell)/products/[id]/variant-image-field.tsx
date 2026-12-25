"use client";

import { useState } from "react";
import { ChoiceGroup } from "@/components/choice-group";
import { ProductImage } from "@/components/product-image";
import type { ProductImage as Image } from "@/operations/products";
import { nameImage } from "./image-figure";

type VariantImageFieldProps = {
  /** Those of the Product. */
  images: Image[];
  /** The id of the Variant's own, or blank. */
  saved: string;
};

/** Chooses one of the Product's images for a Variant, or none of its own. */
export function VariantImageField({ images, saved }: VariantImageFieldProps) {
  const [chosen, setChosen] = useState(saved);
  return (
    <ChoiceGroup
      label="Image"
      name="imageId"
      value={chosen}
      onChange={setChosen}
      choices={[
        {
          value: "",
          label: "Whichever is the main one",
          sample: <ProductImage src={images[0]?.url} />,
        },
        ...images.map(({ id, url, description }, index) => ({
          value: id,
          label: [nameImage(index), description].filter(Boolean).join(": "),
          sample: <ProductImage src={url} />,
        })),
      ]}
    />
  );
}
