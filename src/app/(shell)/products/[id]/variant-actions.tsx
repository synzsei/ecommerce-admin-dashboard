"use client";

import { useState } from "react";
import { useChangeArea } from "@/app/change-area";
import { EditForm } from "@/app/edit-form";
import { useChange } from "@/app/use-change";
import { Button } from "@/components/button";
import { ChangeMessage } from "@/components/change-message";
import { Dialog, DialogClose } from "@/components/dialog";
import { explainWhyVariantKept } from "@/operations/combinations";
import type { Currency } from "@/operations/money";
import type { Variant } from "@/operations/products";
import type { VariantInput } from "@/operations/variants";
import { VariantFields } from "../product-fields";
import { removeOne, saveVariant, setOnSale } from "./actions";

type VariantActionsProps = {
  productId: string;
  variant: Pick<Variant, "id" | "name" | "isOnSale" | "isOrdered">;
  /** Its SKU and prices as someone would type them. */
  saved: VariantInput;
  currency: Currency;
};

/** What can be done to a Variant in the table. */
export function VariantActions({ productId, variant, saved, currency }: VariantActionsProps) {
  const { id, name, isOnSale } = variant;
  const { isPending, change, tell } = useChangeArea();
  const [isEditing, setIsEditing] = useState(false);
  const [isRemoving, setIsRemoving] = useState(false);

  return (
    <div className="flex flex-wrap gap-2 md:justify-end">
      <Dialog
        title={name}
        trigger={
          <Button variant="secondary" disabled={isPending}>
            Edit <span className="sr-only">{name}</span>
          </Button>
        }
        isOpen={isEditing}
        onOpenChange={setIsEditing}
      >
        <EditForm
          what="Variant"
          saved={saved}
          onSave={saveVariant.bind(null, productId, id)}
          onDone={() => {
            setIsEditing(false);
            tell(`Saved ${name}.`);
          }}
          otherButton={
            <DialogClose>
              <Button variant="secondary">Cancel</Button>
            </DialogClose>
          }
        >
          <VariantFields currency={currency} saved={saved} />
        </EditForm>
      </Dialog>
      <Button
        variant="secondary"
        disabled={isPending}
        onClick={() =>
          change(
            () => setOnSale(productId, id, !isOnSale),
            `${name} is now ${isOnSale ? "off" : "on"} sale.`,
          )
        }
      >
        {isOnSale ? "Take off sale" : "Put on sale"} <span className="sr-only">{name}</span>
      </Button>
      <Dialog
        title={`Remove ${name}?`}
        trigger={
          <Button variant="secondary" disabled={isPending}>
            Remove <span className="sr-only">{name}</span>
          </Button>
        }
        isOpen={isRemoving}
        onOpenChange={setIsRemoving}
      >
        <RemoveQuestion
          productId={productId}
          variant={variant}
          onDone={() => {
            setIsRemoving(false);
            tell(`${name} was removed.`);
          }}
        />
      </Dialog>
    </div>
  );
}

type RemoveQuestionProps = Pick<VariantActionsProps, "productId" | "variant"> & {
  /** Closes the dialog, and says that the Variant was removed. */
  onDone: () => void;
};

function RemoveQuestion({ productId, variant, onDone }: RemoveQuestionProps) {
  const { id, name, isOrdered } = variant;
  const { isPending, result, change } = useChange();

  return (
    <>
      <ChangeMessage result={result} />
      {!isOrdered && <p>Its SKU and prices are lost. Taking it off sale keeps them.</p>}
      {isOrdered && !result && <p>{explainWhyVariantKept(variant)}</p>}
      <div className="flex flex-wrap gap-2">
        {!isOrdered && (
          <Button
            disabled={isPending}
            onClick={() => change(() => removeOne(productId, id), `${name} was removed.`, onDone)}
          >
            {isPending ? "Removing…" : "Remove Variant"}
          </Button>
        )}
        <DialogClose>
          <Button variant="secondary">{isOrdered ? "Close" : "Cancel"}</Button>
        </DialogClose>
      </div>
    </>
  );
}
