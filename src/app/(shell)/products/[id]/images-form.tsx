"use client";

import clsx from "clsx";
import { startTransition, useOptimistic, useRef, useState } from "react";
import { MoveButtons } from "@/app/move-buttons";
import { isLeadingElsewhere, settle, unexpectedProblem, type Outcome } from "@/app/outcome";
import { sendImage } from "@/app/send-image";
import { useFocusAfterChange } from "@/app/use-focus-after-change";
import { Button } from "@/components/button";
import { ChangeMessage, type ChangeResult } from "@/components/change-message";
import { SegmentedMeter } from "@/components/segmented-meter";
import { IMAGE_MAX_MB, imageTypes } from "@/operations/image-input";
import { MAX_IMAGES, tooManyImages } from "@/operations/product-image-limit";
import type { ProductImage, Variant } from "@/operations/products";
import { addImage, saveImageOrder } from "./actions";
import { ImageActions } from "./image-actions";
import { ImageFigure, ImageGrid, nameImage, NoImages } from "./image-figure";

type ImagesFormProps = { productId: string; images: ProductImage[]; variants: Variant[] };

type Failure = { fileName: string; problem: string };

/** Uploads the images of a Product, puts them in order, describes and removes them. */
export function ImagesForm({ productId, images: saved, variants }: ImagesFormProps) {
  // Shows a new order at once, and the saved one again if it is refused.
  const [images, setImages] = useOptimistic(saved);
  const [result, setResult] = useState<ChangeResult & { failures?: Failure[] }>();
  const [upload, setUpload] = useState<{ fileName: string; number: number; count: number }>();
  /** What screen readers are told while the focus stays where it is. */
  const [news, setNews] = useState("");
  /** The places of the image that is being dragged, and of the one that it is over. */
  const [dragged, setDragged] = useState<number>();
  const [target, setTarget] = useState<number>();
  const areaRef = useRef<HTMLDivElement>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const focusOn = useFocusAfterChange();
  const isUploading = upload !== undefined;

  async function addAll(files: File[]) {
    const failures: Failure[] = [];
    let count = saved.length;
    setResult(undefined);
    // One request for each, because only so much fits into one. The page shows each once it is saved.
    for (const [index, file] of files.entries()) {
      setUpload({ fileName: file.name, number: index + 1, count: files.length });
      setNews(`Uploading ${file.name}, ${index + 1} of ${files.length}`);
      let outcome: Outcome = { problem: tooManyImages };
      try {
        if (count < MAX_IMAGES) outcome = await sendImage(file, addImage.bind(null, productId));
      } catch (error) {
        // The rest would fail in the same way.
        if (isLeadingElsewhere(error)) return;
        outcome = { problem: unexpectedProblem };
      }
      const { problem } = outcome;
      if (problem) failures.push({ fileName: file.name, problem });
      else count++;
    }
    setUpload(undefined);
    const text = describeUpload(files.length, failures.length);
    const focused = document.activeElement;
    const isQuiet = focused !== document.body && !areaRef.current?.contains(focused);
    setNews(isQuiet ? text : "");
    setResult({ text, isProblem: failures.length > 0, isQuiet, failures });
  }

  function move(from: number, to: number) {
    if (from === to) return;
    const reordered = images.toSpliced(from, 1).toSpliced(to, 0, images[from]!);
    // It may be about a move that failed, and is out of date once this one works.
    setResult(undefined);
    setNews(`${nameImage(from)} is now ${to + 1} of ${images.length}.`);
    startTransition(async () => {
      setImages(reordered);
      const order = { from: idsOf(images), to: idsOf(reordered) };
      const { problem } = await settle(saveImageOrder(productId, order));
      if (!problem) return;
      startTransition(() => {
        setNews("");
        setResult({ text: problem, isProblem: true });
      });
    });
  }

  return (
    <div ref={areaRef} className="flex flex-col gap-3">
      <ChangeMessage result={result} />
      {result?.failures && result.failures.length > 0 && (
        <ul aria-label="Files that were not added" className="flex flex-col gap-1">
          {result.failures.map(({ fileName, problem }, index) => (
            <li key={index} className="wrap-anywhere">
              <span className="font-medium">{fileName}</span>: {problem}
            </li>
          ))}
        </ul>
      )}
      <p role="status" className="sr-only">
        {news}
      </p>
      {images.length === 0 && <NoImages />}
      {images.length > 0 && (
        <ImageGrid>
          {images.map((image, index) => (
            <li
              key={image.id}
              onDragOver={(event) => {
                // Not for a file from elsewhere, or anything else that is dragged over the page.
                if (dragged === undefined) return;
                event.preventDefault();
                setTarget(index);
              }}
              onDrop={(event) => {
                if (dragged === undefined) return;
                event.preventDefault();
                move(dragged, index);
              }}
              className={clsx(
                "flex min-w-0 flex-col gap-2 rounded-menu",
                dragged === index && "opacity-60",
                dragged !== undefined &&
                  dragged !== index &&
                  target === index &&
                  "outline-3 outline-offset-4 outline-foreground",
              )}
            >
              {/* Only this part, so that nothing in a dialog counts as dragging the image. */}
              <div
                draggable={!isUploading}
                onDragStart={(event) => {
                  if (isUploading) return event.preventDefault();
                  event.dataTransfer.effectAllowed = "move";
                  setDragged(index);
                }}
                onDragEnd={() => {
                  setDragged(undefined);
                  setTarget(undefined);
                }}
                className={clsx(!isUploading && "cursor-grab")}
              >
                <ImageFigure image={image} index={index} />
              </div>
              <div className="flex flex-wrap gap-2">
                <MoveButtons
                  id={image.id}
                  name={nameImage(index)}
                  index={index}
                  count={images.length}
                  layout="row"
                  disabled={isUploading}
                  onMove={(place) => move(index, place)}
                  focusOn={focusOn}
                />
                <ImageActions
                  productId={productId}
                  image={image}
                  index={index}
                  variantCount={variants.filter(({ imageId }) => imageId === image.id).length}
                  disabled={isUploading}
                  onDone={(text) => setResult({ text, isProblem: false })}
                />
              </div>
            </li>
          ))}
        </ImageGrid>
      )}
      {upload && (
        <SegmentedMeter
          label={`Uploading ${upload.fileName}`}
          value={upload.number - 1}
          max={upload.count}
          valueText={`${upload.number} of ${upload.count}`}
        />
      )}
      <input
        ref={fileRef}
        type="file"
        multiple
        hidden
        aria-label="Choose images"
        accept={imageTypes.join()}
        onChange={(event) => {
          const files = [...(event.target.files ?? [])];
          // So that choosing the same files again counts as a change too.
          event.target.value = "";
          if (files.length > 0) addAll(files);
        }}
      />
      <span>
        <Button
          disabled={isUploading || images.length >= MAX_IMAGES}
          onClick={() => fileRef.current?.click()}
        >
          {isUploading ? "Uploading…" : "Add images"}
        </Button>
      </span>
      <p className="text-muted-foreground">
        At most {MAX_IMAGES}, each a JPEG, PNG or WebP of at most {IMAGE_MAX_MB} MB. The first is
        the main image. Drag them into another order, or use the arrows.
      </p>
    </div>
  );
}

const idsOf = (images: ProductImage[]) => images.map(({ id }) => id);

function describeUpload(count: number, failed: number) {
  const counted = (images: number) => (images === 1 ? "1 image" : `${images} images`);
  if (failed === 0) return `Added ${counted(count)}.`;
  return `Added ${count - failed} of ${counted(count)}.`;
}
