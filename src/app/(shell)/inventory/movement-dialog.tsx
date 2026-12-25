"use client";

import { useState } from "react";
import { useChangeArea } from "@/app/change-area";
import { Button } from "@/components/button";
import { Dialog, DialogClose } from "@/components/dialog";
import { MovementForm, type CountedVariant } from "./movement-form";

/** Records a Stock Movement of a Variant without leaving the list. */
export function MovementDialog({ variant }: { variant: CountedVariant }) {
  const { isPending, tell } = useChangeArea();
  const [isOpen, setIsOpen] = useState(false);

  return (
    <Dialog
      title={`Stock of ${variant.name}`}
      trigger={
        <Button variant="secondary" disabled={isPending}>
          Record <span className="sr-only">a change to {variant.name}</span>
        </Button>
      }
      isOpen={isOpen}
      onOpenChange={setIsOpen}
    >
      <MovementForm
        variant={variant}
        onDone={(done) => {
          setIsOpen(false);
          tell(done);
        }}
        otherButton={
          <DialogClose>
            <Button variant="secondary">Cancel</Button>
          </DialogClose>
        }
      />
    </Dialog>
  );
}
