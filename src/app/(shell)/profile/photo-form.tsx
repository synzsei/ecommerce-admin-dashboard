"use client";

import { useRef } from "react";
import { useChange } from "@/app/use-change";
import { Avatar } from "@/components/avatar";
import { Button } from "@/components/button";
import { ChangeMessage } from "@/components/change-message";
import { describeSizeProblem, IMAGE_MAX_MB, imageTypes } from "@/operations/image-input";
import { changePhoto, removePhoto } from "./actions";

export function PhotoForm({ name, image }: { name: string; image: string | null }) {
  const fileRef = useRef<HTMLInputElement>(null);
  const { isPending, result, change } = useChange();

  function upload(event: React.ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    // So that choosing the same file again counts as a change too.
    event.target.value = "";
    if (!file) return;
    change(async () => {
      // Before sending it, because the server cuts off anything much larger without a word.
      const problem = describeSizeProblem(file.size);
      if (problem) return { problem };
      const form = new FormData();
      form.set("photo", file);
      return changePhoto(form);
    }, "Your photo was changed.");
  }

  return (
    <div className="flex flex-col gap-4">
      <ChangeMessage result={result} />
      <div className="flex flex-wrap items-center gap-6">
        <Avatar name={name} image={image} size="large" />
        <div className="flex min-w-0 flex-1 basis-60 flex-col items-start gap-3">
          <p className="text-muted-foreground">A JPEG, PNG or WebP of at most {IMAGE_MAX_MB} MB.</p>
          <input
            ref={fileRef}
            type="file"
            hidden
            aria-label="Photo"
            accept={imageTypes.join()}
            onChange={upload}
          />
          <div className="flex flex-wrap gap-2">
            <Button disabled={isPending} onClick={() => fileRef.current?.click()}>
              {isPending ? "Saving…" : image ? "Replace photo" : "Add a photo"}
            </Button>
            {image && (
              <Button
                variant="secondary"
                disabled={isPending}
                onClick={() => change(removePhoto, "Your photo was removed.")}
              >
                Remove photo
              </Button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
