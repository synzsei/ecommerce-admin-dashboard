import type { Image } from "./image-input";
import type { Database } from "@/server/db/database";

export type Clock = { now(): Date };

export type EmailSender = {
  send(email: { to: string; subject: string; text: string }): Promise<void>;
};

export type ImageStorage = {
  save(image: Image): Promise<{ url: string }>;
  /** Does not mind those that are gone already, so a removal that failed can be repeated. */
  remove(urls: string[]): Promise<void>;
};

/** Everything a store operation reaches outside itself for. Tests pass stand-ins. */
export type Dependencies = {
  db: Database;
  clock: Clock;
  email: EmailSender;
  images: ImageStorage;
  /** Hides a text from whoever reads the database. Only signing in can read it back. */
  encrypt: (text: string) => Promise<string>;
  /** The full address of a page, for links in emails. The path starts with a slash. */
  addressOf: (path: string) => string;
};
