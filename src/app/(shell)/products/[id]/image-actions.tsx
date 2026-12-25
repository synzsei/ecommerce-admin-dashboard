"use client";

import { useState } from "react";
import { EditForm } from "@/app/edit-form";
import { useChange } from "@/app/use-change";
import { Button } from "@/components/button";
import { ChangeMessage } from "@/components/change-message";
import { Dialog, DialogClose } from "@/components/dialog";
import { TextField } from "@/components/text-field";
import type { ProductImage } from "@/operations/products";
import { describeImage, removeImage } from "./actions";
import { nameImage } from "./image-figure";

type ImageActionsProps = {
  productId: string;
  image: ProductImage;
  index: number;
  /** How many Variants have it as their own. */
  variantCount: number;
  disabled: boolean;
  /** Says what was done, once the dialog has closed. */
  onDone: (text: string) => void;
};

/** Describes an image of a Product, or removes it. */
export function ImageActions({
  productId,
  image,
  index,
  variantCount,
  disabled,
  onDone,
}: ImageActionsProps) {
  const { id, description } = image;
  const name = nameImage(index);
  const [isDescribing, setIsDescribing] = useState(false);
  const [isRemoving, setIsRemoving] = useState(false);

  return (
    <>
      <Dialog
        title={`Describe ${name}`}
        trigger={
          <Button variant="secondary" disabled={disabled}>
            Describe <span className="sr-only">{name}</span>
          </Button>
        }
        isOpen={isDescribing}
        onOpenChange={setIsDescribing}
      >
        <EditForm
          what="description"
          saved={{ description }}
          onSave={(edited) => describeImage(productId, id, edited.description ?? description)}
          onDone={() => {
            setIsDescribing(false);
            onDone(`Saved the description of ${name}.`);
          }}
          otherButton={
            <DialogClose>
              <Button variant="secondary">Cancel</Button>
            </DialogClose>
          }
        >
          <TextField
            label="Description"
            name="description"
            autoComplete="off"
            defaultValue={description}
          />
          <p className="text-muted-foreground">
            Say what it shows, such as &quot;Oak side table next to a sofa&quot;. Screen readers
            read this out.
          </p>
        </EditForm>
      </Dialog>
      <Dialog
        title={`Remove ${name}?`}
        trigger={
          <Button variant="secondary" disabled={disabled}>
            Remove <span className="sr-only">{name}</span>
          </Button>
        }
        isOpen={isRemoving}
        onOpenChange={setIsRemoving}
      >
        <RemoveQuestion
          onRemove={() => removeImage(productId, id)}
          variantCount={variantCount}
          onDone={() => {
            setIsRemoving(false);
            onDone(`${name} was removed.`);
          }}
        />
      </Dialog>
    </>
  );
}

type RemoveQuestionProps = Pick<ImageActionsProps, "variantCount"> & {
  onRemove: () => ReturnType<typeof removeImage>;
  onDone: () => void;
};

function RemoveQuestion({ onRemove, variantCount, onDone }: RemoveQuestionProps) {
  const { isPending, result, change } = useChange();

  return (
    <>
      <ChangeMessage result={result} />
      <p>
        This cannot be undone.
        {variantCount === 1 && " The Variant that has it will show the main image."}
        {variantCount > 1 && ` The ${variantCount} Variants that have it will show the main image.`}
      </p>
      <div className="flex flex-wrap gap-2">
        <Button disabled={isPending} onClick={() => change(onRemove, "Removed.", onDone)}>
          {isPending ? "Removing…" : "Remove image"}
        </Button>
        <DialogClose>
          <Button variant="secondary">Cancel</Button>
        </DialogClose>
      </div>
    </>
  );
}
