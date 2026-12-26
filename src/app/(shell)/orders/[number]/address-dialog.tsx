"use client";

import { useState } from "react";
import { EditForm } from "@/app/edit-form";
import { useChange } from "@/app/use-change";
import { Button } from "@/components/button";
import { ChangeMessage } from "@/components/change-message";
import { Dialog, DialogClose } from "@/components/dialog";
import { TextAreaField } from "@/components/text-area-field";
import { saveAddress } from "./actions";

type AddressDialogProps = { number: number; address: string };

/** Corrects where an Order goes. */
export function AddressDialog({ number, address }: AddressDialogProps) {
  const { result, tell } = useChange();
  const [isOpen, setIsOpen] = useState(false);

  return (
    <>
      <ChangeMessage result={result} />
      <div>
        <Dialog
          title="Where the Order goes"
          trigger={<Button variant="secondary">Correct the address</Button>}
          isOpen={isOpen}
          onOpenChange={setIsOpen}
        >
          <EditForm
            what="address"
            saved={{ address }}
            onSave={saveAddress.bind(null, number)}
            onDone={() => {
              setIsOpen(false);
              tell("Saved the shipping address.");
            }}
            otherButton={
              <DialogClose>
                <Button variant="secondary">Cancel</Button>
              </DialogClose>
            }
          >
            <TextAreaField
              label="Shipping address"
              name="address"
              rows={4}
              autoComplete="off"
              defaultValue={address}
            />
            <p className="text-muted-foreground">
              Only for this Order. The Customer&apos;s own address stays as it is.
            </p>
          </EditForm>
        </Dialog>
      </div>
    </>
  );
}
