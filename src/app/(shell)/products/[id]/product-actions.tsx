"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { useChange } from "@/app/use-change";
import { Button } from "@/components/button";
import { ChangeMessage } from "@/components/change-message";
import { Dialog, DialogClose } from "@/components/dialog";
import type { Product } from "@/operations/products";
import { activate, archive, remove } from "../actions";

type ProductActionsProps = { product: Pick<Product, "id" | "name" | "status" | "isOrdered"> };

/** Puts a Product on sale, withdraws it or deletes it. */
export function ProductActions({ product }: ProductActionsProps) {
  const { id, name, status } = product;
  const { isPending, result, change, tell } = useChange();
  const [isDeleting, setIsDeleting] = useState(false);
  const archived = `${name} was archived.`;

  function finishArchiving() {
    setIsDeleting(false);
    tell(archived);
  }

  return (
    <>
      <ChangeMessage result={result} />
      <div className="flex flex-wrap gap-2">
        {status !== "active" && (
          <Button
            disabled={isPending}
            onClick={() => change(() => activate(id), `${name} is now Active.`)}
          >
            Make Active
          </Button>
        )}
        {status !== "archived" && (
          <Button
            variant="secondary"
            disabled={isPending}
            onClick={() => change(() => archive([id]), archived)}
          >
            Archive
          </Button>
        )}
        <Dialog
          title={`Delete ${name}?`}
          trigger={
            <Button variant="secondary" disabled={isPending}>
              Delete
            </Button>
          }
          isOpen={isDeleting}
          onOpenChange={setIsDeleting}
        >
          <DeleteQuestion product={product} onArchived={finishArchiving} />
        </Dialog>
      </div>
    </>
  );
}

type DeleteQuestionProps = ProductActionsProps & {
  /** Closes the dialog, and says that the Product was archived instead. */
  onArchived: () => void;
};

/** Offers to archive a Product that has been ordered, also if that is only found out by trying. */
function DeleteQuestion({ product, onArchived }: DeleteQuestionProps) {
  const { id, name, status, isOrdered } = product;
  const router = useRouter();
  const { isPending, result, change } = useChange();
  const isArchived = status === "archived";

  return (
    <>
      <ChangeMessage result={result} />
      {!isOrdered && <p>This cannot be undone. Archiving withdraws it from sale but keeps it.</p>}
      {isOrdered && !result && (
        <p>
          {name} has been ordered, so it cannot be deleted.{" "}
          {isArchived ? "It is archived already." : "Archive it instead."}
        </p>
      )}
      <div className="flex flex-wrap gap-2">
        {!isOrdered && (
          <Button
            disabled={isPending}
            onClick={() =>
              change(
                () => remove(id),
                `${name} was deleted.`,
                () => router.push("/products"),
              )
            }
          >
            {isPending ? "Deleting…" : "Delete for good"}
          </Button>
        )}
        {isOrdered && !isArchived && (
          <Button
            disabled={isPending}
            onClick={() => change(() => archive([id]), `${name} was archived.`, onArchived)}
          >
            Archive instead
          </Button>
        )}
        <DialogClose>
          <Button variant="secondary">{isOrdered && isArchived ? "Close" : "Cancel"}</Button>
        </DialogClose>
      </div>
    </>
  );
}
