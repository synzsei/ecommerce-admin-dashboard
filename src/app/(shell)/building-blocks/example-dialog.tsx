"use client";

import { useState } from "react";
import { Button } from "@/components/button";
import { Dialog, DialogClose } from "@/components/dialog";
import { TextField } from "@/components/text-field";

export function ExampleDialog() {
  const [isOpen, setIsOpen] = useState(false);

  return (
    <Dialog
      title="A question"
      trigger={<Button variant="secondary">Dialog</Button>}
      isOpen={isOpen}
      onOpenChange={setIsOpen}
    >
      <TextField label="Answer" />
      <div className="flex flex-wrap gap-2">
        <Button onClick={() => setIsOpen(false)}>Save</Button>
        <DialogClose>
          <Button variant="secondary">Cancel</Button>
        </DialogClose>
      </div>
    </Dialog>
  );
}
