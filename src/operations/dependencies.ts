import type { Image } from "./image-input";
import type { Database } from "@/server/db/database";

export type Clock = { now(): Date };

export type EmailSender = {
  send(email: { to: string; subject: string; text: string }): Promise<void>;
};

export type ImageStorage = {
  save(image: Image): Promise<{ url: string }>;
  remove(url: string): Promise<void>;
};

/** Everything a store operation reaches outside itself for. Tests pass stand-ins. */
export type Dependencies = {
  db: Database;
  clock: Clock;
  email: EmailSender;
  images: ImageStorage;
  /** The full address of a page, for links in emails. The path starts with a slash. */
  addressOf: (path: string) => string;
};
