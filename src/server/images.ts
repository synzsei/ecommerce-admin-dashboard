import { randomUUID } from "node:crypto";
import { mkdir, readFile, rm, writeFile } from "node:fs/promises";
import { basename, extname, resolve } from "node:path";
import { del, put } from "@vercel/blob";
import type { ImageStorage } from "@/operations/dependencies";
import type { ImageType } from "@/operations/image-input";
import { requireEnv } from "./env";

const extensions: Record<ImageType, string> = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
};

/** Nobody can guess it, which matters because anyone who knows the address can see an image. */
const newName = (type: ImageType) => `${randomUUID()}.${extensions[type]}`;

/**
 * Keeps images in Vercel Blob. Its settings come from Vercel, once a store is connected to the
 * project.
 */
const blob: ImageStorage = {
  async save({ contentType, bytes }) {
    const { url } = await put(`images/${newName(contentType)}`, Buffer.from(bytes), {
      access: "public",
      contentType,
      // How long copies may outlive a removed image, also those that next/image makes. Shorter would
      // make it work, and count towards Vercel's limits, more often.
      cacheControlMaxAge: 24 * 60 * 60,
      abortSignal: AbortSignal.timeout(20_000),
    });
    return { url };
  },
  async remove(urls) {
    // An operation is waiting for this with a transaction open.
    await del(urls, { abortSignal: AbortSignal.timeout(10_000) });
  },
};

const getFolder = () =>
  resolve(/* turbopackIgnore: true */ process.cwd(), requireEnv("IMAGE_FOLDER"));

/** Only the last part of the name counts, so it cannot lead out of the folder. */
const pathOf = (name: string) => resolve(getFolder(), basename(name));

/** Keeps images in a folder, for working on the dashboard locally. /images/[name] serves them. */
const folder: ImageStorage = {
  async save({ contentType, bytes }) {
    const name = newName(contentType);
    await mkdir(getFolder(), { recursive: true });
    await writeFile(pathOf(name), bytes);
    return { url: `/images/${name}` };
  },
  async remove(urls) {
    await Promise.all(urls.map((url) => rm(pathOf(url), { force: true })));
  },
};

const storages: Record<string, ImageStorage> = { blob, folder };

function getStorage() {
  const storage = storages[requireEnv("IMAGE_STORAGE")];
  if (!storage) throw new Error("IMAGE_STORAGE must be blob or folder. See .env.example.");
  return storage;
}

/** Saves an image where IMAGE_STORAGE says. */
export const saveImage: ImageStorage["save"] = async (image) => getStorage().save(image);

export const removeImage: ImageStorage["remove"] = async (urls) => getStorage().remove(urls);

/** The image that a page asks for by name, if there is one in the folder. */
export async function readFromFolder(name: string) {
  const type = (Object.keys(extensions) as ImageType[]).find(
    (type) => `.${extensions[type]}` === extname(name),
  );
  if (!type || process.env.IMAGE_STORAGE !== "folder") return null;
  try {
    return { contentType: type, bytes: await readFile(pathOf(name)) };
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") return null;
    throw error;
  }
}
