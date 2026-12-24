"use client";

import { useRef } from "react";
import { Button } from "@/components/button";
import { ChangeMessage } from "@/components/change-message";
import { describeSizeProblem, IMAGE_MAX_MB, imageTypes } from "@/operations/image-input";
import type { Outcome } from "./outcome";
import { useChange } from "./use-change";

type ImageFormProps = {
  /** What the image is, such as "photo". */
  what: string;
  /** The same as messages begin with it, such as "Your photo". */
  subject: string;
  hasImage: boolean;
  /** Server Actions. The file is sent as "image". */
  onUpload: (form: FormData) => Promise<Outcome>;
  onRemove: () => Promise<Outcome>;
  /** Shows the image, or what stands in for it. */
  children: React.ReactNode;
};

/** For uploading, replacing and removing one image. */
export function ImageForm(props: ImageFormProps) {
  const { what, subject, hasImage, onUpload, onRemove, children } = props;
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
      form.set("image", file);
      return onUpload(form);
    }, `${subject} was changed.`);
  }

  return (
    <div className="flex flex-col gap-4">
      <ChangeMessage result={result} />
      <div className="flex flex-wrap items-center gap-6">
        {children}
        <div className="flex min-w-0 flex-1 basis-60 flex-col items-start gap-3">
          <p className="text-muted-foreground">A JPEG, PNG or WebP of at most {IMAGE_MAX_MB} MB.</p>
          <input
            ref={fileRef}
            type="file"
            hidden
            aria-label={`Choose a ${what}`}
            accept={imageTypes.join()}
            onChange={upload}
          />
          <div className="flex flex-wrap gap-2">
            <Button disabled={isPending} onClick={() => fileRef.current?.click()}>
              {isPending ? "Saving…" : hasImage ? `Replace ${what}` : `Add a ${what}`}
            </Button>
            {hasImage && (
              <Button
                variant="secondary"
                disabled={isPending}
                onClick={() => change(onRemove, `${subject} was removed.`)}
              >
                Remove {what}
              </Button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
