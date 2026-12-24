import { RefusedError } from "./refused-error";

/*
 * What may be uploaded, for every kind of image. Also used in the browser, to say so before
 * anything is sent, but only readImage protects anything.
 */

/** Below the 4.5 MB that Vercel lets through to a Server Action. */
export const IMAGE_MAX_MB = 4;
const MAX_BYTES = IMAGE_MAX_MB * 1024 * 1024;

const tooLarge = `Use an image of at most ${IMAGE_MAX_MB} MB.`;
const wrongType = "Use a JPEG, PNG or WebP image.";

const hasAt = (bytes: Uint8Array, start: number, expected: number[]) =>
  expected.every((byte, index) => bytes[start + index] === byte);

/** How a file of each type begins. SVG is left out because it can carry scripts. */
const beginnings = {
  "image/jpeg": (bytes) => hasAt(bytes, 0, [0xff, 0xd8, 0xff]),
  "image/png": (bytes) => hasAt(bytes, 0, [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
  // "RIFF", the file's length, then "WEBP".
  "image/webp": (bytes) =>
    hasAt(bytes, 0, [0x52, 0x49, 0x46, 0x46]) && hasAt(bytes, 8, [0x57, 0x45, 0x42, 0x50]),
} satisfies Record<string, (bytes: Uint8Array) => boolean>;

export type ImageType = keyof typeof beginnings;
export const imageTypes = Object.keys(beginnings) as ImageType[];

export type Image = { contentType: ImageType; bytes: Uint8Array };

/** Why a file of this size cannot be uploaded, if so. */
export function describeSizeProblem(bytes: number) {
  return bytes > MAX_BYTES ? tooLarge : undefined;
}

/** Tells the type from the content, because the name and type that come with a file can be made up. */
export function readImage(bytes: Uint8Array): Image {
  const sizeProblem = describeSizeProblem(bytes.length);
  if (sizeProblem) throw new RefusedError(sizeProblem);
  const contentType = imageTypes.find((type) => beginnings[type](bytes));
  if (!contentType) throw new RefusedError(wrongType);
  return { contentType, bytes };
}
