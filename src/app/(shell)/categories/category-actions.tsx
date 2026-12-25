"use client";

import { useState } from "react";
import { useChangeArea } from "@/app/change-area";
import { useChange } from "@/app/use-change";
import { Button } from "@/components/button";
import { ChangeMessage } from "@/components/change-message";
import { Dialog, DialogClose } from "@/components/dialog";
import { TextField } from "@/components/text-field";
import { remove, rename } from "./actions";

type CategoryActionsProps = { id: string; name: string };

/** What can be done to a Category in the list. */
export function CategoryActions({ id, name }: CategoryActionsProps) {
  const { isPending, change, tell } = useChangeArea();
  const [isRenaming, setIsRenaming] = useState(false);

  function finishRenaming(done: string) {
    setIsRenaming(false);
    tell(done);
  }

  return (
    <div className="flex flex-wrap gap-2 as-table:justify-end">
      <Dialog
        title={`Rename ${name}`}
        trigger={
          <Button variant="secondary" disabled={isPending}>
            Rename <span className="sr-only">{name}</span>
          </Button>
        }
        isOpen={isRenaming}
        onOpenChange={setIsRenaming}
      >
        <RenameForm id={id} name={name} onDone={finishRenaming} />
      </Dialog>
      <Button
        variant="secondary"
        disabled={isPending}
        onClick={() => change(() => remove(id), `${name} was deleted.`)}
      >
        Delete <span className="sr-only">{name}</span>
      </Button>
    </div>
  );
}

type RenameFormProps = CategoryActionsProps & {
  /** Closes the dialog, and passes on what to say about it. */
  onDone: (done: string) => void;
};

/** Says itself why a name was refused, because the rest of the page is behind the dialog. */
function RenameForm({ id, name, onDone }: RenameFormProps) {
  const [newName, setNewName] = useState(name);
  const { isPending, result, change } = useChange();

  function submit(event: React.SubmitEvent) {
    event.preventDefault();
    const done = `${name} is now called ${newName.trim()}.`;
    change(
      () => rename(id, newName),
      done,
      () => onDone(done),
    );
  }

  return (
    <form onSubmit={submit} className="flex flex-col gap-4">
      <ChangeMessage result={result} />
      <TextField
        label="New name"
        autoComplete="off"
        required
        value={newName}
        onChange={(event) => setNewName(event.target.value)}
      />
      <div className="flex flex-wrap gap-2">
        <Button type="submit" disabled={isPending}>
          {isPending ? "Saving…" : "Save name"}
        </Button>
        <DialogClose>
          <Button variant="secondary">Cancel</Button>
        </DialogClose>
      </div>
    </form>
  );
}
